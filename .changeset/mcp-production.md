---
"mountly-mcp": minor
---

Deploy a scaffold with `pnpm start`, which serves Streamable HTTP at `/mcp` with a health check, allowed hostnames and graceful shutdown.

- `registerMcpApps` takes `onToolError(error, tool)`: log a handler's error and choose the text the client sees.
- Text-only clients on MCP 2026-07-28 list the tools they can use, without UI metadata.
- Built Views carry a title and a language. Set `lang` to change it from `en`.
- Scaffolds include Playwright and axe-core for `pnpm verify:render`.
