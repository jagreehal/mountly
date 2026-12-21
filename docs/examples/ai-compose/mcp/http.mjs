import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { pathToFileURL } from "node:url";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { toNodeHandler } from "@modelcontextprotocol/node";
import { createComposeServer } from "./server.mjs";

const root = new URL("../", import.meta.url);
// A tunnel makes this port public, so it serves only the built files the view loads.
const BUILT =
  /^\/(teams\/[a-z]+|node_modules\/(mountly|mountly-react|mountly-compose|@modelcontextprotocol\/ext-apps))\/dist\/[\w./-]+\.(js|css)$/;

/** Stateless Streamable HTTP at /mcp, with the teams' embeds on the same origin. */
export function serveHttp(port = 8790) {
  // A new server for each request, its embed URLs on the origin the request came to.
  const mcp = toNodeHandler(
    createMcpHandler(({ requestInfo }) => {
      const proto = requestInfo.headers.get("x-forwarded-proto") ?? "http";
      return createComposeServer(`${proto}://${requestInfo.headers.get("host")}`);
    }),
  );
  const http = createServer(async (req, res) => {
    const { pathname } = new URL(req.url, "http://x");
    try {
      if (pathname === "/mcp") return await mcp(req, res);
      if (!BUILT.test(pathname)) return res.writeHead(404).end();
      const file = await readFile(new URL(`.${pathname}`, root));
      res.writeHead(200, {
        "content-type": extname(pathname) === ".css" ? "text/css" : "text/javascript",
        "access-control-allow-origin": "*",
      });
      res.end(file);
    } catch (error) {
      console.error(pathname, error.message);
      if (!res.headersSent) res.writeHead(pathname === "/mcp" ? 500 : 404);
      res.end();
    }
  });
  return new Promise((resolve) => http.listen(port, "127.0.0.1", () => resolve(http)));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const http = await serveHttp(Number(process.env.PORT ?? 8790));
  console.log(`http://localhost:${http.address().port}/mcp`);
}
