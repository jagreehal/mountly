import type { Client } from "@modelcontextprotocol/client";
import {
  CLIENT_CAPABILITIES_META_KEY,
  InMemoryTransport,
  McpServer,
  ProtocolError,
  type ClientCapabilities,
  type InitializeRequest,
  type ListResourcesResult,
  type ListToolsResult,
  type ServerContext,
  type Transport,
} from "@modelcontextprotocol/server";
import {
  EXTENSION_ID,
  RESOURCE_MIME_TYPE,
  getUiCapability,
  registerAppResource,
  registerAppTool,
  type McpUiAppToolConfig,
} from "@modelcontextprotocol/ext-apps/server";
import type { McpUiToolMeta, McpUiToolVisibility } from "@modelcontextprotocol/ext-apps";
import { z } from "zod";
import {
  parseMcpAppSource,
  type McpAppArtifact,
  type McpAppSource,
} from "../artifact/declaration.js";

export interface McpAppToolResult {
  structuredContent?: unknown;
  content?: ReadonlyArray<{ type: string; [key: string]: unknown }>;
  isError?: boolean;
}

/** Complete official tool configuration, plus JSON Schema support at Mountly's seam. */
export interface McpAppToolConfig extends Omit<
  McpUiAppToolConfig,
  "_meta" | "inputSchema" | "outputSchema"
> {
  inputSchema?: object;
  outputSchema?: object;
  /** Additional metadata is preserved; Mountly only merges `_meta.ui`. */
  _meta?: Record<string, unknown>;
}

/** A View is independent of the tools that reference it. */
export interface McpAppViewRegistration {
  /**
   * Built artifact, as `readMcpAppManifest` returns it — or, on a runtime
   * with no filesystem such as Cloudflare Workers, the View itself, as
   * `mountly-mcp.views.js` exports it.
   */
  artifact: McpAppArtifact | McpAppSource;
}

/** A tool links to a separately declared View through the protocol resource URI. */
export interface McpAppToolRegistration<Args = unknown> {
  name: string;
  resourceUri: string;
  config?: McpAppToolConfig;
  /** Convenience override for `_meta.ui.visibility`. */
  visibility?: McpUiToolVisibility | ReadonlyArray<McpUiToolVisibility>;
  handler: (args: Args, extra?: unknown) => Promise<McpAppToolResult>;
}

export interface RegisterMcpAppsOptions {
  views: ReadonlyArray<McpAppViewRegistration>;
  tools?: ReadonlyArray<McpAppToolRegistration>;
  /**
   * Called when a handler throws. Log the error here, and return a string to send
   * the client that text in place of the error's own message. Protocol errors,
   * which the client acts on, are passed through without this call.
   */
  onToolError?: (error: unknown, toolName: string) => string | undefined;
}

/**
 * `createMcpAppServer` declares Views and tools exactly as `registerMcpApps`
 * does; it only owns the `McpServer` for you. One vocabulary, two entry points.
 */
export interface CreateMcpAppServerOptions extends RegisterMcpAppsOptions {
  name: string;
  version: string;
}

interface LoadedView {
  artifact: McpAppArtifact | McpAppSource;
  html: string;
}

interface InstalledTool {
  name: string;
  registered: { remove(): void };
  metadataWithoutUi: Record<string, unknown>;
  modelVisible: boolean;
}

export interface RegisteredMcpApps {
  /** File-backed Views carry `htmlPath`; in-memory ones carry `html`. */
  artifacts: ReadonlyArray<McpAppArtifact | McpAppSource>;
  /** Remove every resource and tool installed by this registration. */
  remove(): void;
}

function normalizeVisibility(
  visibility: McpAppToolRegistration["visibility"],
): McpUiToolVisibility[] | undefined {
  if (visibility === undefined) return undefined;
  return typeof visibility === "string" ? [visibility] : [...visibility];
}

function isSchemaLibraryValue(value: unknown): boolean {
  return typeof value === "object" && value !== null && ("~standard" in value || "_def" in value);
}

/**
 * Convert documented JSON Schema and wrap a raw shape (`{ field: z.string() }`) in
 * `z.object`, so the SDK only ever sees a schema value. Schema values pass through.
 */
function normalizeToolSchema(schema: object | undefined): object | undefined {
  if (!schema) return schema;
  const candidate = schema as Record<string, unknown>;
  if (isSchemaLibraryValue(candidate)) return schema;
  const values = Object.values(candidate);
  if (values.length === 0 || values.some(isSchemaLibraryValue)) return z.object(candidate as never);
  const jsonSchemaKeys = [
    "$schema",
    "$ref",
    "$defs",
    "type",
    "properties",
    "required",
    "additionalProperties",
    "allOf",
    "anyOf",
    "oneOf",
  ];
  return jsonSchemaKeys.some((key) => key in candidate)
    ? z.fromJSONSchema(schema as never)
    : schema;
}

/**
 * The capabilities a 2026-07-28 client sends with each request, which the SDK passes as
 * `ctx.mcpReq.envelope`. A 2025-era client sends them once, in `initialize`.
 */
