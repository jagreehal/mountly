# mountly-compose

Many teams' widgets as one [json-render](https://github.com/vercel-labs/json-render)
catalog. Write the page yourself or let a model write it.

json-render owns the spec, state, actions and rendering. `mountly-compose`
supplies the components. It reads the files each team's build publishes, and
loads a team's code the first time one of its widgets appears.

Each team builds its components as custom elements with `defineElementsConfig`
from `mountly-vite-plugin`. The build emits `embed.js` and
`custom-elements.json`, with descriptions and prop types from the component's
own JSDoc and TypeScript. The host lists those two URLs per team in a registry:

```json
{
  "teams": [
    {
      "id": "billing",
      "embed": "https://cdn.acme.com/billing/embed.js",
      "elements": "https://cdn.acme.com/billing/custom-elements.json"
    }
  ]
}
```

```bash
pnpm add mountly-compose react react-dom   # React 19
```

## Render a page

```ts
import { loadCatalog } from "mountly-compose";
import { mountPage } from "mountly-compose/react";

const catalog = await loadCatalog("https://cdn.acme.com/registry.json");
const spec = {
  root: "page",
  elements: {
    page: { type: "ui-stack", props: {}, children: ["invoices"] },
    invoices: {
      type: "billing-invoice-list",
      props: { "customer-id": { $state: "/customerId" } },
      children: [],
    },
  },
};
const errors = catalog.validate(spec); // unknown widgets, missing or invalid props
const page = mountPage(spec, document.querySelector("main")!, catalog, {
  state: { customerId: "cus_1" },
});
page.update(nextSpec); // elements under the same key and type stay mounted
```

`mountPage` throws on a spec that fails `validate`. In a React app, use
`createPage(catalog)`, which returns a
json-render renderer for the catalog.

Without a bundler, map `mountly-compose` to `dist/browser.js`. It holds
everything above plus json-render and zod (about 92 KB gzipped) and leaves React
to the import map, where the teams' embeds share it.

| Entry                     | Contents                                                     |
| ------------------------- | ------------------------------------------------------------ |
| `mountly-compose`         | `loadCatalog`, `createCatalog`, `componentDefinitions`       |
| `mountly-compose/react`   | `mountPage`, `createPage`, `elementRenderers`, `connectView` |
| `mountly-compose/browser` | Both, in one file                                            |

## Use it with the rest of json-render

`catalog.jsonRender` is a json-render catalog. Pass it to any json-render API that takes
one. To put teams' widgets next to other json-render components, spread both
halves into your own catalog and renderer:

```ts
const mine = defineCatalog(schema, {
  components: { Card: cardDefinition, ...componentDefinitions(catalog.elements) },
  actions: {},
});
const Page = createRenderer(mine, { Card, ...elementRenderers(catalog) });
```

## Connect widgets

Widgets fire DOM events. Bind one with `on`, and read its detail from
`/event`. This shows an invoice when the user picks it in the list, with no host
code:

```json
{
  "invoices": {
    "type": "billing-invoice-list",
    "props": { "customer-id": { "$state": "/customerId" } },
    "on": {
      "pick-invoice": {
        "action": "setState",
        "params": { "statePath": "/invoiceId", "value": { "$state": "/event/invoiceId" } }
      }
    },
    "children": []
  },
  "invoice": {
    "type": "billing-invoice-detail",
    "props": { "invoice-id": { "$state": "/invoiceId" } },
    "visible": { "$state": "/invoiceId" },
    "children": []
  }
}
```

## Let a model write it

```ts
const reply = await model({
  system: catalog.prompt(),
  user: catalog.turn({ request: "Where's my parcel?", context: "Customer cus_1. Orders: ord_77." }),
  format: catalog.jsonSchema(),
});
```

`prompt()` and `jsonSchema()` cover literal props, which keeps them short. For
state, repeat and visibility, use the longer `catalog.jsonRender.prompt()`.

| Method                       | What it gives you                                            |
| ---------------------------- | ------------------------------------------------------------ |
| `catalog.prompt()`           | Rules, components, props, types, descriptions and actions    |
| `catalog.jsonSchema()`       | JSON Schema of a spec, for constrained decoding              |
| `catalog.validate(spec)`     | What stops it rendering; `{ require }` adds missing widgets  |
| `catalog.turn({…})`          | The next user message, with the current page and any action  |
| `catalog.menu()`             | One line per widget, for a first pass that picks what to use |
| `catalog.narrow(tags)`       | Host layout plus those tags, for the second pass             |
| `catalog.forAction(a, spec)` | The catalog for answering an action                          |

Pass `page.spec()` as `current` so the model edits the page on screen. It holds
the page's live state and leaves out the `state` you supplied to `mountPage`. With
dozens of widgets, show the model `menu()` first and compose from `narrow(picked)`.

## Actions the agent answers

The host names what a widget event means, the detail keys that pass through, and
the widgets the next page must show:

```ts
const catalog = await loadCatalog(registryUrl, {
  actions: {
    "show-invoice": {
      description: "Show that invoice in full next to the list.",
      label: "Show invoice {invoiceId}",
      on: ["billing-invoice-list:pick-invoice"],
      params: ["invoiceId"],
      show: ["billing-invoice-detail"],
    },
  },
});

const page = mountPage(spec, main, catalog, {
  onAction(name, params) {
    const action = { name, params };
    const current = page.spec();
    const scope = catalog.forAction(action, current);
    // Ask with scope.prompt(), scope.jsonSchema() and catalog.turn({ current, action }),
    // then check with scope.validate(next, { require: catalog.actions[name].show }).
  },
});
```

`forAction` leaves out the host's text element (`ui-note`) unless the action
shows it, so your host reports outcomes.

An MCP host shows each action in the chat as the user's message. `label` sets the
wording, such as "Show invoice INV-0998 (page c4e786)". The page id tells the agent
which page the user clicked in.

### Actions the page answers

Add `inPage: true` for a click that needs no decision, such as opening an invoice:

```ts
"show-invoice": {
  description: "Show that invoice in full next to the list.",
  on: ["billing-invoice-list:pick-invoice"],
  params: ["invoiceId"],
  show: ["billing-invoice-detail"],
  inPage: true,
},
```

`mountPage` adds the `show` widget after the one clicked and fills its attributes
from `params`: `invoiceId` fills `invoice-id`. The next click updates it.
`page.spec()` includes it and `page.opened()` lists the actions. `onAction` runs
instead when the model placed that widget itself, or when the page has no place
for it.

## Prop schemas and slots

The embed build turns each prop's TypeScript type into a JSON Schema, and JSDoc
tags add limits: `/** How many. @minimum 1 @maximum 20 */ limit?: number`. A prop
without `?` is required. Booleans are exempt, because an absent one means
`false`. So are types the build cannot see into, such as `ReactNode`.

A component with `@slot` tags in its JSDoc holds other teams' widgets. The
default slot is `children`, and named ones go in `slots`:
`"slots": { "actions": ["contact"] }`. Build that team with `shadow: true`.

## Layout

The host owns `ui-stack`, `ui-grid` and `ui-note` and styles them with the page's
CSS. Pass your own with `loadCatalog(url, { layout })`.

When several teams' widgets share a page, build them with `peer: true` and map
one React in an import map.

## In an MCP host

[`mountly-mcp/compose`](../mcp-apps/README.md#compose-from-teams-elements) serves
the catalog through a `show_page` tool, and its view renders with `connectView`.

[`docs/examples/ai-compose`](../../docs/examples/ai-compose) has a working host,
four teams and a lab that measures composition strategies.
