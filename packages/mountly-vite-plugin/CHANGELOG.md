# mountly-vite-plugin

## 2.0.0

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
  - mountly-manifest@2.0.0

## 1.8.0

### Minor Changes

- 9c098c3: Compose pages from many teams' widgets as [json-render](https://github.com/vercel-labs/json-render) specs.
  
  - `mountly-compose`: `catalog.jsonRender` is a json-render catalog of the teams' widgets. Specs can use `$state`, `on`, `visible` and `repeat`. Render one with `mountPage` or `createPage` from `mountly-compose/react`, read the live page with `page.spec()`, or load `mountly-compose/browser` through an import map. Actions marked `inPage` update the page with no model call.
  - `mountly-vite-plugin`: `custom-elements.json` marks required props, and `validate` checks them.
  - `mountly-mcp`: Views use React or vanilla JS, `show_page` takes `{ spec }`, and `useOpenAIExtensions` covers files and resources.
  - `mountly-react` and `mountly-mcp` use React 19, and json-render moves to 0.24.

## 1.7.0

### Minor Changes

- f698854: `embed.d.ts` keeps each prop's written type and JSDoc. It copies in the local and relative-import interfaces those types name, and types each event's `detail` from the callback's first argument, Vue `defineEmits` included.
  
  Existing web apps now run as MCP Apps:
  
  - The View build inlines `new Worker(new URL("./w.ts", import.meta.url))` workers, in Vue and Svelte components too.
  - `useDownload()` (React, Vue) and `downloadFile(app, file)` save files through the host's `ui/download-file`, with an `<a download>` fallback. `mountly-mcp dev` handles the request.
  - `mountlyMcpViews({ module: true })` writes `mountly-mcp.views.js`. Register those Views on Cloudflare Workers, where `mountly-mcp/server` resolves to a filesystem-free build. `artifacts` lists in-memory Views with `html` in place of `htmlPath`.
  - `mountly-react` and `mountly-mcp/react` support React 18 and 19.
  - `mountly-mcp doctor` lists sandbox issues with file:line and a fix for each: storage, path routers, downloads, workers, remote imports, hostname checks, relative `fetch` and `window.open`. Advisory checks print `warn`.

## 1.6.0

### Minor Changes

- 490a27f: Compose pages from many teams' custom elements.
  
  - `mountly-vite-plugin`: `custom-elements.json` carries each component's and prop's JSDoc, each prop's type as written, a JSON Schema per prop with constraints from JSDoc tags (`@minimum`, `@maximum`, `@pattern`), and the component's `@slot`s. `peer: true` leaves the framework and runtime to the page's import map, so several distributions share one React. The build warns on callback names that match native events and on slots in light-DOM builds.
  - `mountly`: script-tag elements keep the children the page slots into them and project them through shadow DOM, including children added after mount.
  - `mountly-compose`: `loadCatalog` reads a registry of teams into one catalog for the system prompt, a JSON Schema, validation, repair, two-pass selection and edit turns. Host actions name the widget events an agent answers. `parsePartialTree` renders replies as they stream, `render` updates the page in place, and `connectView` runs a composed page in an MCP Apps view.
  - `mountly-mcp`: `mountly-mcp/compose` registers a `show_page` tool and `ui://` view, so the agent composes pages from the catalog. The dev host answers `ui/message`.

### Patch Changes

- mountly-manifest@1.1.1

## 1.5.0

### Minor Changes

- 45e067a: Script embeds gain three features.
  
  - **Function props from the host.** `on*` props still dispatch DOM events. Any other function-typed prop (`getToken: () => Promise<string>`, `format(value: number): string`) is a property the host assigns, so the component receives the host's function and its return value. These props never appear as attributes, which keeps tokens out of the page's markup.
  - **Web Workers across origins.** `defineElementsConfig` routes each `new Worker(…)` through a same-origin `blob:` shim that imports the real script, so a distribution served from a CDN can start its workers on the consumer's page. Same-origin workers run as written. Workers build as ES modules and keep the provider's `import.meta.url`.
  - **`usePortalContainer()` in `mountly-react`.** Under `shadow: true` it returns a node inside the widget's shadow root, so dialogs, popovers and menus keep the adopted stylesheet. It returns `null` in light DOM, which Radix reads as `document.body`: `<PopoverPrimitive.Portal container={usePortalContainer()}>`.

### Patch Changes

- mountly-manifest@1.1.1

## 1.4.0

### Minor Changes

