---
"mountly": major
"mountly-mcp": major
"mountly-manifest": major
"mountly-svelte": major
"mountly-vite-plugin": major
"mountly-react": patch
"mountly-vue": patch
"mountly-compose": patch
"mountly-tailwind": patch
---

mountly-mcp runs on MCP SDK v2 (`@modelcontextprotocol/server` 2.6) and ext-apps 2.2. `mountly-mcp/events` builds on the SDK's `EventsExtension` and serves poll, push and webhook delivery. Views build and serve through the App manifest, and Svelte support targets Svelte 5.

Migration:

- **mountly-mcp server.** Import `McpServer` from `@modelcontextprotocol/server` and pass it to `registerMcpApps`, `registerComposeApp` and `enableOpenAiExtensions`. Serve HTTP with `createMcpHandler(factory)` and stdio with `@modelcontextprotocol/server/stdio`. Install `@modelcontextprotocol/client` (optional peer) when you call `connectInProcess()`. Use `McpServer` where you used `McpAppsServer`.
- **mountly-mcp/events.** Pass `events.extension` in `new McpServer(info, { extensions })`. Filter deliveries with the event's `match(ctx, event, args)`, authenticate callers with `getPrincipal`, refuse subscriptions by throwing `EventsError` from `onSubscribe`, and verify webhooks with `verifyWebhookRequest` from `@modelcontextprotocol/client/ext/events`. Options map to `webhookStore`, `trustedOrigins`, `webhookSender`, `webhookRetryDelaysMs` and `webhookTtlMs`. Import `nodeWebhookSender` from `@modelcontextprotocol/server/ext/events/node`.
- **mountly-mcp Views.** Register Views with `{ artifact }` from `readMcpAppManifest()` and verify with `mountly-mcp verify --manifest`. `mountlyMcpViews()` takes `{ apps: [...] }`. Declare `displayModes` in the Vite config; the build writes them to `_meta.ui.availableDisplayModes`, and the dev host offers the declared modes. `startDevHost()` takes `{ artifact }` and serves `/view.declaration.json`. `mountly-mcp dev` rebuilds the View on every edit.
- **mountly.** Build platform buses with `createTypedPlatformBus<YourEvents>({ validators })`. Configure `defineMountlyFeature()` with `source` and `scan`. Scaffolds pin current adapter versions and TypeScript 7.1.
- **mountly-manifest.** Load remotes with `loadVertical`.
- **mountly-svelte.** Pass a Svelte 5 component to `createWidget(Component)`; the adapter mounts it with `mount` and `unmount` from `svelte` and forwards `update()` to its props.
- **mountly-vite-plugin.** Read `build.rolldownOptions` from the returned config. The plugin needs TypeScript 7.1 or later.
- **Node.** The repo requires Node 24.15 or later.

Dependency updates: `zod` ^4.6.7, `@modelcontextprotocol/ext-apps` ^2.2.0, `@openai/mcp-extensions` ^0.3.0 (`elicitInputLegacy` serves 2025-era connections; use `requestFormInput` on 2026-07-28) and `tailwindcss` ^4.3.5. The adapters and mountly-manifest accept mountly 2.
