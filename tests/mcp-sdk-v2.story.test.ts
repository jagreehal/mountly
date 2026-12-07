import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { story } from "executable-stories-vitest";
import { describe, expect, it } from "vite-plus/test";
import { buildMcpResource } from "../packages/mcp-apps/src/build/index";
import { registerMcpApps } from "../packages/mcp-apps/src/server/index";

const dir = mkdtempSync(join(tmpdir(), "mountly-mcp-v2-"));
writeFileSync(join(dir, "view.js"), "globalThis.__mountlyMcpView__ = { mount(){}, unmount(){} };");
writeFileSync(join(dir, "bridge.js"), "/* bridge */");
const { artifact } = await buildMcpResource({
  entry: join(dir, "view.js"),
  uri: "ui://weather/dashboard",
  name: "weather_dashboard",
  output: join(dir, "weather.html"),
  bridgeRuntimePath: join(dir, "bridge.js"),
});
const VIEW = artifact;
const seen: { args?: unknown; ctx?: unknown } = {};

/**
 * A stateless 2026-07-28 server: the v2 SDK builds a fresh McpServer for every
 * request, so registerMcpApps runs inside the factory.
 */
const handler = createMcpHandler(
  async () => {
    const server = new McpServer(
      { name: "weather-v2", version: "1.0.0" },
      { capabilities: { tools: {}, resources: {} } },
    );
    await registerMcpApps(server, {
      views: [{ artifact }],
      tools: [
        {
          name: "get_weather",
          resourceUri: VIEW.uri,
          config: { inputSchema: {} },
          handler: async () => ({ structuredContent: { temperature: 21 } }),
        },
        {
          name: "refresh_weather",
          resourceUri: VIEW.uri,
          visibility: "app",
          config: { inputSchema: {} },
          handler: async () => ({ structuredContent: { refreshed: true } }),
        },
        {
          name: "refresh_radar",
          resourceUri: VIEW.uri,
          visibility: "app",
          handler: async () => ({ structuredContent: { refreshed: true } }),
        },
        {
          name: "list_stations",
          resourceUri: VIEW.uri,
          handler: async (args, ctx) => {
            seen.args = args;
            seen.ctx = ctx;
            return { structuredContent: { stations: [] } };
          },
        },
      ],
    });
    return server;
  },
  { onerror: (error) => console.error("[v2 handler]", error) },
);

async function connect(ui: boolean): Promise<Client> {
  const client = new Client(
    { name: "host", version: "1.0.0" },
    {
      versionNegotiation: { mode: { pin: "2026-07-28" } },
      capabilities: ui
        ? {
            extensions: {
              "io.modelcontextprotocol/ui": { mimeTypes: ["text/html;profile=mcp-app"] },
            },
          }
        : {},
    },
  );
  // No port: the transport hands each request straight to the handler.
  await client.connect(
    new StreamableHTTPClientTransport(new URL("http://localhost/mcp"), {
      fetch: (url, init) => handler.fetch(new Request(url, init)),
    }),
  );
  return client;
}

describe("registerMcpApps on the v2 SDK (2026-07-28)", () => {
  it("serves the View and its linked tool from a per-request server", async ({ task }) => {
    story.init(task, { tags: ["mcp", "server", "sdk-v2"] });
    story.given("a v2 McpServer built per request, with Mountly Views registered in the factory");
    const client = await connect(true);

    story.when("a UI-capable host lists tools and reads the View");
    const { tools } = await client.listTools();
    const weather = tools.find((tool) => tool.name === "get_weather");
    const view = await client.readResource({ uri: VIEW.uri });

    story.then("the tool links the View, and the View is the built HTML");
    expect((weather?._meta as { ui?: { resourceUri?: string } } | undefined)?.ui?.resourceUri).toBe(
      VIEW.uri,
    );
    expect(view.contents[0]).toMatchObject({ mimeType: "text/html;profile=mcp-app" });
    expect(JSON.stringify(view.contents[0])).toContain("__mountlyMcpView__");

    story.and("the tool result carries data and a text fallback");
    const result = await client.callTool({ name: "get_weather", arguments: {} });
    expect(result.structuredContent).toEqual({ temperature: 21 });
    expect(result.content[0]).toMatchObject({ type: "text" });
    await client.close();
  });

  it("refuses an app-only tool to a host that renders no Views", async ({ task }) => {
    story.init(task, { tags: ["mcp", "server", "sdk-v2", "visibility"] });
    story.given("a host that did not declare the MCP Apps extension");
    const plain = await connect(false);
    const withUi = await connect(true);

    story.when("its model calls the View-only refresh tool");
    const refused = await plain.callTool({ name: "refresh_weather", arguments: {} });

    story.then("the call is refused, since there is no View to have asked for it");
    expect(refused.isError).toBe(true);
    expect(JSON.stringify(refused.content)).toContain("only callable from its View");

    story.and("a UI-capable host can still call it");
    const allowed = await withUi.callTool({ name: "refresh_weather", arguments: {} });
    expect(allowed.structuredContent).toEqual({ refreshed: true });
    await plain.close();
    await withUi.close();
  });

  it("guards app-only tools that declare no inputSchema", async ({ task }) => {
    story.init(task, { tags: ["mcp", "server", "sdk-v2", "visibility"] });
    story.given("an app-only tool registered without an inputSchema");
    const plain = await connect(false);

    story.when("a host without UI calls it");
    const refused = await plain.callTool({ name: "refresh_radar", arguments: {} });
    await plain.close();

    story.then("the call is refused");
    expect(refused.isError).toBe(true);
    expect(JSON.stringify(refused.content)).toContain("only callable from its View");
  });

  it("calls a tool without an inputSchema as (args, ctx)", async ({ task }) => {
    story.init(task, { tags: ["mcp", "server", "sdk-v2"] });
    story.given("a tool registered without an inputSchema");
    const client = await connect(true);

    story.when("a host calls it");
    await client.callTool({ name: "list_stations", arguments: {} });
    await client.close();

    story.then("the handler gets empty args and the request context");
    expect(seen.args).toEqual({});
    expect(seen.ctx).toHaveProperty("mcpReq");
  });
});
