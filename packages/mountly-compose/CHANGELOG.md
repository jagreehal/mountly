# mountly-compose

## 0.2.1

### Patch Changes

- 826bbf9: mountly-mcp runs on MCP SDK v2 (`@modelcontextprotocol/server` 2.6) and ext-apps 2.2. `mountly-mcp/events` builds on the SDK's `EventsExtension` and serves poll, push and webhook delivery. Views build and serve through the App manifest, and Svelte support targets Svelte 5.
  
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

## 0.2.0

### Minor Changes

- 9c098c3: Compose pages from many teams' widgets as [json-render](https://github.com/vercel-labs/json-render) specs.
  
  - `mountly-compose`: `catalog.jsonRender` is a json-render catalog of the teams' widgets. Specs can use `$state`, `on`, `visible` and `repeat`. Render one with `mountPage` or `createPage` from `mountly-compose/react`, read the live page with `page.spec()`, or load `mountly-compose/browser` through an import map. Actions marked `inPage` update the page with no model call.
  - `mountly-vite-plugin`: `custom-elements.json` marks required props, and `validate` checks them.
  - `mountly-mcp`: Views use React or vanilla JS, `show_page` takes `{ spec }`, and `useOpenAIExtensions` covers files and resources.
  - `mountly-react` and `mountly-mcp` use React 19, and json-render moves to 0.24.

## 0.1.0

### Minor Changes

- 490a27f: Compose pages from many teams' custom elements.
  
  - `mountly-vite-plugin`: `custom-elements.json` carries each component's and prop's JSDoc, each prop's type as written, a JSON Schema per prop with constraints from JSDoc tags (`@minimum`, `@maximum`, `@pattern`), and the component's `@slot`s. `peer: true` leaves the framework and runtime to the page's import map, so several distributions share one React. The build warns on callback names that match native events and on slots in light-DOM builds.
  - `mountly`: script-tag elements keep the children the page slots into them and project them through shadow DOM, including children added after mount.
  - `mountly-compose`: `loadCatalog` reads a registry of teams into one catalog for the system prompt, a JSON Schema, validation, repair, two-pass selection and edit turns. Host actions name the widget events an agent answers. `parsePartialTree` renders replies as they stream, `render` updates the page in place, and `connectView` runs a composed page in an MCP Apps view.
  - `mountly-mcp`: `mountly-mcp/compose` registers a `show_page` tool and `ui://` view, so the agent composes pages from the catalog. The dev host answers `ui/message`.
