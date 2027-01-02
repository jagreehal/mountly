# mountly-mcp

Build MCP Apps Views from React components, in a new app or from components
you ship today.

[MCP Apps](https://github.com/modelcontextprotocol/ext-apps) (SEP-1865) is the
protocol. Official packages speak the wire. `mountly-mcp` is the View kit:
component → `ui://` resource → local host → `registerMcpApps` on your server.

```bash
npx mountly-mcp create my-app --framework react
cd my-app && pnpm install && pnpm dev
```

```ts
import { createMcpView } from "mountly-mcp/react";
import Dashboard from "./Dashboard";

createMcpView(Dashboard);
```

`--framework`: `react` | `vanilla`. Vanilla calls `publishMcpView` with `mount` /
`update` / `unmount` and ships no framework runtime.

## vs ext-apps

| Need                                                    | Package                          |
| ------------------------------------------------------- | -------------------------------- |
| Host / bridge protocol                                  | `@modelcontextprotocol/ext-apps` |
| Component → View → `dev` → `verify` → `registerMcpApps` | `mountly-mcp`                    |

Details: [Mountly vs ext-apps](https://mountly.dev/mcp-apps/vs-ext-apps/).

## Agent Skills

| Skill                                                                              | Ask for                             |
| ---------------------------------------------------------------------------------- | ----------------------------------- |
| [`create-mcp-app`](../../plugins/mountly-mcp/skills/create-mcp-app/SKILL.md)       | "Create an MCP App"                 |
| [`add-app-to-server`](../../plugins/mountly-mcp/skills/add-app-to-server/SKILL.md) | "Add UI to my MCP server"           |
| [`convert-web-app`](../../plugins/mountly-mcp/skills/convert-web-app/SKILL.md)     | "Turn my component into an MCP App" |
| [`migrate-ext-apps`](../../plugins/mountly-mcp/skills/migrate-ext-apps/SKILL.md)   | "Migrate from ext-apps"             |

```
/plugin marketplace add jagreehal/mountly
/plugin install mountly-mcp@mountly
```

Or `npx skills add jagreehal/mountly`. Docs: [Agent Skills](https://mountly.dev/mcp-apps/agent-skills/).

## Install

```bash
# React (default). mountly + mountly-react are included.
npm install mountly-mcp react react-dom
```

Server code also needs the MCP SDK v2: `npm install @modelcontextprotocol/server`. Add
`npm install -D @modelcontextprotocol/client` for `mountly-mcp dev --server` and
`connectInProcess()`.

Peers: Node 20+ (22 preferred), React 19. Scaffolds pin Vite 8.
`npx mountly-mcp doctor` checks a project.

## Build

```ts
// vite.config.ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { mountlyMcpViews } from "mountly-mcp/vite";

export default defineConfig({
  plugins: [
    react(),
    mountlyMcpViews({
      apps: [
        {
          entry: "src/view.tsx",
          uri: "ui://weather-server/dashboard",
          name: "weather_dashboard",
          displayModes: ["inline", "fullscreen"],
          csp: { connectDomains: ["https://api.weather.com"] },
        },
      ],
    }),
  ],
});
```

```bash
npx mountly-mcp build
```

Writes HTML and `dist/mountly-mcp.manifest.json`. `displayModes` goes on the
resource as `_meta.ui.availableDisplayModes`, which hosts read before they
render the View.

## Develop

```bash
npx mountly-mcp dev --server ./server.mjs
npx mountly-mcp dev --app weather_dashboard --server ./server.mjs
```

Real AppBridge host plus sandbox CSP. Tool arguments come from
`mcp.fixtures.json`. With `--server` and no fixtures, dev calls the tool with
no arguments.

## Production server

```ts
import { McpServer } from "@modelcontextprotocol/server";
import { readMcpAppManifest } from "mountly-mcp/artifact";
import { registerMcpApps } from "mountly-mcp/server";

const server = new McpServer(
  { name: "weather-server", version: "1.0.0" },
  { capabilities: { tools: {}, resources: {} } },
);
const { artifacts } = await readMcpAppManifest("dist/mountly-mcp.manifest.json");

await registerMcpApps(server, {
  views: artifacts.map((artifact) => ({ artifact })),
  tools: [
    {
      name: "get_weather",
      resourceUri: "ui://weather-server/dashboard",
      config: {
        inputSchema: { type: "object", properties: { location: { type: "string" } } },
      },
      handler: async ({ location }) => ({
        structuredContent: { location, temperature: 72 },
      }),
    },
  ],
});
// connect with YOUR transport after this
```

Call `registerMcpApps` before `connect`. You keep auth, transport, and deploy.
Pass `onToolError(error, tool)` to log a handler's error and choose the text the client sees.

Scaffolds include `serve-http.mjs` for hosted servers:
[Deploy over HTTP](https://mountly.dev/mcp-apps/production-integration/#deploy-over-http).

## ChatGPT / OpenAI extensions

Install the optional peer [`@openai/mcp-extensions`](https://www.npmjs.com/package/@openai/mcp-extensions)
for ChatGPT entrypoints, mentions, forms, and settings. Mountly helpers import that SDK.

```bash
pnpm add @openai/mcp-extensions
```

**Resource metadata** — pass `openaiUi` on the Vite View (or `buildMcpResource`).
`registerMcpApps` writes it to `_meta["openai/ui"]` on the `ui://` resource:

```ts
mountlyMcpViews({
  apps: [
    {
      entry: "src/view.tsx",
      uri: "ui://parts/library",
      name: "parts_library",
      openaiUi: {
        preferredDisplayMode: "fullscreen",
        availableDisplayModes: ["inline", "fullscreen"],
      },
    },
  ],
});
```

**Tool entrypoints** — merge typed `openai/ui` into the tool `_meta`:

```ts
import { enableOpenAiExtensions, openaiUiToolMeta } from "mountly-mcp/openai/server";

const openai = enableOpenAiExtensions(server); // mentions, settings, elicitInputLegacy

await registerMcpApps(server, {
  views: artifacts.map((artifact) => ({ artifact })),
  tools: [
    {
      name: "parts.library",
      resourceUri: "ui://parts/library",
      config: {
        title: "Parts Library",
        inputSchema: {},
        _meta: {
          ...openaiUiToolMeta({
            entrypoints: [{ type: "global" }],
          }),
        },
      },
      handler: async () => ({ structuredContent: {} }),
    },
  ],
});
```

**View-side** — import from the OpenAI React entry:

```ts
import { useOpenAIExtensions } from "mountly-mcp/react/openai";

function Library() {
  const openai = useOpenAIExtensions();
  // openai.message, openai.deepLink, openai.files, …
}
```

**Entrypoint types** place one View on several ChatGPT surfaces. Other hosts
ignore `openai/ui` and render the View inline:

| `type`     | ChatGPT surface                            | Extra fields                     |
| ---------- | ------------------------------------------ | -------------------------------- |
| `global`   | Persistent sidebar panel                   | `quickAction` (sidebar shortcut) |
| `thread`   | Conversation panel beside the chat         | none                             |
| `file`     | File viewer/editor for matching extensions | `extensions`                     |
| `settings` | Plugin settings page                       | `searchTerms`                    |

A file viewer receives the opened file as tool input. Parse it with the SDK schema:

```ts
import { OpenAIFileEntrypointInputSchema } from "@openai/mcp-extensions/server";

{
  name: "parts.open_cad",
  resourceUri: "ui://parts/cad-viewer",
  config: {
    inputSchema: OpenAIFileEntrypointInputSchema.shape,
    _meta: openaiUiToolMeta({
      entrypoints: [{ type: "file", extensions: [".step", ".stl"] }],
    }),
  },
  handler: async ({ file }) => ({ structuredContent: { name: file.name, uri: file.resourceUri } }),
}
```

Smoke in ChatGPT: serve Streamable HTTP at `/mcp`, enable Developer mode, add the
connector, then open a `global` entrypoint from the Desktop sidebar. See the
[host matrix](https://mountly.dev/mcp-apps/host-matrix/).

## MCP Events (experimental)

`mountly-mcp/events` lets your server tell a client when something changes, such
as a finished deploy or a new comment. It is a thin layer over the official SDK's
`EventsExtension` (`@modelcontextprotocol/server` 2.6+), which implements the
whole MCP Events extension (SEP-3415): poll (`events/poll`), push
(`events/stream`) and webhook delivery, cursors and replay, `gap` and
`terminated` envelopes, `deliveryStatus`, Standard Webhooks signing with
`X-MCP-Subscription-Id`, endpoint verification, retries, and SSRF-hardened
webhook POSTs. Claude Code uses poll and push; ChatGPT uses webhook.

You need an **MCP 2.0** server (`@modelcontextprotocol/server` v2.6+, protocol
`2026-07-28`):

```ts
import { McpServer, createMcpHandler } from "@modelcontextprotocol/server";
import { EventsError, defineEvents } from "mountly-mcp/events";
import { z } from "zod";

const events = defineEvents({
  events: {
    "deploy.finished": {
      description: "A deploy for the app finished.",
      input: z.object({ app: z.string() }),
      payload: z.object({ app: z.string(), id: z.string(), status: z.enum(["ok", "failed"]) }),
      // Runs on subscribe: throw to refuse.
      onSubscribe(ctx, args) {
        if (!canSeeApp(ctx.principal, args.app)) throw new EventsError("forbidden", "No access");
      },
      // Runs before every delivery, in every mode.
      match: (ctx, event, args) =>
        event.data.app === args.app && canSeeApp(ctx.principal, args.app),
    },
  },
  // Required for webhook delivery (the spec allows it only for an authenticated caller).
  getPrincipal: (ctx) => userIdFrom(ctx.http?.authInfo), // e.g. the OAuth `sub`, or null
});

const handler = createMcpHandler(
  () => new McpServer({ name: "deploys", version: "1.0.0" }, { extensions: [events.extension] }),
);

// Later, when it happens:
await events.emit("deploy.finished", { app: "web", id: "d_42", status: "ok" });
```

`defineEvents` registers each entry as an emit-only event type and returns
`{ extension, handles, emit }`. Every other field of an entry, and every other
option, goes to the SDK unchanged (`EmitOnlyEventDefinition` and
`EventsOptions`). With `getPrincipal` set it turns webhook delivery on with
`nodeWebhookSender()` and a one-day TTL cap; without it the server offers poll and
push only. Pass `webhookStore` to keep webhook subscriptions across restarts, and
`trustedOrigins: ["http://localhost:9000"]` to deliver to a local receiver in
development (any other callback must be `https` and resolve to a public address).
To revoke access mid-subscription, call
`events.handles[name].terminate(new EventsError("forbidden", "Revoked"), { subscriptionId })`.
Hosts that end the process once a request is answered should `await
events.extension.settled()` after `emit()`. The module also re-exports everything
from `@modelcontextprotocol/server/ext/events`.

On a ChatGPT connector, give the events server at least one tool: ChatGPT creates a
connector once `tools/list` succeeds. ChatGPT subscribes from Work chats and
processes events asynchronously. See the
[`mcp-chatgpt-plugin` example](https://github.com/jagreehal/mountly/tree/main/docs/examples/mcp-chatgpt-plugin) for a
full walkthrough.

## Verify

```bash
npx mountly-mcp doctor
npx mountly-mcp verify
npx mountly-mcp verify --strict --render
```

## Second View

```bash
npx mountly-mcp add settings --framework react
```

## Glossary

[GLOSSARY.md](./GLOSSARY.md). Protocol: [`@modelcontextprotocol/ext-apps`](https://www.npmjs.com/package/@modelcontextprotocol/ext-apps).

## Compose from teams' elements

`mountly-mcp/compose` lets the agent build a page from many teams' custom
elements, using a [`mountly-compose`](../mountly-compose/README.md) catalog read
from their `custom-elements.json`:

```ts
import { loadCatalog } from "mountly-compose";
import { registerComposeApp } from "mountly-mcp/compose";

registerComposeApp(server, {
  catalog: await loadCatalog("https://cdn.acme.com/registry.json", { actions }),
  imports: {
    "mountly-compose": "https://cdn.acme.com/mountly-compose/browser.js",
    "@modelcontextprotocol/ext-apps": "https://cdn.acme.com/ext-apps/app-with-deps.js",
    react: "…",
    "react/jsx-runtime": "…",
    "react-dom/client": "…",
    "mountly-react": "…",
    "mountly/embed": "…",
  },
});
```

The catalog becomes `show_page`'s description, and the agent composes the page.
The page is a [json-render](https://github.com/vercel-labs/json-render) spec. The
handler validates it and returns any problems as a tool error for the agent to
fix. The `ui://` view renders with `mountly-compose` and loads each team's embed
on first use. Its CSP allows the origins in `imports` and the
teams' embed origins. The view runs at a `null` origin, so the servers behind
those URLs send `Access-Control-Allow-Origin`. When the user acts in a widget,
the view posts one line to the chat as the user, such as "Dispute a charge on
INV-0998 (page 8253fd)". Set the wording with the action's `label`. An action with `inPage: true` updates
the view with no message. `show_page`
declares itself read-only, and a host may still ask the user to confirm. The
[`ai-compose`](../../docs/examples/ai-compose) example runs this in `mcp/`, with
steps for ChatGPT.

## json-render

| You want                                       | Use                                                |
| ---------------------------------------------- | -------------------------------------------------- |
| The agent to build pages from teams' embeds    | `mountly-mcp/compose`                              |
| A json-render tool from your own React catalog | [`@json-render/mcp`](https://json-render.dev)      |
| A json-render catalog as a Mountly View        | `createGenerativeView` (`mountly-mcp/json-render`) |

`show_page` describes the catalog in a short prompt, about 900 input tokens for
the example's eleven components. Docs:
[Composing pages](https://mountly.dev/concepts/composing-pages/) and
[Generative UI](https://mountly.dev/concepts/generative-ui/).

## Exports

| Entry                       | Contents                                                        |
| --------------------------- | --------------------------------------------------------------- |
| `mountly-mcp`               | `runBridge`, `publishMcpView`, types                            |
| `mountly-mcp/react`         | `createMcpView` + hooks                                         |
| `mountly-mcp/react/openai`  | `useOpenAIExtensions` (ChatGPT peer)                            |
| `mountly-mcp/vite`          | `mountlyMcpViews()`                                             |
| `mountly-mcp/artifact`      | Manifest APIs                                                   |
| `mountly-mcp/server`        | `registerMcpApps`                                               |
| `mountly-mcp/openai/server` | ChatGPT helpers (`enableOpenAiExtensions`, `openaiUiToolMeta`)  |
| `mountly-mcp/events`        | Experimental MCP Events (`defineEvents`, SDK `EventsExtension`) |
| `mountly-mcp/dev`           | Local host helpers                                              |
| `mountly-mcp/testing`       | `verifyMcpApps`                                                 |
| `mountly-mcp/json-render`   | Generative path                                                 |
| `mountly-mcp/compose`       | `registerComposeApp`, `composeViewHtml`                         |

## See also

- [`mcp-release-readiness`](../../docs/examples/mcp-release-readiness) — production-shaped Vite View
- [`mcp-app-demo`](../../docs/examples/mcp-app-demo) — protocol harness
- [Host matrix](https://mountly.dev/mcp-apps/host-matrix/)
