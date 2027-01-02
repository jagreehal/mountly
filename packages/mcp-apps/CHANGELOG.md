# mountly-mcp

## 7.1.0

### Minor Changes

- 4463ffc: Deploy a scaffold with `pnpm start`, which serves Streamable HTTP at `/mcp` with a health check, allowed hostnames and graceful shutdown.
  
  - `registerMcpApps` takes `onToolError(error, tool)`: log a handler's error and choose the text the client sees.
  - Text-only clients on MCP 2026-07-28 list the tools they can use, without UI metadata.
  - Built Views carry a title and a language. Set `lang` to change it from `en`.
  - Scaffolds include Playwright and axe-core for `pnpm verify:render`.

## 7.0.0

### Major Changes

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

### Patch Changes

- Updated dependencies [826bbf9]
  - mountly@2.0.0
  - mountly-react@3.0.1
  - mountly-compose@0.2.1

## 6.0.0

### Major Changes

- 9c098c3: Compose pages from many teams' widgets as [json-render](https://github.com/vercel-labs/json-render) specs.
  
  - `mountly-compose`: `catalog.jsonRender` is a json-render catalog of the teams' widgets. Specs can use `$state`, `on`, `visible` and `repeat`. Render one with `mountPage` or `createPage` from `mountly-compose/react`, read the live page with `page.spec()`, or load `mountly-compose/browser` through an import map. Actions marked `inPage` update the page with no model call.
  - `mountly-vite-plugin`: `custom-elements.json` marks required props, and `validate` checks them.
  - `mountly-mcp`: Views use React or vanilla JS, `show_page` takes `{ spec }`, and `useOpenAIExtensions` covers files and resources.
  - `mountly-react` and `mountly-mcp` use React 19, and json-render moves to 0.24.

### Patch Changes

- Updated dependencies [9c098c3]
  - mountly-compose@0.2.0
  - mountly-react@3.0.0

## 5.0.1

### Patch Changes

- d32073c: `mountly-mcp dev --server` renders the View with no fixtures file. The host calls the linked tool once with no arguments, so a tool that takes none needs no `mcp.fixtures.json`.

## 5.0.0

### Major Changes

- 97f8e33: Support MCP SDK v2 and ship a 9 KB View bridge.
  
  `registerMcpApps` takes the v2 `McpServer` from `@modelcontextprotocol/server` as well as the v1 one, and works inside a `createMcpHandler` factory on protocol `2026-07-28`. It reads the caller's capabilities on each request, so an app-only tool answers with an error to a client that doesn't render MCP Apps. Handlers receive `(args, ctx)` with or without an `inputSchema`.
  
  Views now talk to the host through `McpViewClient`, a small client for MCP Apps `2026-01-26`. The inlined bridge drops from 788 KB to 9 KB, and the build minifies it.
  
  Migration:
  
  - `props.mcp` and `useMcpApp()` (React and Vue) return `McpViewClient`. It keeps the method names Views call: `callServerTool`, `sendMessage`, `updateModelContext`, `openLink`, `downloadFile`, `requestDisplayMode`, `getHostContext` and `addEventListener`.
  - `mountly-mcp/bridge` exports `McpViewClient` in place of `App` and `PostMessageTransport`. To feed it a message from a test or another transport, call `client.handleMessage(message)`.
  - `useAutoResize(app)` takes the client as a required argument.

## 4.5.0

### Minor Changes

- f698854: `embed.d.ts` keeps each prop's written type and JSDoc. It copies in the local and relative-import interfaces those types name, and types each event's `detail` from the callback's first argument, Vue `defineEmits` included.
  
  Existing web apps now run as MCP Apps:
  
  - The View build inlines `new Worker(new URL("./w.ts", import.meta.url))` workers, in Vue and Svelte components too.
  - `useDownload()` (React, Vue) and `downloadFile(app, file)` save files through the host's `ui/download-file`, with an `<a download>` fallback. `mountly-mcp dev` handles the request.
  - `mountlyMcpViews({ module: true })` writes `mountly-mcp.views.js`. Register those Views on Cloudflare Workers, where `mountly-mcp/server` resolves to a filesystem-free build. `artifacts` lists in-memory Views with `html` in place of `htmlPath`.
  - `mountly-react` and `mountly-mcp/react` support React 18 and 19.
  - `mountly-mcp doctor` lists sandbox issues with file:line and a fix for each: storage, path routers, downloads, workers, remote imports, hostname checks, relative `fetch` and `window.open`. Advisory checks print `warn`.

