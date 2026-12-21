# mountly-react

## 3.0.1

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
- Updated dependencies [826bbf9]
  - mountly@2.0.0

## 3.0.0

### Major Changes

- 9c098c3: Compose pages from many teams' widgets as [json-render](https://github.com/vercel-labs/json-render) specs.
  
  - `mountly-compose`: `catalog.jsonRender` is a json-render catalog of the teams' widgets. Specs can use `$state`, `on`, `visible` and `repeat`. Render one with `mountPage` or `createPage` from `mountly-compose/react`, read the live page with `page.spec()`, or load `mountly-compose/browser` through an import map. Actions marked `inPage` update the page with no model call.
  - `mountly-vite-plugin`: `custom-elements.json` marks required props, and `validate` checks them.
  - `mountly-mcp`: Views use React or vanilla JS, `show_page` takes `{ spec }`, and `useOpenAIExtensions` covers files and resources.
  - `mountly-react` and `mountly-mcp` use React 19, and json-render moves to 0.24.

## 2.3.0

### Minor Changes

- f698854: `embed.d.ts` keeps each prop's written type and JSDoc. It copies in the local and relative-import interfaces those types name, and types each event's `detail` from the callback's first argument, Vue `defineEmits` included.
  
  Existing web apps now run as MCP Apps:
  
  - The View build inlines `new Worker(new URL("./w.ts", import.meta.url))` workers, in Vue and Svelte components too.
  - `useDownload()` (React, Vue) and `downloadFile(app, file)` save files through the host's `ui/download-file`, with an `<a download>` fallback. `mountly-mcp dev` handles the request.
  - `mountlyMcpViews({ module: true })` writes `mountly-mcp.views.js`. Register those Views on Cloudflare Workers, where `mountly-mcp/server` resolves to a filesystem-free build. `artifacts` lists in-memory Views with `html` in place of `htmlPath`.
  - `mountly-react` and `mountly-mcp/react` support React 18 and 19.
  - `mountly-mcp doctor` lists sandbox issues with file:line and a fix for each: storage, path routers, downloads, workers, remote imports, hostname checks, relative `fetch` and `window.open`. Advisory checks print `warn`.

## 2.2.0

### Minor Changes

- 45e067a: Script embeds gain three features.
  
  - **Function props from the host.** `on*` props still dispatch DOM events. Any other function-typed prop (`getToken: () => Promise<string>`, `format(value: number): string`) is a property the host assigns, so the component receives the host's function and its return value. These props never appear as attributes, which keeps tokens out of the page's markup.
  - **Web Workers across origins.** `defineElementsConfig` routes each `new Worker(…)` through a same-origin `blob:` shim that imports the real script, so a distribution served from a CDN can start its workers on the consumer's page. Same-origin workers run as written. Workers build as ES modules and keep the provider's `import.meta.url`.
  - **`usePortalContainer()` in `mountly-react`.** Under `shadow: true` it returns a node inside the widget's shadow root, so dialogs, popovers and menus keep the adopted stylesheet. It returns `null` in light DOM, which Radix reads as `document.body`: `<PopoverPrimitive.Portal container={usePortalContainer()}>`.

### Patch Changes

- Updated dependencies [45e067a]
  - mountly@1.2.0

## 2.1.0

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
  - mountly@1.0.0

## 2.0.3

### Patch Changes

- Updated dependencies [4c8bece]
  - mountly@0.5.0

## 2.0.2

### Patch Changes

- Updated dependencies [a72d1b0]
- Updated dependencies [a72d1b0]
  - mountly@0.4.0

## 2.0.1

### Patch Changes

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
- Updated dependencies [5c5f022]
  - mountly@0.3.1

## 2.0.0

### Patch Changes

- 814f6e8: Fix `exports` condition order so the packages are typed for `node16`/`nodenext` consumers.

  Every subpath listed `import` before `types`. Export conditions match in order, so `import` always won and the `types` condition was never reached — anyone on `moduleResolution: node16` or `nodenext` resolved these packages as untyped and fell back to `any`. `bundler` resolution masked it by finding the adjacent `.d.ts` on its own.

  No runtime change; `types` now comes first on all 38 subpaths.

- Updated dependencies [814f6e8]
- Updated dependencies [ad95cff]
  - mountly@0.3.0

## 1.0.1

### Patch Changes

- 978694c: Reduce bundle size by splitting `mountly` into granular subpath exports (`mountly/shadow`, `mountly/assets`, `mountly/adapter`, `mountly/analytics`, `mountly/bus`, `mountly/url`, etc.) and removing the thin `*-entry.ts` aggregators. Mark the package as side-effect-free except for `mountly/host/auto`, so bundlers can tree-shake unused subpaths.

  The framework adapters (`mountly-react`, `mountly-svelte`, `mountly-vue`, `mountly-tsrx`) now import from the specific subpaths they need instead of the root, so consumers only pay for the runtime they actually use.

- Updated dependencies [978694c]
  - mountly@0.2.2

## 1.0.0

### Patch Changes

- 888e622: Add media-query trigger support for island payloads and expand the custom element API for module registration/auto-registration in `mountly`.

  Update adapter peer dependency ranges for React, Svelte, and Vue to support a wider set of framework versions.

- Updated dependencies [888e622]
  - mountly@0.2.0

## 0.1.4

### Patch Changes

- bace1e2: Add first-party Mountly primitives for data sources, URL query state, typed cross-island events, and widget test fixtures.
- Updated dependencies [bace1e2]
  - mountly@0.1.4

## 0.1.3

### Patch Changes

- 5695dd8: Updated tests
- Updated dependencies [5695dd8]
  - mountly@0.1.3

## 0.1.2

### Patch Changes

- 2545d57: Styling DX
- Updated dependencies [2545d57]
  - mountly@0.1.2

## 0.1.1

### Patch Changes

- b2ccc1f: Added Islands
- Updated dependencies [b2ccc1f]
  - mountly@0.1.1
