# How to Test mountly-mcp

A practical, layered guide for verifying the MCP Apps adapter family: `mountly-mcp` (with its `./react` and `./server` subpaths) and the `mountly-mcp-vue` / `mountly-mcp-svelte` adapters. Walks through what's automated, what isn't, and what each tier proves.

**Read this with `docs/protocol-layering.md` for the protocol-level positioning. This doc is the practical runbook.**

---

## TL;DR — three commands

```bash
# Tier 1 — workspace sanity (seconds, no browser)
pnpm -r typecheck && pnpm -r build && pnpm lint && pnpm test:unit

# DX surfaces — CLI scaffolds, packed-install consumer, runnable examples
pnpm test:dx

# Tier 2 — MCP automated verification (unit + Playwright e2e)
# needs `pnpm exec playwright install` first
pnpm test:mcp:verify

# Tier 2.5 — runnable MCP Apps demo verification (no external host needed)
pnpm test:mcp:demo

# Tier 3 — real-host smoke tests (manual; no AI key needed for the free hosts)
# See "Real-host smoke tests" below.
```

If you only have ten minutes, run the first command. If you're shipping anything to users, do at least one real-host smoke test against Claude Desktop.

`pnpm test:dx` is the quickest way to validate the developer-facing paths:

- `pnpm test:cli` — scaffold commands across React/Vue/Svelte
- `pnpm test:consumer` — packed package install into a clean Vite app
- `pnpm test:examples` — runnable hosts and remote-loading examples

---

## What "it works" actually means

| #   | Claim                                                                              | How verified                         | Cost                                      |
| --- | ---------------------------------------------------------------------------------- | ------------------------------------ | ----------------------------------------- |
| 1   | Code compiles and the workspace builds.                                            | `pnpm -r typecheck && pnpm -r build` | seconds, free                             |
| 2   | Protocol primitives behave per spec against synthetic event streams.               | `pnpm test:unit`                     | seconds, free                             |
| 3   | Built View round-trips through `runBridge` from a real React/Vue/Svelte component. | E2E tests in `pnpm test:unit`        | already in 2                              |
| 4   | Bridge works inside a real Chromium iframe.                                        | `pnpm test:mcp:e2e`                  | ~10 sec after one-time Playwright install |
| 5   | A real MCP host (Claude Desktop, VS Code, Goose, ChatGPT) renders the View.        | Manual smoke tests below             | manual                                    |

Claims 1-4 are automated. Claim 5 is what makes "ships to users" real, and requires manual testing.

---

## Tier 1 — Workspace sanity

The cheapest gate. Run on every change.

```bash
pnpm install                   # if you haven't yet
pnpm -r typecheck              # all packages
pnpm -r build                  # all packages emit dist/
pnpm lint                      # ESLint boundary rules
```

**What this proves:**

- Every package typechecks with strict TS (`verbatimModuleSyntax`, `noUncheckedIndexedAccess`, ES2020 ESM)
- `tsup` emits valid ESM + `.d.ts`
- ESLint passes

**What it does NOT prove:**

- Anything about runtime correctness

---

## Tier 2 — Vitest unit + story tests

The bulk of the automated coverage. Fast to run locally (typically a couple of seconds) and broad across bridge/build/server + framework adapters.

```bash
pnpm test:unit                 # vitest run — runs every tests/*.story.test.ts
```

Single suite:

```bash
pnpm vitest run tests/mcp-bridge.story.test.ts
```

MCP family only:

```bash
pnpm test:mcp:unit             # glob: tests/mcp-*.story.test.ts
```

### What each suite proves

