# mountly-compose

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