### Patch Changes

- Updated dependencies [f698854]
  - mountly-react@2.3.0

## 4.4.0

### Minor Changes

- cf8a4a5: Add `mountly-mcp/events` (experimental), MCP Events over webhooks for MCP 2.0 servers, tested end to end with ChatGPT. `defineEvents()` returns `events/list`, `events/subscribe` and `events/unsubscribe` handlers plus `emit()`, with Standard Webhooks signing, callback verification, retries, and per-delivery authorization.
  
  Document every ChatGPT Plugin Extensions entrypoint (`global`, `thread`, `file`, `settings`) and add the `mcp-chatgpt-plugin` example.
  
  `mountly-mcp doctor` finds `@openai/mcp-extensions` in the project's `node_modules`.
  
  `mountly-mcp create` templates use TypeScript 7 and add `pnpm lint` with type-aware oxlint.

## 4.3.0

### Minor Changes

- aaec396: ChatGPT support through `@openai/mcp-extensions`.
  
  `mountly-mcp` adds typed helpers that import the official OpenAI MCP Extensions SDK: `openaiUi` on Views, `openaiUiToolMeta` / `enableOpenAiExtensions` on the server (`mountly-mcp/openai/server`), and `useOpenAIExtensions` (`mountly-mcp/react/openai`). Resource and tool `_meta["openai/ui"]` flow through build and `registerMcpApps`. Doctor checks the peer when sources use these APIs.

## 4.2.0

### Minor Changes

- 490a27f: Compose pages from many teams' custom elements.
  
  - `mountly-vite-plugin`: `custom-elements.json` carries each component's and prop's JSDoc, each prop's type as written, a JSON Schema per prop with constraints from JSDoc tags (`@minimum`, `@maximum`, `@pattern`), and the component's `@slot`s. `peer: true` leaves the framework and runtime to the page's import map, so several distributions share one React. The build warns on callback names that match native events and on slots in light-DOM builds.
  - `mountly`: script-tag elements keep the children the page slots into them and project them through shadow DOM, including children added after mount.
  - `mountly-compose`: `loadCatalog` reads a registry of teams into one catalog for the system prompt, a JSON Schema, validation, repair, two-pass selection and edit turns. Host actions name the widget events an agent answers. `parsePartialTree` renders replies as they stream, `render` updates the page in place, and `connectView` runs a composed page in an MCP Apps view.
  - `mountly-mcp`: `mountly-mcp/compose` registers a `show_page` tool and `ui://` view, so the agent composes pages from the catalog. The dev host answers `ui/message`.

### Patch Changes

- Updated dependencies [490a27f]
  - mountly@1.3.0
  - mountly-compose@0.1.0

## 4.1.0

### Minor Changes

- cbd6037: Documentation accuracy pass, and golden-path DX for MCP Apps.
  
  `mountly`: the core entry is 2.3 KB gzipped, not the ~9 KB carried over from the
  previous runtime. API stability described a pre-1.0 package and froze a `0.6.x`
  line; it now states the 1.0 surface and its semver commitment. References to the
  `mountly-tsrx` adapter are gone, and React version claims say React 19 to match
  the adapter's declared peer.
  
  `mountly-mcp`: new `doctor` and `add` commands, `vanilla` listed in `--help`, and
  failures that carry a stable `mountly-mcp/...` code plus a `Next:` line naming
  the command or file to open. Scaffolds ship `serve-stdio.mjs` and resolve
  `dist/mountly-mcp.manifest.json` from the server module rather than the working
  directory, which an MCP host chooses for you. Docs gain a host matrix, a Mountly
  vs ext-apps page, canonical examples, and a `GLOSSARY.md` that the skills,
  templates, and docs are tested against.

### Patch Changes

- Updated dependencies [cbd6037]
  - mountly@1.0.1

## 4.0.2

### Patch Changes

- Updated dependencies [24e4f97]
  - mountly@1.0.0
  - mountly-react@2.1.0
  - mountly-vue@2.1.0
  - mountly-svelte@2.1.0