| File                                                        | Subject                 | Key invariants                                                                                                                                                                             |
| ----------------------------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `mcp-channel.story.test.ts`                                 | JSON-RPC channel        | Request/response correlation, notification dispatch, origin guard (rejects non-parent source), timeout, close rejects pending                                                              |
| `mcp-host.story.test.ts`                                    | `createMcpHost` factory | `callTool` round-trip, subscription delivery + unsubscribe, `openLink` fire-and-forget, `requestDisplayMode` + `onDisplayModeChange`                                                       |
| `mcp-bridge.story.test.ts`                                  | `runBridge` lifecycle   | Initialize handshake, mount on first tool-result, update on subsequent, async queue serialization, teardown, error boundaries (initialize-timeout, mount-throw, missing structuredContent) |
| `mcp-build.story.test.ts`                                   | Build step              | `emitMeta` defaults, `emitHtml` self-contained + CDN modes, CSP origin merging, HTML attribute + `</script>` / `</style>` escaping, resource declaration shape                             |
| `mcp-server.story.test.ts`                                  | `createMcpAppServer`    | Resource + tool registration via real `@modelcontextprotocol/server` `McpServer` + in-memory transport pair, invalid declarations fail at boot                                             |
| `mcp-react.story.test.ts` + `mcp-react-e2e.story.test.ts`   | React adapter           | `useMcpApp` context, `useMcpToolResult` subscribe + unsubscribe, `createMcpView` mounts React with `mcp` bridged into context, E2E React View through `runBridge`                          |
| `mcp-vue.story.test.ts` + `mcp-vue-e2e.story.test.ts`       | Vue 3 adapter           | Same surface via composables + `provide`/`inject`                                                                                                                                          |
| `mcp-svelte.story.test.ts` + `mcp-svelte-e2e.story.test.ts` | Svelte 5 adapter        | Same surface via `mount({ context })` interop and Svelte stores                                                                                                                            |

**What this layer proves:**

- Every protocol primitive matches its specified contract
- State machines (bridge lifecycle, runtime state) behave correctly against synthetic event streams
- All failure modes from spec §5 are exercised

**What it does NOT prove:**

- JSDOM is not a real browser. Module scripts, certain DOM APIs, and full iframe sandbox semantics differ
- The fakes for channels and transports are constructed by us; if our fake is wrong, the test passing means nothing
- Real MCP hosts may have undocumented behaviors not in the spec

---

## Tier 3 — Playwright browser

The bridge runs inside Chromium. Closes the "JSDOM vs real browser" gap.

### First-time setup

```bash
pnpm exec playwright install   # downloads Chromium + Firefox + WebKit binaries (~500 MB)
```

Once per machine.

### Run

```bash
pnpm test:mcp:e2e              # runs tests/bridge-pure-ui-libraries.spec.ts
```

Or unified:

```bash
pnpm test:mcp:verify           # test:mcp:unit + test:mcp:e2e
```

For debugging:

```bash
pnpm test:ui                   # Playwright UI mode with timeline scrubbing
pnpm test:headed               # headed Chromium so you can watch
```

### Test file

- `tests/bridge-pure-ui-libraries.spec.ts` — pure framework UI libraries (React, Vue, Svelte) rendered both directly and through the mountly bridge in Chromium. Confirms the bridge pattern doesn't break framework-native rendering.

### What this tier specifically adds over Tier 2

| Concern                            | Tier 2 (JSDOM)                   | Tier 3 (Playwright)                                    |
| ---------------------------------- | -------------------------------- | ------------------------------------------------------ |
| `<script type="module">` execution | Partial (shimmed)                | Real ESM module execution                              |
| Full iframe sandbox                | Simulated via two-window pattern | Real cross-origin iframe with CSP enforced by Chromium |
| `postMessage` semantics            | JSDOM's simplified impl          | Real Chromium implementation                           |
| `beforeunload` teardown            | Synchronous in JSDOM             | Real browser event loop                                |
| Image / font / media in View       | Limited                          | Full                                                   |

If a bug only repros in Tier 3 but not Tier 2, that's a "browser behaves differently from JSDOM" finding worth filing.

---

## Real-host smoke tests

This is the layer that makes "actually works in production" real. No automated test in this repo covers it; you have to do it manually.

The good news: **steps 1-3 below need no API keys**. They use locally-runnable hosts.

### Step 1: Claude Desktop (no key — uses your Claude account)

The single highest-value smoke test. If it works here, the MCP Apps path is real.

**Setup:**

1. Install Claude Desktop from claude.ai. Sign in with your existing account.
2. Build the workspace:

   ```bash
   cd /path/to/mountly
   pnpm -r build
   ```

