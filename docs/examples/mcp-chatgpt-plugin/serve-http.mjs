import { createServer as createHttpServer } from "node:http";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { toNodeHandler } from "@modelcontextprotocol/node";
import createServer from "./server.mjs";

/**
 * Stateless Streamable HTTP at /mcp for ChatGPT Developer mode.
 * ChatGPT needs HTTPS: put a tunnel (cloudflared, ngrok) in front of this port.
 */
const PORT = Number(process.env.PORT ?? 8787);

// A new server for each request.
const mcp = toNodeHandler(createMcpHandler(createServer));

createHttpServer((req, res) => {
  if (!req.url?.startsWith("/mcp")) return res.writeHead(404).end();
  void mcp(req, res);
}).listen(PORT, () => console.error(`deploys MCP server on http://localhost:${PORT}/mcp`));
