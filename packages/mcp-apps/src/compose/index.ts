/**
 * Show a page composed from many teams' custom elements inside an MCP host.
 *
 * The agent is the composer: `show_page` carries the catalog's prompt as its
 * description, the agent calls it with a json-render spec, the server validates
 * it, and the `ui://` view renders it with `mountly-compose` — each
 * team's code loading on first use. When the user acts in a widget, the view
 * sends the agent a message naming the action and the page, so it edits that page.
 */
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  RESOURCE_MIME_TYPE,
  registerAppResource,
  registerAppTool,
} from "@modelcontextprotocol/ext-apps/server";
import { autoFixSpec } from "@json-render/core";
import { type Catalog, type Spec, typesIn } from "mountly-compose";

const DEFAULT_RESOURCE_URI = "ui://mountly/compose.html";
const DEFAULT_TOOL_NAME = "show_page";

export interface ComposeViewOptions {
  /**
   * The view's import map. Must map `mountly-compose` (its `browser` build) and
   * `@modelcontextprotocol/ext-apps` (its `app-with-deps` build), plus
   * whatever the teams' peer embeds import: `react`, `react/jsx-runtime`,
   * `react-dom/client`, `mountly-react`, `mountly/embed`.
   */
  imports: Record<string, string>;
  /** The page's own CSS: host layout (`ui-stack`, `ui-grid`, `ui-note`) and design tokens. */
  styles?: string;
  /** Document title. */
  title?: string;
}

export interface RegisterComposeAppOptions extends ComposeViewOptions {
  catalog: Catalog;
  /** MCP tool name. Default `show_page`. */
  name?: string;
  /** `ui://` resource for the view. */
  resourceUri?: string;
  /** Appended to the tool description: what the agent may fill ids from, house rules. */
  instructions?: string;
}

/** The view HTML: an import map, the host's CSS, and a module that renders tool results. */
export function composeViewHtml(options: ComposeViewOptions): string {
  const importMap = JSON.stringify({ imports: options.imports }).replace(/</g, "\\u003c");
  const styles = (options.styles ?? "").replace(/<\/style/gi, "<\\/style");
  const title = (options.title ?? "Page").replace(/[<&]/g, "");
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${title}</title>
    <script type="importmap">${importMap}</script>
    <style>${styles}</style>
  </head>
  <body>
    <main id="page"></main>
    <script type="module">
      import { App } from "@modelcontextprotocol/ext-apps";
      import { connectView } from "mountly-compose";

      const app = new App({ name: "mountly-compose", version: "1.0.0" });
      connectView(app, document.querySelector("#page"));
      await app.connect();
    </script>
  </body>
</html>
`;
}

/** Every origin the view loads code or data from, for its content security policy. */
function originsOf(options: RegisterComposeAppOptions): string[] {
  const urls = [
    ...Object.values(options.imports),
    ...options.catalog.elements.flatMap((el) => (el.embed ? [el.embed] : [])),
  ];
  const origins = new Set<string>();
  for (const url of urls) {
    try {
      origins.add(new URL(url).origin);
    } catch {
      // A relative URL is same-origin with the view and needs no entry.
    }
  }
  return [...origins];
}

/**
 * Register the `show_page` tool and its `ui://` view on an MCP server.
 *
 * The description is the catalog's short prompt, which keeps the tool small in the
 * agent's context. The input schema is loose to match: the handler validates
 * against the catalog and returns the reasons as a tool error the agent can act on.
 */
export function registerComposeApp(
  server: McpServer,
  options: RegisterComposeAppOptions,
): { tool: string; resourceUri: string } {
  const { catalog } = options;
  const name = options.name ?? DEFAULT_TOOL_NAME;
  const resourceUri = options.resourceUri ?? DEFAULT_RESOURCE_URI;
  if (!resourceUri.startsWith("ui://")) {
    throw new Error(
      `mountly-mcp/compose: resourceUri must use 'ui://' (received '${resourceUri}')`,
    );
  }
  const origins = originsOf(options);
  const csp = { connectDomains: origins, resourceDomains: origins, frameDomains: [] };
  const html = composeViewHtml(options);

  registerAppResource(
    server,
    "compose_view",
    resourceUri,
    {
      mimeType: RESOURCE_MIME_TYPE,
      description: "A page composed from teams' custom elements.",
      _meta: { ui: { prefersBorder: false, csp } },
    },
    async () => ({
      contents: [
        { uri: resourceUri, mimeType: RESOURCE_MIME_TYPE, text: html, _meta: { ui: { csp } } },
      ],
    }),
  );

  const description = [
    `Show the user a page built from the components below. Call it with { "spec": <spec> }.`,
    `To change a page, call it again with the whole updated page.`,
    `When the user acts in a page, their message includes that page's id, such as "(page c4e786)". Always answer by calling ${name} again: start from that page, change only what the action asks for, and keep its other elements under the same keys and in the same order. After "after:" comes what the page has added since you showed it, so include that too.`,
    ...Object.entries(catalog.actions).flatMap(([action, { label }]) =>
      label ? [`"${label}" is the action ${action}.`] : [],
    ),
    ...(options.instructions ? [options.instructions] : []),
    "",
    catalog.prompt(),
  ].join("\n");

  registerAppTool(
    server,
    name,
    {
      title: "Show page",
      description,
      // It draws a page and changes nothing. Undeclared, a host assumes the opposite.
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
      inputSchema: {
        // Typed as an object, or some models send the spec as a string of JSON.
        spec: z
          .looseObject({ root: z.string(), elements: z.record(z.string(), z.unknown()) })
          .describe("The page."),
      },
      _meta: { ui: { resourceUri, visibility: ["model", "app"] } },
    } as never,
    (async (args: { spec?: unknown }) => {
      let spec = args.spec as Spec;
      let errors = catalog.validate(spec);
      if (errors.length && spec?.elements) {
        // Models leave out an empty `children`.
        // json-render moves a misplaced `on` or `visible` and drops dangling children.
        try {
          for (const element of Object.values(spec.elements)) element.children ??= [];
          spec = autoFixSpec(spec).spec;
          errors = catalog.validate(spec);
        } catch {
          // Too malformed to repair: the agent gets the reasons from the first check.
        }
      }
      if (errors.length) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `The page cannot be shown:\n${errors.join("\n")}\nFix these and call ${name} again.`,
            },
          ],
        };
      }
      const page = crypto.randomUUID().slice(0, 6);
      const types = new Set(typesIn(spec));
      const widgets = catalog.elements.filter((el) => el.team !== "host" && types.has(el.tag));
      return {
        content: [
          {
            type: "text",
            text: `Page ${page} shows ${widgets.map((el) => el.tag).join(", ") || "host layout only"}.`,
          },
        ],
        structuredContent: { page, spec, elements: catalog.elements, actions: catalog.actions },
      };
    }) as never,
  );

  return { tool: name, resourceUri };
}