3. Create a test MCP server script. Save as `~/mcp-test/server.mjs`:

   ```js
   import { readMcpAppManifest } from "mountly-mcp/artifact";
   import { serveStdio } from "mountly-mcp/server";
   import { z } from "zod";

   const { artifacts } = await readMcpAppManifest("dist/mountly-mcp.manifest.json");

   await serveStdio({
     name: "mountly-test",
     version: "0.0.1",
     views: artifacts.map((artifact) => ({ artifact })),
     tools: [
       {
         name: "say_hello",
         resourceUri: "ui://mountly-test/hello",
         config: {
           description: "Render a hello View",
           inputSchema: { name: z.string() },
         },
         handler: async ({ name }) => ({
           structuredContent: { greeting: `Hello, ${name}!` },
         }),
       },
     ],
   });
   ```

   Build a `hello.html` View alongside it using one of the framework adapters and `buildMcpResource` (see "Setting up an example View" below).

4. Open Claude Desktop's config:

   ```bash
   # macOS
   open ~/Library/Application\ Support/Claude/claude_desktop_config.json
   ```

5. Register the server:

   ```json
   {
     "mcpServers": {
       "mountly-test": {
         "command": "node",
         "args": ["/Users/<you>/mcp-test/server.mjs"]
       }
     }
   }
   ```

6. Restart Claude Desktop. Open a new conversation. Ask: "Use the say_hello tool with name='world'".

**What to verify:**

- Claude calls the tool (tool invocation appears in the conversation UI)
- The View renders inline in the chat (the load-bearing visual proof)
- The View receives `{ greeting: "Hello, world!" }` as props
- Clicking buttons fires `mcp.callTool` / `mcp.openLink` back to the server (check server logs)

If the View never appears:

- `_meta.ui.resourceUri` not attached to the tool registration → check `mountly-mcp/server` logs
- Claude Desktop's MCP Apps support is version-gated → make sure you're on the latest build
- CSP rejecting inlined content → check Chromium devtools (right-click View → Inspect)

### Step 2: VS Code MCP support (no key)

Same server, register in VS Code's MCP config. Useful for cross-host portability: if it renders in both Claude Desktop and VS Code, you're hitting the standard, not host-specific behavior.

### Step 3: Goose (no key — open source MCP host)

```bash
brew install goose-cli         # or per their install docs
goose configure                # add the mountly-test server
goose session
```

Same drill: invoke the tool, check the View renders.

### Step 4: ChatGPT (Developer mode)

ChatGPT loads the same MCP Apps Views. For sidebar entrypoints and other ChatGPT
extensions, add `@openai/mcp-extensions` and the Mountly helpers
(`mountly-mcp/openai/server`, `mountly-mcp/react/openai`).

1. Expose Streamable HTTP at `https://…/mcp` (tunnel or deploy)
2. Confirm tools in MCP Inspector
3. ChatGPT → Settings → Security and login → Developer mode
4. Plugins → + → paste the `/mcp` URL → Create
5. New chat, enable the connector, call a tool; on Desktop, open a `global` entrypoint from the sidebar

Refresh the connector after you change tool or resource `_meta`.

---

## Setting up an example View

You need a real built View to register with hosts. Build pattern:

```bash
mkdir -p ~/mcp-test/view-src
cd ~/mcp-test/view-src

# React shown; Vue and Svelte work the same way with their respective adapters
pnpm init -y
pnpm add react react-dom mountly mountly-react mountly-mcp
```

`~/mcp-test/view-src/index.tsx`:

```tsx
import { createMcpView, useMcpApp } from "mountly-mcp/react";

function Hello({ greeting }: { greeting: string }) {
  const mcp = useMcpApp();
  return (
    <div>
      <h1>{greeting}</h1>
      <button onClick={() => mcp.openLink("https://example.com")}>Open link</button>
      <button onClick={() => mcp.callTool("say_hello", { name: "again" })}>Re-greet</button>
    </div>
  );
}

createMcpView(Hello);
```

Build to a bundled JS file (`tsup`, `esbuild`, or `vite build --lib`), then:

```bash
node -e "
import('mountly-mcp/build').then(async ({ buildMcpResource }) => {
  await buildMcpResource({
    entry: './dist/view.js',
    uri: 'ui://mountly-test/hello',
    name: 'hello',
    output: '../hello.html',
  });
});
"
```