- 1c8d709: Add `shadow: true` to `defineElementsConfig`. Every element in the distribution
  then renders into its own shadow root: the build emits one stylesheet that it
  injects into no document, and each element adopts it into its own root. The
  host's CSS stays out of the component, and the component's CSS stays out of the
  host's document. Light DOM remains the default, since the usual consumer is a
  page whose design system should reach in.
- 1c8d709: Add script-tag component distributions. `defineElementsConfig({ prefix, elements })` takes a
  glob of ordinary React, Vue or Svelte components, infers each one's framework from its file
  extension, and reads its props from the source — React prop types, Vue's `defineProps` and
  `defineEmits`, Svelte 5's `$props` rune. Each becomes a custom element with real attributes,
  real properties and real DOM events: no JSON prop blob, no callback map, and nothing for the
  consumer to install or initialize beyond one script tag. Vue's Options API, quoted prop names
  like `'aria-label'` and method-syntax callbacks are read too, and a contract the build cannot
  read fully fails the build rather than shipping an element that ignores half its props.
  
  Mountly's own controls live under `data-mountly-*`, so a component is free to have props named
  `trigger` or `mount`.
  
  Vue and Svelte builds need no compiler plugin in the config: the build reads the extensions it
  globbed and brings `@vitejs/plugin-vue` or `@sveltejs/vite-plugin-svelte` itself, and refuses a
  second copy rather than transforming twice.
  
  The build emits `embed.d.ts` for typed tags and a `custom-elements.json` manifest for editor
  autocomplete alongside a lazily loaded `embed.js`, which registers every tag and downloads
  nothing until an element connects. One distribution may mix frameworks; components in it
  share their framework chunk. Props and data changes made during an asynchronous mount are
  retained.

### Patch Changes

- mountly-manifest@1.1.1

## 1.3.0

### Minor Changes

