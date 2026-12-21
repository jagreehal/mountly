import { createServer as createHttpServer } from "node:http";
import { Readable } from "node:stream";
import { pathToFileURL } from "node:url";
import { McpServer, createMcpHandler } from "@modelcontextprotocol/server";
import { nodeWebhookSender } from "@modelcontextprotocol/server/ext/events/node";
import { defineEvents } from "mountly-mcp/events";
import { z } from "zod";
import { DEPLOYS } from "./server.mjs";

/** Deploys seen by this process (seed + `/demo/deploy`). */
const recent = [...DEPLOYS];

/**
 * MCP Events server (MCP 2.0, protocol 2026-07-28) on the SDK's EventsExtension: poll and
 * push (Claude Code) and webhook (ChatGPT). It runs beside server.mjs, the Plugin
 * Extensions server.
 */
export function createEventsServer(options = {}) {
  const events = defineEvents({
    events: {
      "deploy.finished": {
        description: "A deploy for the given app finished.",
        input: z.object({ app: z.string().describe("App to watch, e.g. web") }),
        payload: z.object({ app: z.string(), id: z.string(), status: z.enum(["ok", "failed"]) }),
        match: (_ctx, event, args) => event.data.app === args.app,
      },
    },
    // Webhook delivery needs an authenticated principal. Here unauthenticated callers
    // share the "demo" principal; derive the principal from your OAuth token before you deploy.
    getPrincipal: (ctx) => ctx.http?.authInfo?.clientId ?? "demo",
    ...options,
  });

  const handler = createMcpHandler(() => {
    const server = new McpServer(
      { name: "deploys-events", version: "0.0.1" },
      { extensions: [events.extension] },
    );
    // ChatGPT connectors need at least one tool.
    server.registerTool(
      "deploys.recent",
      { description: "List recent deploys", inputSchema: z.object({}) },
      async () => ({
        content: [{ type: "text", text: JSON.stringify(recent) }],
        structuredContent: { deploys: recent },
      }),
    );
    return server;
  });

  return { events, handler };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const PORT = Number(process.env.PORT ?? 8788);
  // DEBUG_WEBHOOKS=1 logs each outgoing webhook and the receiver's reply.
  const send = nodeWebhookSender();
  const debugSender = async (request) => {
    const outcome = await send(request);
    console.error(
      `→ ${request.url}\n  headers=${JSON.stringify(request.headers)}\n  body=${request.body}`,
    );
    console.error(`← ${JSON.stringify(outcome).slice(0, 500)}`);
    return outcome;
  };
  const { events, handler } = createEventsServer({
    ...(process.env.DEBUG_WEBHOOKS ? { webhookSender: debugSender } : {}),
    // e.g. TRUSTED_ORIGINS=http://localhost:9000 for a local webhook receiver.
    ...(process.env.TRUSTED_ORIGINS
      ? { trustedOrigins: process.env.TRUSTED_ORIGINS.split(",") }
      : {}),
  });

  createHttpServer(async (req, res) => {
    const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
    console.error(`${req.method} ${url.pathname} ${String(req.headers["mcp-method"] ?? "")}`);

    // Demo trigger: `curl -X POST "localhost:8788/demo/deploy?app=web&status=failed"`
    if (req.method === "POST" && url.pathname === "/demo/deploy") {
      const app = url.searchParams.get("app") ?? "web";
      const status = url.searchParams.get("status") === "failed" ? "failed" : "ok";
      const deploy = { app, id: `d_${Date.now()}`, status, at: new Date().toISOString() };
      recent.unshift(deploy);
      await events.emit("deploy.finished", { app, id: deploy.id, status });
      await events.extension.settled();
      return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(deploy));
    }
    if (!url.pathname.startsWith("/mcp")) return res.writeHead(404).end();

    // Bridge from node:http to the fetch handler. It streams, so push (events/stream) works.
    const body = req.method === "POST" ? Buffer.concat(await Array.fromAsync(req)) : undefined;
    const abort = new AbortController();
    res.on("close", () => abort.abort());
    const response = await handler.fetch(
      new Request(url, { method: req.method, headers: req.headers, body, signal: abort.signal }),
    );
    res.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.body) Readable.fromWeb(response.body).pipe(res);
    else res.end();
  }).listen(PORT, () => console.error(`deploy events MCP server on http://localhost:${PORT}/mcp`));
}