## 4.0.1

### Patch Changes

- 4c8bece: Framed verticals become full participants, strict CSP loading works, and MCP scaffolds stop breaking on create.
  
  **Typed cross-frame events** (`channel` on `iframeFeature` / `iframeModule` / `mountAsFrame`) — explicit, validated, versioned events in both directions. Not a bridge over the same-context bus.
  
  **Host-owned routing** (`mountly/router`, `createFeatureRouter`) — URL segments map to features; navigation within a segment calls `update` rather than remounting. Frames emit navigation events; the host stays the only history writer.
  
  **Strict CSP loading** — dynamic import fallback when `eval` is unavailable, so on-demand widgets load under MCP Apps–style CSP without `'unsafe-eval'`.
  
  **Frame failure reporting** — `readyTimeout` (default 10s, `0` disables) and `onError` when a cross-origin frame never handshakes.
  
  **Frame overlay breakout** (`bindFrameOverlay` / `openHostOverlay`) — framed widgets ask the host to open modals in the top document so UI is not clipped by the iframe box.
  
  **Host-owned history protocol** (`history:navigate` / `history:sync`, `bindFrameHistoryToRouter`) — frames never write `window.history`. `FeatureRouter` gains `replace()`.
  
  **Manifest `isolation: "iframe"`** — flip a vertical behind `iframeFeature` with `src`, `iframeTitle`, optional `sandbox` / `allow` / `placeholderUrl`.
  
  **Optional same-origin proxy** (`createSameOriginProxy` on `mountly-manifest/server`) — GET/HEAD prefix forwarder for cookies/relative assets. Never required for embed.
  
  **Pre-activation placeholders** (`placeholder` / `placeholderUrl`, `mountly/placeholder`) — static skeleton until the frame reports ready.
  
  **MCP scaffold fixes** — pin `mountly-mcp` to the generating CLI version (caret could not cross the 4.0 major). Adds `--framework vanilla` template that builds and passes verify.
- Updated dependencies [4c8bece]
  - mountly@0.5.0
  - mountly-react@2.0.3
  - mountly-svelte@2.0.4
  - mountly-vue@2.0.4

## 4.0.0

### Major Changes

- bffdef2: Phase 3: View-first API, one-package React install, chat-shaped host.
  
  `mountly-mcp` now speaks the MCP Apps spec's vocabulary throughout. The spec
  (Final, 2026-01-26) calls the whole server + UI product an **App**, and the
  iframe side of it a **View** — so "widget" is gone from this package's public
  surface. Core `mountly` is a general-purpose UI platform and keeps its own
  `WidgetModule` vocabulary; `mountly-mcp` re-exports it as `McpView`, so the word
  never crosses the boundary.
  
  Breaking:
  
  - Renamed: `createMcpWidget` → `createMcpView`, `createGenerativeWidget` →
    `createGenerativeView`, `mountlyMcpWidget` → `mountlyMcpViews`, `McpWidgetProps`
    → `McpViewProps`, `McpWidgetToolResult` → `McpAppToolResult`, bridge key
    `__mountlyMcpWidget__` → `__mountlyMcpView__`.
  - `useMcpHost()` → `useMcpApp()` (React and Vue). It returns the ext-apps `App`,
    which is what the official SDK's `useApp()` returns — the old name claimed it
    was the host. `use*Host*` now consistently means host-side data
    (`useHostContext`, `useHostStyles`, `useHostFonts`).
  - `runBridge({ widget })` → `runBridge({ view })`.
  - Error code `mountly-mcp/widget-mount-threw` → `mountly-mcp/view-mount-threw`
    (`MCP_ERROR_CODES.WIDGET_MOUNT_THREW` → `VIEW_MOUNT_THREW`). This is
    wire-visible in `notifications/message` params.
  - Scaffold entry is `src/view.tsx` / `src/view.ts` (was `src/widget.*`); built
    bundles are `view-<n>-<name>.{js,css}` (was `widget-<n>-…`); the dev host
    serves `/view.html` and `/view.meta.json`.
  - New public type `McpView` — the `mount`/`update`/`unmount` module the bridge
    drives. `createMcpView` and `publishMcpView` return it.
  
  Also:
  
  - `mountly` + `mountly-react` are dependencies of `mountly-mcp` — React apps
    install `mountly-mcp` + React only.
  - `mountly-mcp create --framework react` no longer lists `mountly-react` in the
    scaffold.
  - Dev host uses a conversation chrome (topbar, turns, artifact card, bottom
    composer) while keeping `#sandbox` / `#fixtures` / `#theme` / `#teardown`.
  
  No back-compat aliases: `mountly-mcp` has no users on 3.x yet, and an alias for
  every renamed symbol is exactly the translation layer this release removes.

