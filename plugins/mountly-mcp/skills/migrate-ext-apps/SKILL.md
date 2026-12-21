---
name: migrate-ext-apps
description: >
  Migrate from @modelcontextprotocol/ext-apps templates, basic-server-react,
  useApp, or official MCP Apps SDK examples to mountly-mcp while keeping the
  protocol SDK underneath.
---

# Migrate an ext-apps View to Mountly

Keep the MCP SDK v2 (`@modelcontextprotocol/server`, `@modelcontextprotocol/client`)
and `@modelcontextprotocol/ext-apps` 2 as the protocol layer. A server still on
MCP SDK v1 moves to v2 as part of the migration. Replace hand-rolled View
lifecycle / singlefile HTML with a Mountly View build.

## Mapping

| Official ext-apps                          | Mountly                                                              |
| ------------------------------------------ | -------------------------------------------------------------------- |
| `useApp` / `App` + `connect()` in the View | `createMcpView` + bridge (no manual handshake)                       |
| `vite-plugin-singlefile` + `mcp-app.html`  | `mountlyMcpViews({ apps: [...] })` + `mountly-mcp build`             |
| `registerAppTool` / `registerAppResource`  | `registerMcpApps({ views, tools })`                                  |
| Clone `examples/basic-server-*`            | `npx mountly-mcp create` for new apps; migrate in place for existing |
| `basic-host` for local preview             | `npx mountly-mcp dev --server ./server.mjs`                          |

## Steps

1. Extract the React UI into a component that reads data from props or `useToolResult`.
2. Add a Mountly entry that calls `createMcpView(...)`.
3. Swap Vite config to `mountlyMcpViews`; remove singlefile HTML entry if unused.
4. Before `server.connect`, call:

```ts
import { readMcpAppManifest } from "mountly-mcp/artifact";
import { registerMcpApps } from "mountly-mcp/server";

const { artifacts } = await readMcpAppManifest("dist/mountly-mcp.manifest.json");
await registerMcpApps(server, {
  views: artifacts.map((artifact) => ({ artifact })),
  tools: [/* same names/handlers; add resourceUri + visibility */],
});
```

5. Remove View-side `new App()`, `PostMessageTransport`, and manual `ontoolresult` wiring. Calls such as `app.callServerTool(...)` move to `useMcpApp()` (or `props.mcp`), which keeps the same method names.
6. Keep host/bridge protocol code on ext-apps if the user is building a **host**.
7. `npx mountly-mcp verify --render --strict`.

## App-only tools

Official `_meta.ui.visibility: ["app"]` maps 1:1 to Mountly tool
`visibility: ["app"]` (string or array).