function requestCapabilities(ctx: ServerContext): ClientCapabilities | undefined {
  const envelope = ctx.mcpReq.envelope as
    | { [CLIENT_CAPABILITIES_META_KEY]?: ClientCapabilities }
    | undefined;
  return envelope?.[CLIENT_CAPABILITIES_META_KEY];
}

function rendersViews(capabilities: ClientCapabilities): boolean {
  return getUiCapability(capabilities)?.mimeTypes?.includes(RESOURCE_MIME_TYPE) ?? false;
}

function withTextFallback(result: McpAppToolResult): McpAppToolResult {
  if (result.content && result.content.length > 0) return result;
  if (result.structuredContent === undefined) return result;
  return {
    ...result,
    content: [{ type: "text", text: JSON.stringify(result.structuredContent) }],
  };
}

function withoutUiMetadata(meta: Record<string, unknown>): Record<string, unknown> {
  const copy = { ...meta };
  delete copy.ui;
  return copy;
}

function mergedToolMetadata(tool: McpAppToolRegistration): {
  meta: Record<string, unknown> & { ui: McpUiToolMeta };
  withoutUi: Record<string, unknown>;
  visibility: McpUiToolVisibility[];
} {
  const base = { ...(tool.config?._meta ?? {}) };
  const existingUi =
    typeof base.ui === "object" && base.ui !== null ? (base.ui as Partial<McpUiToolMeta>) : {};
  const visibility = normalizeVisibility(tool.visibility) ?? [
    ...(existingUi.visibility ?? ["model", "app"]),
  ];
  const meta = {
    ...base,
    ui: { ...existingUi, resourceUri: tool.resourceUri, visibility },
  };
  return { meta, withoutUi: withoutUiMetadata(base), visibility };
}

async function loadViews(
  registrations: ReadonlyArray<McpAppViewRegistration>,
): Promise<ReadonlyArray<LoadedView>> {
  const loaded: LoadedView[] = [];
  const names = new Set<string>();
  const uris = new Set<string>();
  for (const registration of registrations) {
    const view = await loadView(registration);
    const artifact = view.artifact;
    if (names.has(artifact.name))
      throw new Error(`mountly-mcp: duplicate app name '${artifact.name}'`);
    if (uris.has(artifact.uri)) throw new Error(`mountly-mcp: duplicate app uri '${artifact.uri}'`);
    names.add(artifact.name);
    uris.add(artifact.uri);
    loaded.push(view);
  }
  return loaded;
}

/** Reads a View from disk. Only the Node entry installs one; a Worker has no disk. */
export type DiskViewLoader = (
  artifact: McpAppArtifact,
) => Promise<{ artifact: McpAppArtifact; html: string }>;

let diskLoader: DiskViewLoader | undefined;

/** @internal Called once by the Node entry. */
export function installDiskViewLoader(loader: DiskViewLoader): void {
  diskLoader = loader;
}

async function loadView(registration: McpAppViewRegistration): Promise<LoadedView> {
  const supplied = registration.artifact;
  if ("html" in supplied) {
    const source = parseMcpAppSource(supplied);
    return { artifact: source, html: source.html };
  }
  if (!diskLoader) {
    throw new Error(
      "mountly-mcp/server: this runtime has no filesystem to read Views from. Build with " +
        "mountlyMcpViews({ module: true, … }) and register the Views it exports: " +
        "views.map((artifact) => ({ artifact })).",
    );
  }
  return diskLoader(supplied);
}

/**
 * Install Mountly Views and their independently declared tools into an existing,
 * unconnected MCP server. The caller retains ownership of identity, auth,
 * transports, prompts, ordinary tools, and deployment.
 */