## 3.1.0

### Minor Changes

- 1ef012b: Make the json-render MCP integration wire-compatible with `@json-render/mcp`, and bump `@json-render/core`/`@json-render/react` to 0.20.
  
  The json-render tool previously advertised an empty input schema
  (`{"type":"object","properties":{}}`) and a one-line description, so the catalog
  was decorative — the model was told nothing about the components it could use.
  
  - The tool now takes a single `spec` argument typed from `catalog.zodSchema()`,
    matching `@json-render/mcp`. (The schema must be a Zod _raw shape_; passing a
    bare `ZodType` is what produced the empty schema.)
  - The tool description now carries `catalog.prompt()`.
  - Tool results carry the spec in both wire formats: as JSON in
    `content[0].text` (what `@json-render/mcp`'s iframe hook reads) and as
    `structuredContent.spec` (what Mountly's hosts read). `useJsonRenderApp`
    reads either, so an iframe built against either package renders a server
    built with the other.
  - Input accepts the strict catalog schema **or** a looser spec shape. Core
    still marks `children` required on every element, which would otherwise
    reject common first-attempt model output at the SDK gate before the handler
    could repair it.
  
  **Breaking:** `REQUIRED_FIELDS_RULE` and `pruneDanglingChildren` are removed
  from `mountly-mcp/json-render/server`. Both were ports of unreleased upstream
  fixes and are redundant in `@json-render/core` 0.20 — the catalog prompt now
  carries the required-`children` rule verbatim, and `autoFixSpec` prunes
  dangling child references itself, including the repeat-container edge case.
  Callers using them directly can drop the calls; `streamSpec` is unaffected.

### Patch Changes

- Updated dependencies [a72d1b0]
- Updated dependencies [a72d1b0]
  - mountly@0.4.0
  - mountly-react@2.0.2
  - mountly-svelte@2.0.3
  - mountly-vue@2.0.3

## 3.0.1

### Patch Changes

- 2ad7d91: Improve runtime correctness, host safety, and MCP Apps DX across core and adapters.
  
  This patch fixes listener and timer leaks, hardens devtools rendering and controls, improves overlay and prefetch behavior, adds MCP sandbox export and verify JSON output, and aligns bootstrap and manifest validation for non-React hosts.
- Updated dependencies [2ad7d91]
  - mountly@0.3.2
  - mountly-vue@2.0.2
  - mountly-svelte@2.0.2

## 3.0.0

### Major Changes

- c07ea65: ## `verify --render` audits the assembled View
  
  A View that mounts is now checked with [axe](https://github.com/dequelabs/axe-core)
  and reports each violation as a `render/a11y` warning naming the rule, its
  impact, and the first failing element.
  
  This is the check a component-level tool cannot make. Every component in a View
  can be individually accessible and the composition still fail — a missing label,
  a heading order, a contrast pairing only exist once the parts are together, and
  a View assembled from a prompt is exactly where that happens.
  
  They are warnings, so an ordinary run stays green and only `--strict` fails on
  them. `axe-core` joins Playwright as an optional peer; without it the render
  tier behaves as before and the audit is skipped. axe is evaluated through the
  debugger protocol rather than injected as page script, so it reaches the View
  without the CSP granting `unsafe-eval` — the audit sees the same document a host
  renders, under the same restrictions.
  
  ## One vocabulary for declaring Views and tools
  
  **Breaking:** `createMcpAppServer()` takes `views` and `tools`, exactly as
  `registerMcpApps()` does. The `widgets: [{ uri, htmlPath, tool }]` shape and its
  `McpWidgetRegistration` / `McpWidgetTool` types are gone.
  
  ```ts
  // Before
  createMcpAppServer({
    name,
    version,
    widgets: [{ uri, htmlPath, tool: { name: "quote", inputSchema, handler } }],
  });
  
  // After
  createMcpAppServer({
    name,
    version,
    views: [{ uri, artifact: htmlPath }],
    tools: [{ name: "quote", resourceUri: uri, config: { inputSchema }, handler }],
  });
  ```
  
  `createMcpAppServer` was always a thin façade over `registerMcpApps` — it just
  owned the `McpServer` — but it accepted a second vocabulary that had to be
  translated, and that translation needed dedup logic because the old shape
  repeated a View once per tool. Declaring a View that backs several tools is now
  one entry and several tools, which is what it always meant.
  
  ## `typescript` is an optional peer of `mountly-vite-plugin`
  
  It powers the manifest fragment's `types` block and declaration emit, and
  nothing else, so it no longer ships as a hard dependency that drags a compiler
  into every install. Projects that build a widget almost always have TypeScript
  already. Without it the build still succeeds — the fragment is written without
  its `types` block, and typed remotes are unavailable until it is installed.
  
  `mountly-manifest` and `mountly-vite-plugin` also ship READMEs.

## 2.0.0

### Major Changes

- 5c5f022: MCP Apps: spec vocabulary, a real development host, conformance verification,
  and a TypeScript 7 build.
  
  **Breaking:** renamed type aliases are gone. `mountly-mcp` now re-exports the
  MCP Apps spec names from `@modelcontextprotocol/ext-apps` directly, so there is
  one vocabulary to learn instead of two:
  
  | Removed                  | Use instead                             |
  | ------------------------ | --------------------------------------- |
  | `DisplayMode`            | `McpUiDisplayMode`                      |
  | `HostContext`            | `McpUiHostContext`                      |
  | `HostCapabilities`       | `McpUiHostCapabilities`                 |
  | `AppCapabilities`        | `McpUiAppCapabilities`                  |
  | `McpHost`                | `App`                                   |
  | `McpCsp`                 | `McpUiResourceCsp`                      |
  | `McpResourceMeta`        | `McpUiResourceMeta`                     |
  | `McpResourcePermissions` | `McpUiResourcePermissions`              |
  | `McpToolMeta`            | `McpUiToolMeta`                         |
  | `McpToolVisibility`      | `McpUiToolVisibility`                   |
  | `ToolInput`              | `McpUiToolInputNotification["params"]`  |
  | `ToolResult`             | `McpUiToolResultNotification["params"]` |
  
  `McpWidgetProps` and `McpResourceDeclaration` stay — they are mountly's own.
  
  ## Build a View from any framework
  
  - `mountly-mcp/vue` and `mountly-mcp/svelte` — build MCP App views from Vue and
    Svelte components, not just React.
  - `mountly-mcp/vite` — a Vite plugin that turns a component entry into a
    `ui://` resource plus sidecar in one `vite build`.
  - `mountlyMcpWidget({ apps: [...] })` builds multiple independent Views through
    Vite build environments and emits `dist/mountly-mcp.manifest.json`. Use
    `mountly-mcp build` for the full collection and `mountly-mcp dev --app <name>`
    to select one View during development. The original single-View configuration
    continues to work.
  - `streamToolInput` opt-in for `ui/notifications/tool-input-partial`, surfaced
    as `toolInputPartial` (and `useToolInputPartial()` in React).
  - `useRequestDisplayMode()`, which honours the spec's requirement to check
    `availableDisplayModes` before requesting a change.
  
  ## Develop against a real host
  
  ```bash
  npx mountly-mcp dev
  ```
  
  Builds the widget, serves it in a local host, and rebuilds on save. Config comes
  from the `mountlyMcpWidget()` plugin already in your vite config, so there is
  nothing extra to set up.
  
  It's a real host rather than a preview: two origins as the spec requires, a
  sandbox proxy that enforces the CSP and permissions the sidecar declares, and
  the full `ui/initialize` handshake. Sample tool results come from
  `mcp.fixtures.json`, one button each, so the update path is exercised and not
  just the first render.
  
  `--server ./server.js` points it at a module default-exporting your MCP server.
  Fixtures then carry the tool's arguments and the view renders what your handler
  really returns, and tool calls the view makes itself — including `visibility:
  ["app"]` tools the model never sees — are routed to your server instead of
  returning a stub.
  
  `mountly-mcp/dev` exports `startDevHost`, `connectMcpServer` for driving an
  untransported server module in-process, and `sandboxProxyHtml()`. The sandbox
  proxy is the security boundary — it builds the CSP from the sidecar and decides
  what a View may execute and reach — and is now one compiled module rather than a
  string copied into every harness that needs a host, with runtime text escaped
  before inline-script insertion so a future `</script>` literal cannot break the
  document. The browser-side host protocol is implemented by the official
  published `AppBridge`; Mountly owns only the development UI, server routing, and
  the proxy around it.
  
  ## Install into the server you own
  
  `registerMcpApps(server, { views, tools })` installs Views and linked tools into
  an existing unconnected `McpServer`, leaving transport, auth, ordinary MCP
  features, and deployment under application control. `createMcpAppServer` and
  `serveStdio` are retained as compatibility conveniences.
  
  ## Verify what you built
  
  `mountly-mcp verify` and the public `mountly-mcp/testing` module provide one
  conformance engine for local use and CI. Errors fail; warnings fail only with
  `--strict`. Static reports identify themselves without creating a warning.
  `--render` loads each View in a real browser, waits for the bridge's explicit
  mounted state, and fails on timeout, mount errors, or an empty View root.
  `report.mode` names the tier that produced a result. Playwright remains an
  optional peer.
  
  The bridge publishes that outcome as `data-mountly-mcp-state` on the View root —
  `mounted` once your widget's `mount` resolves, `error` if the boundary replaced
  it. It only moves forward, so end-to-end tests can wait on it too.
  
  ## TypeScript 7
  
  TypeScript 7 is the native compiler and its npm package no longer exports the
  classic in-process compiler API, so everything that reached for it needed a new
  route.
  
  Declarations now come from `tsc --emitDeclarationOnly` in each package's build
  script instead of tsup's `dts` step, which depends on `rollup-plugin-dts` and
  that removed API. Every `types` path in every `exports` map is unchanged —
  `src/x.ts` still lands at `dist/x.d.ts` — but declarations are emitted per
  module rather than bundled per entry, so a `.d.ts` may now import from a sibling
  `.d.ts` in the same package.
  
  `mountlyManifestFragmentPlugin` asks the TypeScript checker
  (`typescript/unstable/sync`) which names a source entry exports, replacing a
  hand-walked AST. The checker sees through re-exports and `export * from`, which
  the walk missed, and type-only exports are dropped — `types.module` and
  `types.exports[…].names` describe what a host can import at runtime. Declaration
  emit for the fragment drives the `tsc` binary, so the widget's own tsconfig
  stays authoritative.
  
  ## Fixed
  
  - The Vite plugin now replaces `process.env.NODE_ENV`. Vite's lib mode leaves it
    for a consuming bundler, but the bundle is inlined into HTML and run in a
    sandboxed iframe where `process` is undefined — so React and Vue views threw
    on their first environment check. Any view built with `mountly-mcp/vite`
    should be rebuilt.
  - `_meta.ui.visibility` is emitted as an array (`["app"]`), as the spec
    requires, instead of a bare string.
  - Servers negotiate the `io.modelcontextprotocol/ui` extension and fall back to
    text-only tools (no UI metadata, no `ui://` resources, no app-only tools) for
    hosts that don't support MCP Apps.
  - Tool results always carry a `content` block, derived from `structuredContent`
    when a handler omits it.
  - `awaitToolResult` and `displayModes` now reach the view, so `ui/initialize`
    matches what the sidecar declares.
  - CDN-mode HTML loads the widget bundle before the bridge, which previously
    threw on boot.
  - Plain JSON Schema tool inputs and outputs are converted for SDK 1.x instead of
    crashing during tool registration; existing Zod schemas/raw shapes remain
    supported.
  - The view bridge now composes with consumer notification handlers, relies on
    the SDK's single automatic resize observer, and cleans up listeners and the
    owned transport during teardown.
  - Immediate views receive the initial host context, and failed initialization
    renders an error state without leaking an unhandled promise rejection.
  - `mountly`'s dynamic-import helper no longer builds its `Function` at module
    scope, so bundles boot under the CSP MCP Apps hosts enforce.
  - The official `@modelcontextprotocol/sdk` is now a runtime dependency rather
    than an optional peer, so `mountly-mcp/server` works from a normal install.
  
  The package moved to `packages/mcp-apps/` in the repo — the published name is
  still `mountly-mcp`, so nothing changes for installs.

### Patch Changes

- Updated dependencies [5c5f022]
  - mountly-react@2.0.1
  - mountly-svelte@2.0.1
  - mountly-vue@2.0.1
  - mountly@0.3.1

## 1.0.0

### Minor Changes

- ad95cff: BREAKING: simplify the package surface. mountly stays import-map-native — the import map already pins one URL per bare specifier, so the browser loads one React. The Module-Federation-style share-scope runtime and SPA-shell layer have been removed; they re-solved a problem import maps don't have.

  Removed packages:

  - `mountly-share` — share-scope resolution + runtime admission. Gone. The genuinely useful check (duplicate-React / version skew) already lives in `validateManifest`, derived from `platform.imports`.
  - `mountly-shell` / `mountly-shell-tanstack` — SPA-shell orchestration. Gone. Use your router's native lazy-route loading (e.g. TanStack Router `createLazyRoute`) to `import()` a remote when its route activates.
  - `mountly-tsrx` — dropped.

  Merged: `mountly-mcp-react`, `mountly-mcp-server`, `mountly-json-render` are now subpaths of `mountly-mcp` (`mountly-mcp/react`, `mountly-mcp/server`, `mountly-mcp/json-render`).

  Folded: `mountly-contracts` is now `mountly/contracts` (zod-free; `mountly` core has zero runtime dependencies again).

  `mountly` (`mountly/runtime`): removed `loadRemote`, `initShareScope`, and the `mountly-share` dependency. `bootstrapMountly` no longer locks a share scope.

  `mountly-manifest`: removed `platform.shared`, per-vertical `shared`, the `mounts`/`routes` schema, `defaultReactPlatformShared`, and all share-scope re-exports. The `mountly manifest resolve` CLI subcommand is gone (`validate` / `compose` / `codegen` remain).

  `mountly-vite-plugin`: removed `mode: "shell"`, `shareStrict`, and the `shared`/`mounts` fragment options; `mountlyHostPlugin` now has one (widget/host) mode. Added `mountlyRemote({ name, exposes })` — a drop-in remote plugin (`vite build`, no build script, no `shared`). `mountlyHostPlugin` gains federation-style `remotes: { name: url }` (fetches the remote's published fragment to auto-wire the import map + types); the previous `remotes` dev-origin-override option is renamed `devOrigins`.

  `mountly-mcp` also gains the `./json-render` subpath: generative UI. `createGenerativeWidget({ catalog, components })` renders [`@json-render`](https://github.com/vercel-labs/json-render) specs as MCP Apps widgets — reading the spec from the tool result, resolving `$state` bindings, and routing the rendered UI's actions back to the agent via `App.sendMessage`. `streamSpec({ catalog, model, prompt })` (the `mountly-mcp/json-render/server` entry, model-agnostic) turns a prompt into UI: `await .result` for the final validated spec, or iterate `.partialSpecStream` to watch the UI build element by element. `useUIStream`/`useChatUI` and `compileTextStreamToSpecs` are re-exported. `streamSpec` also ships local ports of two not-yet-released json-render repairs — a prompt rule requiring a `children` array on every element, and pruning of children references to elements the model never defined (reported in `fixes`) — to be dropped once `@json-render/core` releases past 0.19.0. See `docs/examples/mcp-generative-demo`.

### Patch Changes

- 814f6e8: Fix `exports` condition order so the packages are typed for `node16`/`nodenext` consumers.

  Every subpath listed `import` before `types`. Export conditions match in order, so `import` always won and the `types` condition was never reached — anyone on `moduleResolution: node16` or `nodenext` resolved these packages as untyped and fell back to `any`. `bundler` resolution masked it by finding the adjacent `.d.ts` on its own.

  No runtime change; `types` now comes first on all 38 subpaths.

- Updated dependencies [814f6e8]
- Updated dependencies [ad95cff]
  - mountly@0.3.0
  - mountly-react@2.0.0