- 24e4f97: Replace the island runtime with a 2.3 KB core.
  
  `mountly/host/auto` shipped 8.2 KB gzipped across two files; `mountly/auto` ships
  2.3 KB in one. The JSON `data-mountly-island` payload, the loader registry and
  the twenty-odd knobs around them are gone, replaced by plain `data-*`
  attributes.
  
  **Breaking**
  
  - `data-mountly-island='{"id":…,"moduleId":…}'` → `data-mountly="<url>"`,
    `data-on`, `data-preload`, `data-props`, `data-target`, `data-toggle`,
    `data-css`.
  - `mountly/island`, `mountly/host` and `mountly/host/auto` are removed. Use
    `mountly` (`mountly()` / `mount` / `unmount` / `update`) and `mountly/auto`.
  - `createOnDemandFeature` and friends moved from `mountly` to `mountly/feature`.
  - `skipIfHydrated`, `forceRemount`, `hydratedAttr`, `requireSsrMarker`,
    `ssrMarkerAttr` and `warnOnHydrationMismatch` collapse into
    `data-mountly-state="mounted"`.
  - `waitForParent` is gone: a MutationObserver picks up islands added at any
    time, including ones a parent widget renders.
  - `retry` / `retryDelayMs` are gone: pass `load` to `mountly()` instead.
  - `data-mountly-reserve` is gone: use `style="min-height: …"`.
  - `once` inverted — activation mounts once by default; `data-toggle` opts in to
    click-to-close.
  - `mountly:refresh` / `mountly:unmount` control events are gone: call
    `update(el, props)` / `unmount(el)`. `mountly:mount`, `mountly:unmount` and
    `mountly:error` are still dispatched.
  - `activateOnMediaQuery` / `preloadOnMediaQuery` fold into the trigger itself:
    `data-on="media:(min-width: 60rem)"`.
  
  **No import map for a plain-HTML host**
  
  The adapters now bundle `mountly/shadow` and `mountly/assets` instead of
  externalising them, and `mountly-vite-plugin`'s self-contained build bundles
  `mountly/*` too. A widget built either way carries everything it needs, so
  dropping it into a page takes zero import-map entries — down from fifteen in
  the quickstart. The peer build still externalises them; sharing through the
  host's import map is the point of that build.
  
  The trade-off: a self-contained widget now carries its own mountly module cache
  and analytics, so a host that also imports `mountly` sees separate state. Use
  the peer build on any host with a bundler — the same rule that already applied
  to React.
  
  **`<mountly-feature>` is a shim over the core**
  
  The custom element had its own trigger resolution, props parsing, mount-target
  handling and lifecycle — a second implementation of the island system with a
  different vocabulary. It now translates its attributes to the core's and calls
  `wire()`. `mountly/elements` drops from 8.3 KB to 5.8 KB gzipped, and
  `mountly/feature` is loaded dynamically, only when a module is registered with
  `loadData`, `getCacheKey` or `render`.
  
  Behaviour changes in the element:
  
  - `preload-on` is opt-in. It used to default to the activation trigger for
    `hover`/`viewport`/`idle`, which preloads on the very event that mounts.
  - Invalid JSON in `props` puts the element in `data-mountly-state="error"` and
    fires `mountly:error`, instead of warning and mounting with `{}`. This holds
    at any point in the element's life, not just at registration.
  - `url-events` is gone; the `url` trigger covers `popstate`, `hashchange`,
    `pushState` and `replaceState`.
  
  **Custom triggers**
  
  `triggers` is exported: a plain object of `(el, arg, run) => teardown`. Assign
  to it to add one. This replaces the `registerTriggerPlugin` / `createPluginTrigger`
  API that the docs described but the source never contained.
  
  **Lifecycle fixes**
  
  - A widget whose `mount()` returns a rejected promise now lands in
    `data-mountly-state="error"` and dispatches `mountly:error`, instead of
    stranding the island in `loading` behind an unhandled rejection. The island
    is left genuinely unmounted, so the next intent retries it.
  - `unmount()` during a load is honoured: the module arriving a moment later no
    longer mounts over the caller's decision, and a widget that finishes an async
    mount after an unmount is torn down rather than left on the page.
  - A teardown that is still unwinding no longer erases the mount that replaced
    it. This covers all three ways it happened: a superseded in-flight `mount()`,
    a widget whose `unmount()` keeps working after it returns, and a `stop()` plus
    re-`wire()` that used to drop the pending teardown with the old state. A new
    mount waits the old one out.
  - Async `update()` joins the same lifecycle queue, reports rejections through
    `mountly:error`, and cannot finish late over a newer mount. The queue is keyed
    by mount target, so separate triggers sharing one `data-target` serialize too.
  - A teardown returned by `wire()` is bound to the state it created and is
    idempotent; calling an old teardown again cannot stop a later re-wire.
  - URL-backed custom elements pass the registered bundle URL as `moduleUrl`
    while retaining the module id as their independent load/cache key.
  - A `data-on` list with one unknown trigger name — `data-on="click telepathy"` —
    now wires nothing at all. It used to attach the valid listener before
    throwing, so the island reported an error and still mounted on click.
  - Switching a `<mountly-feature>` from a URL-backed module id to a
    factory-backed one clears `data-css` instead of keeping the previous
    module's stylesheet.
  - A `data-preload` trigger that fires synchronously — `media:` when the query
    already matches — no longer hits a temporal dead zone and error the island
    out.
  - The built `dist` restores `/* @vite-ignore */` on the CSP fallback
    `import()`; esbuild strips it in every minify mode, and Vite matches that
    exact comment before deciding to warn.
  - `runBridge` latches `data-mountly-mcp-state="error"`. A View that threw once
    still recovers visually on a later notification, but the recorded outcome
    `verify --render` reads stays `error`, which is what the comment always
    claimed.

### Patch Changes

- Updated dependencies [24e4f97]
  - mountly-manifest@1.1.1

## 1.2.3

### Patch Changes

- Updated dependencies [4c8bece]
  - mountly-manifest@1.1.0

## 1.2.2

### Patch Changes

- mountly-manifest@1.0.3

## 1.2.1

### Patch Changes

- 2ad7d91: Improve runtime correctness, host safety, and MCP Apps DX across core and adapters.
  
  This patch fixes listener and timer leaks, hardens devtools rendering and controls, improves overlay and prefetch behavior, adds MCP sandbox export and verify JSON output, and aligns bootstrap and manifest validation for non-React hosts.
- Updated dependencies [2ad7d91]
  - mountly-manifest@1.0.2

## 1.2.0

### Minor Changes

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

## 1.1.0

### Minor Changes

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

- 9865d92: `mountlyHostPlugin` now applies Vite's `base` to the import map it injects.
  
  Import maps are resolved against the document, not the bundler, so a host deployed under a sub-path — GitHub Pages, a reverse proxy, anything that isn't the server root — emitted remote URLs like `/remote/dist/Badge.js` that resolved against the origin root and 404'd. Every remote failed to load.
  
  Production builds now prefix site-relative import-map URLs with the resolved `base`. Absolute (`https:`), protocol-relative (`//`) and `data:` URLs are left untouched, and a root base (`/`) is a no-op, so nothing changes for hosts served from the root. Dev is unaffected — it already resolved through `devOrigins`.
- Updated dependencies [5c5f022]
  - mountly-manifest@1.0.1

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
  - mountly-manifest@1.0.0
