---
name: add-app-to-server
description: >
  Add UI to an existing MCP server, add an MCP Apps View to a tool, enrich MCP
  tools with interactive UI, or install MCP Apps without rewriting transport or
  auth. Use Mountly (mountly-mcp) as the View layer. Do not rewrite the server
  with raw ext-apps View HTML.
---

# Add UI to an existing MCP server with Mountly

Keep the user's transport, auth, prompts, and ordinary tools. Mountly only
installs Views + UI-linked tools via `registerMcpApps` before `connect`.

`registerMcpApps` takes the MCP SDK v2 `McpServer` (`@modelcontextprotocol/server`).
A server still on MCP SDK v1 moves to v2 first. With
`createMcpHandler`, call it inside the per-request factory.

## Do not

- Clone the Mountly or ext-apps monorepos
- Replace working `server.registerTool()` registrations wholesale
- Hand-write `ui://` HTML / postMessage protocol
- Call `server.connect(...)` before `registerMcpApps`

## Steps

1. Inventory tools whose results need UI (tables, forms, dashboards).
2. Add a View package beside the server (Vite app). Wrap a component with `createMcpView(...)`.
3. Configure Vite: `mountlyMcpViews({ apps: [{ entry, uri, name, … }] })`. URI must start with `ui://`.
4. Build: `npx mountly-mcp build` → `dist/mountly-mcp.manifest.json`.
5. Register before connect:

```ts
import { readMcpAppManifest } from "mountly-mcp/artifact";
import { registerMcpApps } from "mountly-mcp/server";

// existing McpServer instance, BEFORE server.connect(...)
const { artifacts } = await readMcpAppManifest("dist/mountly-mcp.manifest.json");

await registerMcpApps(server, {
  views: artifacts.map((artifact) => ({ artifact })),
  tools: [
    {
      name: "existing_or_new_tool",
      resourceUri: "ui://my-server/dashboard",
      config: {
        description: "…",
        inputSchema: {
          /* Zod or JSON Schema the server already uses */
        },
      },
      handler: async (args) => ({
        structuredContent: /* same payload the View reads via useToolResult */,
      }),
    },
    {
      name: "refresh_from_view",
      resourceUri: "ui://my-server/dashboard",
      visibility: ["app"],
      config: { description: "App-only refresh" },
      handler: async () => ({ structuredContent: {} }),
    },
  ],
});
```

Add `onToolError(error, tool)` beside `tools` to log what a handler throws and
return the text the client sees.

6. Leave non-UI tools on `server.registerTool(...)`.
7. Export a factory as default, then:
   `npx mountly-mcp dev --server ./path-to-factory.mjs --app <name>`
8. Verify: `npx mountly-mcp verify --strict` (CI: add `--render`).

## Reading tool data in the View

```ts
const result = useToolResult<{ structuredContent?: MyData }>();
const data = result?.structuredContent;
```

App-initiated calls: `useMcpApp().callServerTool({ name, arguments })`.

## Cloudflare Workers

A Worker has no filesystem. Build with `mountlyMcpViews({ module: true, apps })`,
then register the Views it exports:

```ts
import views from "./dist/mountly-mcp.views.js";
await registerMcpApps(server, { views: views.map((artifact) => ({ artifact })), tools });
```

`mountly-mcp/server` resolves to its Workers build on its own (`workerd`
condition), so you need no `nodejs_compat`. Serve it with the SDK's
`createMcpHandler(factory).fetch`.

## ChatGPT

```bash
pnpm add @openai/mcp-extensions
```

- View build: `openaiUi: { preferredDisplayMode, availableDisplayModes }`
- Tools: `_meta: { ...openaiUiToolMeta({ entrypoints: [{ type: "global" }] }) }` from `mountly-mcp/openai/server`
- Entrypoint types: `global` (sidebar, optional `quickAction`), `thread` (conversation panel), `file` (viewer for `extensions`; parse input with `OpenAIFileEntrypointInputSchema`), `settings`
- View: `import { useOpenAIExtensions } from "mountly-mcp/react/openai"`
- Host: HTTPS Streamable HTTP at `/mcp`, ChatGPT Developer mode connector

## MCP Events (poll, push, webhook)

Use for "notify me when X happens". Needs an MCP 2.0 server (`@modelcontextprotocol/server` 2.6+). Claude Code subscribes by poll or push, ChatGPT by webhook:

- `const events = defineEvents({ events: { name: { input, payload, match?, onSubscribe? } }, getPrincipal })` from `mountly-mcp/events`
- `new McpServer(info, { extensions: [events.extension] })`; the SDK serves every `events/*` method
- `getPrincipal` turns webhook on (it needs an authenticated caller); `trustedOrigins` allows a local `http` receiver in dev
- Authorize with `onSubscribe` (throw `EventsError("forbidden", …)`) and `match(ctx, event, args)` (runs before each delivery); revoke with `events.handles[name].terminate(...)`
- Call `await events.emit(name, data)` when the change happens
- Register at least one tool on the server (ChatGPT needs one)
- ChatGPT users subscribe from a Work chat

Reference: `docs/examples/mcp-chatgpt-plugin/events-server.mjs`.

## Greenfield instead?

If there is no server yet, use the `create-mcp-app` skill / `npx mountly-mcp create`.
