---
"mountly-compose": minor
"mountly-vite-plugin": minor
"mountly-react": major
"mountly-mcp": major
---

Compose pages from many teams' widgets as [json-render](https://github.com/vercel-labs/json-render) specs.

- `mountly-compose`: `catalog.jsonRender` is a json-render catalog of the teams' widgets. Specs can use `$state`, `on`, `visible` and `repeat`. Render one with `mountPage` or `createPage` from `mountly-compose/react`, read the live page with `page.spec()`, or load `mountly-compose/browser` through an import map. Actions marked `inPage` update the page with no model call.
- `mountly-vite-plugin`: `custom-elements.json` marks required props, and `validate` checks them.
- `mountly-mcp`: Views use React or vanilla JS, `show_page` takes `{ spec }`, and `useOpenAIExtensions` covers files and resources.
- `mountly-react` and `mountly-mcp` use React 19, and json-render moves to 0.24.