This emits `~/mcp-test/hello.html`. Register the returned `artifact` with `mountly-mcp/server`, or record it with `writeMcpAppManifest` from `mountly-mcp/artifact`.

---

## Troubleshooting

### "Tests pass but the View doesn't render in Claude Desktop"

Most likely the bridge runtime isn't being inlined as IIFE. Verify:

```bash
head -1 packages/mcp-apps/dist/bridge/iframe-entry.js
```

Should NOT start with `import` statements. If it does, the tsup config regressed; see `packages/mcp-apps/tsup.config.ts`. The second config block must use `format: ["iife"]` with `bundle: true, noExternal: [/.*/]`.

### "CSP error in Chromium devtools"

The host enforces CSP based on `_meta.ui.csp` from the View's declaration. If your View fetches from `https://api.example.com`, you must declare it:

```ts
await buildMcpResource({
  ...,
  csp: { connectDomains: ["https://api.example.com"] },
});
```

### "Tool call from a View never reaches the server"

Check the iframe in Chromium devtools:

1. Inspect the iframe → Console
2. Type `window.parent`, which should be different from `window` (different origin)
3. Listen for postMessage: `window.addEventListener("message", e => console.log("incoming", e.data))`

If `window.parent === window`, the host isn't sandboxing properly. That's likely a host bug, not a mountly bug.

### "Vitest fails after upgrading React versions"

Root `package.json` has a `pnpm.overrides` block forcing single React copies. If you upgrade React, also bump the override. Mismatched copies produce "Invalid hook call" errors.

The `vite` override points every `vite` import in the workspace at `@voidzero-dev/vite-plus-core`, the Vite build `vite-plus` ships, so tests and builds run one Vite. It does not change what packages publish: `mountly-vite-plugin` still declares `vite` `^8.2.1` as a peer, and consumers install their own Vite.

### "Svelte tests throw `lifecycle_function_unavailable`"

Root `vitest.config.ts` has `resolve.conditions: ["browser"]` and `server.deps.inline: ["svelte"]`. Without those, Svelte 5's `mount()` throws.

---

## CI considerations

```yaml
# Phase 1 — fast (every commit)
- pnpm install --frozen-lockfile
- pnpm -r typecheck
- pnpm lint
- pnpm test:unit

# Phase 2 — browser (every PR)
- pnpm exec playwright install --with-deps chromium
- pnpm test:mcp:e2e

# Phase 3 — build (every PR)
- pnpm -r build
```

Total: ~90 seconds. Real-host smoke tests aren't appropriate for CI; they require host installations and real conversations.

The project uses `executable-stories-vitest`. Test runs emit Markdown + HTML reports under `docs/evidence/` if you want test runs as PR artifacts.

---

## What's intentionally NOT tested

For honesty:

1. **Real LLM tool execution** — handlers return canned data. Behavior under malformed real-LLM tool arguments is undefined.
2. **Network failure** — `mountly-mcp/server` doesn't test stdio breakage mid-stream or HTTP transport frame drops.
3. **High concurrency** — the async mount queue is tested for two-event-deep ordering, not for race conditions under load.
4. **Long-running sessions** — short event sequences only.
5. **Multi-View bundle** — `buildMcpResource` doesn't yet support it.
6. **Accessibility** — no a11y assertions on rendered View output.
7. **Internationalization** — no Unicode / RTL / locale tests.

If any of these matter for your use case, they need their own test layer.

---

## Summary

| You want to verify...                        | Run this                                                      |
| -------------------------------------------- | ------------------------------------------------------------- |
| The repo builds                              | `pnpm -r typecheck && pnpm -r build`                          |
| Every protocol primitive works against fakes | `pnpm test:unit`                                              |
| The bridge works inside a real browser       | `pnpm test:mcp:verify` (after `pnpm exec playwright install`) |
| Claude renders the View                      | Real-host smoke test step 1 (manual, no key)                  |
| ChatGPT renders the View                     | Real-host smoke test step 4 (manual, Developer mode)          |

The free, no-key path takes you through Claude Desktop + VS Code + Goose. That's the most useful single thing to do before declaring victory.
