import { EXTENSION_ID, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import {
  CLIENT_CAPABILITIES_META_KEY,
  CLIENT_INFO_META_KEY,
  PROTOCOL_VERSION_META_KEY,
} from "@modelcontextprotocol/server";
import {
  Client,
  InMemoryTransport,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import {
  EventsClientExtension,
  verifyWebhookRequest,
} from "@modelcontextprotocol/client/ext/events";
import createServer, { URI } from "./server.mjs";
import { createEventsServer } from "./events-server.mjs";

const assert = (ok, message) => {
  if (!ok) throw new Error(message);
};

// 1. Plugin Extensions server: entrypoints + file viewer.
const server = await createServer();
const client = new Client(
  { name: "verify", version: "0" },
  { capabilities: { extensions: { [EXTENSION_ID]: { mimeTypes: [RESOURCE_MIME_TYPE] } } } },
);
const [ct, st] = InMemoryTransport.createLinkedPair();
await server.connect(st);
await client.connect(ct);

const { tools } = await client.listTools();
const entry = (name) => tools.find((t) => t.name === name)?._meta?.["openai/ui"]?.entrypoints?.[0];
assert(entry("deploys.board")?.type === "global", "board tool has no sidebar entrypoint");
assert(
  entry("deploys.open_log")?.extensions?.includes(".log"),
  "open_log has no .log file entrypoint",
);

const resource = await client.readResource({ uri: URI });
assert(
  resource.contents[0]._meta?.["openai/ui"]?.preferredDisplayMode === "inline",
  "resource lost openai/ui",
);

const log = await client.callTool({
  name: "deploys.open_log",
  arguments: { file: { name: "web-d_3.log", resourceUri: "file://web-d_3.log" } },
});
assert(log.structuredContent?.kind === "log", "file entrypoint did not return a log view");
await client.close();

// 2. Events server (MCP 2.0): poll and push through EventsClientExtension, then a signed webhook.
const SECRET = `whsec_${Buffer.alloc(32, 1).toString("base64")}`;
const received = [];
const receive = async (request) => {
  const verified = await verifyWebhookRequest(request, {
    forSubscription: () => [SECRET],
    pending: () => [SECRET],
  });
  if (verified.kind !== "verification") received.push({ headers: request.headers, verified });
  return "response" in verified ? verified.response : new Response(null, { status: 202 });
};
// In-process receiver in place of nodeWebhookSender(), so no network is needed.
const webhookSender = async ({ url, headers, body }) => {
  const res = await receive(new Request(url, { method: "POST", headers, body }));
  return { status: res.status, body: await res.text() };
};
const { events, handler } = createEventsServer({ webhookSender, defaultNextPollMs: 50 });
const fetchHandler = (url, init) => handler.fetch(new Request(url, init));

const clientEvents = new EventsClientExtension({ pollIntervalFloorMs: 10 });
const v2 = new Client(
  { name: "verify", version: "0" },
  { versionNegotiation: { mode: "auto" }, extensions: [clientEvents] },
);
await v2.connect(
  new StreamableHTTPClientTransport(new URL("http://localhost/mcp"), { fetch: fetchHandler }),
);
const [listed] = (await clientEvents.list()).events;
assert(listed?.name === "deploy.finished", "events/list missing deploy.finished");
for (const mode of ["poll", "push", "webhook"])
  assert(listed.delivery.includes(mode), `events/list does not offer ${mode}`);

for (const delivery of ["poll", "push"]) {
  const sub = await clientEvents.subscribe({
    name: "deploy.finished",
    arguments: { app: "web" },
    delivery,
  });
  const next = sub[Symbol.asyncIterator]().next();
  await events.emit("deploy.finished", { app: "api", id: "d_8", status: "ok" });
  await events.emit("deploy.finished", { app: "web", id: `d_${delivery}`, status: "ok" });
  const { value } = await next;
  assert(value?.data.id === `d_${delivery}`, `${delivery} client did not get the web deploy`);
  await sub.cancel();
}
await v2.close();

let id = 0;
async function rpc(method, params = {}) {
  const meta = {
    [PROTOCOL_VERSION_META_KEY]: "2026-07-28",
    [CLIENT_INFO_META_KEY]: { name: "verify", version: "0" },
    [CLIENT_CAPABILITIES_META_KEY]: {},
  };
  const res = await handler.fetch(
    new Request("http://localhost/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": "2026-07-28",
        "mcp-method": method,
        ...(params.name ? { "mcp-name": params.name } : {}),
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: ++id,
        method,
        params: { ...params, _meta: meta },
      }),
    }),
  );
  const json = await res.json();
  if (json.error) throw new Error(`${method}: ${json.error.message}`);
  return json.result;
}

const url = "https://receiver.example/cb";
const sub = await rpc("events/subscribe", {
  name: "deploy.finished",
  arguments: { app: "web" },
  delivery: { mode: "webhook", url, secret: SECRET },
});
await events.emit("deploy.finished", { app: "api", id: "d_9", status: "ok" });
await events.emit("deploy.finished", { app: "web", id: "d_10", status: "failed" });
await events.extension.settled();
assert(
  received.length === 1 && received[0].verified.event?.data.id === "d_10",
  "only the web deploy should be delivered, with a valid signature",
);
assert(
  received[0].headers.get("x-mcp-subscription-id") === sub.id,
  "wrong X-MCP-Subscription-Id header",
);
// The spec's unsubscribe sends only delivery.url.
await rpc("events/unsubscribe", {
  name: "deploy.finished",
  arguments: { app: "web" },
  delivery: { url },
});

console.log("[mcp-chatgpt-plugin] verification passed");
