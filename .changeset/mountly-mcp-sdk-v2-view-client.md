---
"mountly-mcp": major
---

Support MCP SDK v2 and ship a 9 KB View bridge.

`registerMcpApps` takes the v2 `McpServer` from `@modelcontextprotocol/server` as well as the v1 one, and works inside a `createMcpHandler` factory on protocol `2026-07-28`. It reads the caller's capabilities on each request, so an app-only tool answers with an error to a client that doesn't render MCP Apps. Handlers receive `(args, ctx)` with or without an `inputSchema`.

Views now talk to the host through `McpViewClient`, a small client for MCP Apps `2026-01-26`. The inlined bridge drops from 788 KB to 9 KB, and the build minifies it.

Migration:

- `props.mcp` and `useMcpApp()` (React and Vue) return `McpViewClient`. It keeps the method names Views call: `callServerTool`, `sendMessage`, `updateModelContext`, `openLink`, `downloadFile`, `requestDisplayMode`, `getHostContext` and `addEventListener`.
- `mountly-mcp/bridge` exports `McpViewClient` in place of `App` and `PostMessageTransport`. To feed it a message from a test or another transport, call `client.handleMessage(message)`.
- `useAutoResize(app)` takes the client as a required argument.
