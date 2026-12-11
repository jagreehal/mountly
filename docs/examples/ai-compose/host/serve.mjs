import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { loadCatalog } from "mountly-compose";
import { scope, STRATEGIES } from "../lab/strategies.mjs";

/**
 * The agent side: POST /api/compose { prompt?, current?, action?, strategy?, model? }
 * → a spec the page can render. With `current`, the model edits that page
 * rather than starting over. Everything else is static files.
 */
const root = new URL("../", import.meta.url);
const catalog = await loadCatalog(new URL("registry.json", root), {
  actions: JSON.parse(await readFile(new URL("actions.json", root), "utf8")),
});
const CONTEXT = {
  customerId: "cus_ada",
  orders: [
    { id: "ord_77", status: "shipped" },
    { id: "ord_81", status: "delivered" },
  ],
};
const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".json": "application/json",
  ".css": "text/css",
  ".map": "application/json",
};

createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  if (req.method === "POST" && url.pathname === "/api/compose") {
    let body = "";
    for await (const chunk of req) body += chunk;
    res.setHeader("content-type", "application/json");
    const started = Date.now();
    try {
      const {
        prompt,
        current,
        action,
        strategy = "shortlist",
        model = process.env.MODEL ?? "deepseek-v4.1-flash",
      } = JSON.parse(body);
      const { spec } = await STRATEGIES[strategy]({
        model,
        prompt,
        current,
        action,
        context: CONTEXT,
        catalog,
      });
      // Check in the scope the strategy answered in: an action's catalog and required widgets.
      const scoped = scope({ catalog, current, action });
      const errors = scoped.catalog.validate(spec, { require: scoped.require });
      res.end(
        JSON.stringify({
          ...(errors.length ? { errors } : { spec }),
          ms: Date.now() - started,
          strategy,
          model,
        }),
      );
    } catch (error) {
      res.statusCode = 500;
      res.end(JSON.stringify({ error: String(error.message ?? error) }));
    }
    return;
  }
  try {
    const path = url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname;
    const file = await readFile(new URL(`.${path}`, root));
    res.setHeader("content-type", TYPES[extname(path)] ?? "application/octet-stream");
    // An MCP App view runs in a sandboxed iframe whose origin is `null`: its
    // module scripts load only with CORS, as they would from any CDN.
    res.setHeader("access-control-allow-origin", "*");
    res.end(file);
  } catch {
    res.statusCode = 404;
    res.end("not found");
  }
}).listen(process.env.PORT ?? 5199, () =>
  console.log(`http://localhost:${process.env.PORT ?? 5199}/host/`),
);