export async function registerMcpApps(
  server: McpServer,
  options: RegisterMcpAppsOptions,
): Promise<RegisteredMcpApps> {
  if (server.isConnected()) {
    throw new Error("mountly-mcp: registerMcpApps() must run before the server connects");
  }
  if (options.views.length === 0) {
    throw new Error("mountly-mcp: registerMcpApps() requires at least one View");
  }
  const views = await loadViews(options.views);
  const byUri = new Map(views.map((view) => [view.artifact.uri, view]));
  for (const tool of options.tools ?? []) {
    if (!byUri.has(tool.resourceUri)) {
      throw new Error(
        `mountly-mcp: tool '${tool.name}' references undeclared View '${tool.resourceUri}'`,
      );
    }
  }

  server.server.registerCapabilities({
    extensions: { [EXTENSION_ID]: { mimeTypes: [RESOURCE_MIME_TYPE] } },
  });

  const resources = views.map(({ artifact, html }) => {
    const resourceMeta: Record<string, unknown> = {
      ui: artifact.declaration._meta.ui,
    };
    const openaiUi = artifact.declaration._meta["openai/ui"];
    if (openaiUi !== undefined) resourceMeta["openai/ui"] = openaiUi;
    return registerAppResource(
      server,
      artifact.name,
      artifact.uri,
      {
        mimeType: artifact.declaration.mimeType,
        description: artifact.declaration.description,
        _meta: resourceMeta,
      },
      async () => ({
        contents: [
          {
            uri: artifact.uri,
            mimeType: artifact.declaration.mimeType,
            text: html,
            _meta: resourceMeta,
          },
        ],
      }),
    );
  });

  let sessionCapabilities: ClientCapabilities | undefined;
  const isTextOnly = (ctx: ServerContext): boolean => {
    const capabilities = requestCapabilities(ctx) ?? sessionCapabilities;
    return capabilities !== undefined && !rendersViews(capabilities);
  };

  const tools: InstalledTool[] = (options.tools ?? []).map((registration) => {
    const { meta, withoutUi, visibility } = mergedToolMetadata(registration);
    const modelVisible = visibility.includes("model");
    const config = registration.config ?? {};
    const inputSchema = normalizeToolSchema(config.inputSchema);
    const registered = registerAppTool(
      server,
      registration.name,
      {
        ...config,
        inputSchema: inputSchema as never,
        outputSchema: normalizeToolSchema(config.outputSchema) as never,
        _meta: meta,
      },
      (async (...callbackArgs: unknown[]) => {
        // The SDK calls a tool without an inputSchema as (ctx), and one with a schema as (args, ctx).
        const [args, context] = inputSchema === undefined ? [{}, callbackArgs[0]] : callbackArgs;
        if (!modelVisible && isTextOnly(context as ServerContext)) {
          return {
            isError: true,
            content: [
              {
                type: "text",
                text: `'${registration.name}' is only callable from its View, and this client doesn't render MCP Apps.`,
              },
            ],
          };
        }
        try {
          return withTextFallback(await registration.handler(args, context));
        } catch (error) {
          if (error instanceof ProtocolError) throw error;
          const message = options.onToolError?.(error, registration.name);
          if (message === undefined) throw error;
          return { isError: true, content: [{ type: "text", text: message }] };
        }
      }) as never,
    );
    return { name: registration.name, registered, metadataWithoutUi: withoutUi, modelVisible };
  });

  // Lists depend on the client, so a shared cache must not hold them. Entries that
  // another registration added to this server are left to it.
  const ownTools = new Map(tools.map((tool) => [tool.name, tool]));
  const removeHooks = [
    server.server.use("initialize", (request, ctx, next) => {
      sessionCapabilities = (request.params as InitializeRequest["params"]).capabilities;
      return next(request, ctx);
    }),
    server.server.use("tools/list", async (request, ctx, next) => {
      const result = (await next(request, ctx)) as ListToolsResult;
      const listed = { ...result, cacheScope: "private" as const };
      if (!isTextOnly(ctx)) return listed;
      return {
        ...listed,
        tools: result.tools.flatMap((tool) => {
          const own = ownTools.get(tool.name);
          if (!own) return [tool];
          return own.modelVisible ? [{ ...tool, _meta: own.metadataWithoutUi }] : [];
        }),
      };
    }),
    server.server.use("resources/list", async (request, ctx, next) => {
      const result = (await next(request, ctx)) as ListResourcesResult;
      const listed = { ...result, cacheScope: "private" as const };
      if (!isTextOnly(ctx)) return listed;
      return { ...listed, resources: result.resources.filter(({ uri }) => !byUri.has(uri)) };
    }),
  ];

  return {
    artifacts: views.map((view) => view.artifact),
    remove() {
      for (const removeHook of removeHooks) removeHook();
      for (const resource of resources) resource.remove();
      for (const tool of tools) tool.registered.remove();
    },
  };
}

export interface RunningMcpAppServer {
  connectInProcess(options?: { ui?: boolean }): Promise<{ client: Client }>;
  listen(transport: Transport): Promise<void>;
  close(): Promise<void>;
}

function createConfiguredServer(options: CreateMcpAppServerOptions): McpServer {
  return new McpServer(
    { name: options.name, version: options.version },
    { capabilities: { resources: {}, tools: {} } },
  );
}

/** Convenience adapter that retains the original one-call server experience. */
export function createMcpAppServer(options: CreateMcpAppServerOptions): RunningMcpAppServer {
  let server: McpServer | undefined;
  async function build(): Promise<McpServer> {
    const next = createConfiguredServer(options);
    await registerMcpApps(next, options);
    server = next;
    return next;
  }
  return {
    async connectInProcess(connectOptions) {
      // Loaded here so a server-only install needs no `@modelcontextprotocol/client`.
      const { Client } = await import("@modelcontextprotocol/client");
      const next = await build();
      const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
      await next.connect(serverTransport);
      const client = new Client(
        { name: `${options.name}-inprocess-client`, version: options.version },
        (connectOptions?.ui ?? true)
          ? ({
              capabilities: {
                extensions: { [EXTENSION_ID]: { mimeTypes: [RESOURCE_MIME_TYPE] } },
              },
            } as never)
          : undefined,
      );
      await client.connect(clientTransport);
      return { client };
    },
    async listen(transport) {
      const next = await build();
      await next.connect(transport);
    },
    async close() {
      await server?.close();
    },
  };
}

export { EXTENSION_ID, RESOURCE_MIME_TYPE };
