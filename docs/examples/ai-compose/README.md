# Generative UI from multi-team embeds

A model composes one page from four teams' widgets. Billing, shipping, support
and cases each ship React components as script-tag custom elements with
`defineElementsConfig`. Each build emits `embed.js` and `custom-elements.json`,
and the JSDoc on every component and prop lands in that file. The host gets a
registry of those URLs. `mountly-compose` reads the files into
a [json-render](https://github.com/vercel-labs/json-render) catalog.

The host owns layout (`ui-stack`, `ui-grid`, `ui-note`). `cases` publishes a
panel that holds the other teams' widgets.

```
teams/*/src/*.tsx  →  custom-elements.json (descriptions, types, schemas, slots)
                    →  mountly-compose catalog
                    →  model → validated spec → custom elements on the page
```

## Run

You need network access for React from esm.sh. From the repository root:

```sh
pnpm install
pnpm --filter mountly --filter mountly-react --filter mountly-vite-plugin --filter mountly-compose build
pnpm --filter ai-compose-example build
pnpm --filter ai-compose-example serve
```

### A saved page, no model

Open <http://localhost:5199/host/page.html>. It renders `pages/account.json`, a
checked-in json-render spec that uses three teams' widgets. Pick an invoice and
its detail appears: the spec binds one widget's event to another's prop.

`pages/state.json` stands in for the values a real host reads from its session.
`pnpm --filter ai-compose-example run validate` checks every page in `pages/`
against what the teams' builds publish, and CI runs it.

### A page from a model

The example calls an OpenAI-compatible host, OpenCode Go with
`deepseek-v4.1-flash` by default. Keep the key out of the repo, in a file with
`OPENCODE_API_KEY` (or set `HOSTED_BASE_URL`, `HOSTED_API_KEY` and `MODEL`). From
this directory:

```sh
node --env-file=/path/to/.env host/serve.mjs
```

Open <http://localhost:5199/host/>, pick a strategy, and ask "Where's my
parcel?" or "Show only my overdue invoices."

| Strategy      | What the model does                                             |
| ------------- | --------------------------------------------------------------- |
| `constrained` | Writes a spec against the catalog's short prompt and schema     |
| `shortlist`   | Picks up to 5 widgets from one-line descriptions, then composes |
| `choose`      | Picks among prepared elements, with json-render's `composeSpec` |

`choose` runs with Jev as its evaluator when you set `MODELS=jev` and
`TYPESAFE_API_KEY`.

### Measure

The model chooses widgets by their JSDoc. When a team adds or rewords a widget, rerun the prompts:

```sh
node --env-file=/path/to/.env lab/run.mjs
# MODELS=… STRATEGIES=constrained,choose PROMPTS=0,1  SCALE=1 adds 40 unrelated widgets
```

`MIN_CORRECT=0.85` makes it exit non-zero below that share, and `pnpm
check:descriptions` sets it. Results go to `lab/results/`.

Results on 11 December 2026 with `deepseek-v4.1-flash`, nine prompts, one run:

| Strategy      | 11 elements | Input tokens | Plus 40 unrelated | Input tokens |
| ------------- | ----------- | ------------ | ----------------- | ------------ |
| `constrained` | 9 of 9      | 933          | 8 of 9            | 1,495        |
| `shortlist`   | 9 of 9      | 742          | 8 of 9            | 1,164        |
| `choose`      | 8 of 9      | 2,869        | not run           |              |

### Inside an MCP host

`mcp/server.mjs` serves the same catalog through the `show_page` tool from
`mountly-mcp/compose`, and the agent composes the page. Keep `pnpm serve`
running, then:

```sh
pnpm --filter ai-compose-example mcp:preview   # mountly-mcp's dev host, real sandbox
pnpm --filter ai-compose-example mcp:stdio     # for Claude Desktop and other local hosts
```

The preview's samples call the real tool. Click an invoice and its detail appears
in the view. Click **Dispute a charge** and the host logs the `ui/message` it
would post to the agent.

Two checks cover the same flow a chat user sees. Both open each tool result in a
new sandboxed frame and fail when a widget on the page does not appear:

```sh
pnpm exec playwright test compose-chat --project=chromium   # from the repo root, scripted agent
pnpm build && node --env-file=/path/to/.env mcp/check.mjs    # from here, a model as the agent
```

#### ChatGPT

ChatGPT needs HTTPS, so put a tunnel in front of the HTTP server. It needs no
model key and no `pnpm serve`:

```sh
pnpm --filter ai-compose-example mcp:http        # :8790, /mcp and the built embeds
cloudflared tunnel --url http://localhost:8790   # in a second terminal
```

1. Turn on **Settings → Security and login → Developer mode**.
2. Under **Plugins → +**, add the tunnel's URL with `/mcp` on the end and choose
   **No authentication**.
3. In a new chat, ask "Show me my invoices" and click INV-0998. Its detail opens
   in the same view. Click **Dispute a charge**, which goes to ChatGPT.

Refresh the plugin after you change the catalog, so ChatGPT reads the new tool
description. The tunnel is public: stop it when you finish.

## What to notice

- **Teams share no code.** Descriptions live next to the components as JSDoc,
  and `custom-elements.json` publishes them.
- **One catalog object.** `mountly-compose` builds the prompt, the JSON Schema,
  validation and rendering from the registry. `mountPage` checks every
  component, prop and value, and loads a team's embed the first time one of its
  tags appears.
- **A container team.** `<cases-case-panel>` declares `@slot`s, so other teams'
  widgets go inside it. The `cases` build uses `shadow: true`, which slots need.
- **Actions.** `actions.json` names the widget events the agent answers
  (`show-invoice`, `dispute-charge`), the params it sees, and the widgets the
  next page must show. Every other event stays inside its widget. On a dispute
  turn the catalog leaves out `ui-note`, so the host reports outcomes.
- **The page answers simple clicks.** `show-invoice` is `inPage`, so its detail
  appears next to the list with no model call.
- **Turns edit the page.** The host sends the spec on screen with each turn.
  Dispute a charge and the support widgets join the invoice. **Start over**
  clears the page.
- **One React.** Each team builds with `peer: true`. Its `embed.js` weighs about
  2 KB and takes `react` and `mountly-react` from the host's import map.
- **Detail widgets close the loop.** `pick-invoice` gives the page an id, and
  `billing-invoice-detail` gives it something to show for it.
- **Two passes for big catalogs.** `shortlist` picks five tags at most, then
  composes from those. A single prompt over dozens of widgets pulls in near
  misses.
- **Literal types.** `status?: "paid" | "overdue" | "all"` reaches the catalog
  as three values, which constrained decoding can enumerate.
- **Event names.** Name callbacks after what happened (`onStartReturn`). The
  build warns when a callback shares its event name with a native event such
  as `submit`.
