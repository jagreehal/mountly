import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import {
  EventsClientExtension,
  verifyWebhookRequest,
} from "@modelcontextprotocol/client/ext/events";
import {
  CLIENT_CAPABILITIES_META_KEY,
  CLIENT_INFO_META_KEY,
  McpServer,
  PROTOCOL_VERSION_META_KEY,
  createMcpHandler,
} from "@modelcontextprotocol/server";
import { story } from "executable-stories-vitest";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { z } from "zod";
import { EventsError, defineEvents } from "../packages/mcp-apps/src/events/index";

const SECRET = `whsec_${Buffer.alloc(32, 7).toString("base64")}`;
const PROTOCOL = "2026-07-28";
type Received = {
  headers: Headers;
  verified: Awaited<ReturnType<typeof verifyWebhookRequest>>;
};

/** Where the shared receiver records deliveries: the latest setup()'s list. */
let sink: Received[] = [];

function setup(options: { trustedOrigins?: string[] } = {}) {
  const revoked = new Set<string>();
  const received: Received[] = [];
  sink = received;
  const events = defineEvents({
    events: {
      "comment.created": {
        description: "A new review comment.",
        input: z.object({ document_id: z.string() }),
        payload: z.object({ document_id: z.string(), text: z.string() }),
        onSubscribe(ctx) {
          if (ctx.principal === "mallory") throw new EventsError("forbidden", "No access");
        },
        // Re-checked before every delivery, in every mode.
        match: (ctx, event, args) =>
          !revoked.has(ctx.principal ?? "") && event.data.document_id === args.document_id,
      },
    },
    getPrincipal: (ctx) => ctx.http?.authInfo?.clientId ?? null,
    defaultNextPollMs: 50,
    ...options,
  });
  const handler = createMcpHandler(
    () => new McpServer({ name: "events-test", version: "0" }, { extensions: [events.extension] }),
  );
  const as = (user?: string) =>
    user ? { authInfo: { token: user, clientId: user, scopes: [] } } : undefined;

  let id = 0;
  /** A raw JSON-RPC call, as a spec-shaped client sends it. */
  async function rpc(method: string, params: Record<string, unknown>, user = "alice") {
    const meta = {
      [PROTOCOL_VERSION_META_KEY]: PROTOCOL,
      [CLIENT_INFO_META_KEY]: { name: "test", version: "0" },
      [CLIENT_CAPABILITIES_META_KEY]: {},
    };
    const res = await handler.fetch(
      new Request("http://localhost/mcp", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          "mcp-protocol-version": PROTOCOL,
          "mcp-method": method,
          ...(typeof params.name === "string" ? { "mcp-name": params.name } : {}),
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: ++id,
          method,
          params: { ...params, _meta: meta },
        }),
      }),
      as(user),
    );
    return (await res.json()) as { result?: any; error?: { code: number; message: string } };
  }

  async function connect() {
    const clientEvents = new EventsClientExtension({ pollIntervalFloorMs: 10 });
    const client = new Client(
      { name: "test", version: "0" },
      { versionNegotiation: { mode: "auto" }, extensions: [clientEvents] },
    );
    await client.connect(
      new StreamableHTTPClientTransport(new URL("http://localhost/mcp"), {
        fetch: (url, init) => handler.fetch(new Request(url, init)),
      }),
    );
    return { client, clientEvents };
  }
  return { ...events, handler, rpc, connect, revoked, received };
}

/** A webhook receiver on 127.0.0.1 that checks signatures with the client SDK. */
let receiver: Server;
let origin = "";
beforeAll(async () => {
  receiver = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const body = Buffer.concat(chunks);
    const headers = new Headers(req.headers as Record<string, string>);
    const verified = await verifyWebhookRequest(
      new Request(`${origin}${req.url}`, { method: "POST", headers, body }),
      { forSubscription: () => [SECRET], pending: () => [SECRET] },
    );
    sink.push({ headers, verified });
    const reply = "response" in verified ? verified.response : new Response(null, { status: 204 });
    res.writeHead(reply.status, Object.fromEntries(reply.headers));
    res.end(Buffer.from(await reply.arrayBuffer()));
  });
  await new Promise<void>((resolve) => receiver.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${(receiver.address() as AddressInfo).port}`;
});
afterAll(() => receiver.close());

async function first<T>(iterable: AsyncIterable<T>): Promise<T> {
  for await (const value of iterable) return value;
  throw new Error("subscription ended");
}

describe("mountly-mcp/events", () => {
  it("events/list advertises poll, push and webhook", async ({ task }) => {
    story.init(task, { tags: ["mcp", "events"] });
    const { rpc } = setup();
    const { result } = await rpc("events/list", {});
    expect(result.events[0]).toMatchObject({
      name: "comment.created",
      delivery: expect.arrayContaining(["poll", "push", "webhook"]),
      inputSchema: { required: ["document_id"] },
    });
  });

  for (const delivery of ["poll", "push"] as const) {
    it(`a ${delivery} client receives an emitted event`, async ({ task }) => {
      story.init(task, { tags: ["mcp", "events"] });
      const { emit, connect } = setup();
      const { client, clientEvents } = await connect();

      story.given(`a client subscribed by ${delivery}`);
      const sub = await clientEvents.subscribe<{ text: string }>({
        name: "comment.created",
        arguments: { document_id: "doc_1" },
        delivery,
      });
      expect(sub.deliveryMode).toBe(delivery);

      story.when("the server emits for doc_2 then doc_1");
      const next = first(sub);
      await emit("comment.created", { document_id: "doc_2", text: "other" });
      await emit("comment.created", { document_id: "doc_1", text: "hi" });

      // @ts-expect-error payload is typed from the event's schema
      if (false as boolean) await emit("comment.created", { document_id: 1 });

      story.then("only the matching event arrives");
      expect((await next).data).toEqual({ document_id: "doc_1", text: "hi" });
      await client.close();
    });
  }

  it("delivers signed webhooks and accepts a spec-shaped unsubscribe", async ({ task }) => {
    story.init(task, { tags: ["mcp", "events"] });
    const { emit, rpc, extension, received } = setup({ trustedOrigins: [origin] });
    const url = `${origin}/cb/1`;

    story.given("a webhook subscription, verified by challenge");
    const sub = await rpc("events/subscribe", {
      name: "comment.created",
      arguments: { document_id: "doc_1" },
      delivery: { mode: "webhook", url, secret: SECRET },
    });
    expect(sub.error).toBeUndefined();
    expect(received.map((r) => r.verified.kind)).toEqual(["verification"]);

    story.when("the server emits");
    await emit("comment.created", { document_id: "doc_1", text: "hi" });
    await extension.settled();

    story.then("the POST carries a valid Standard Webhooks signature and X-MCP-Subscription-Id");
    const delivered = received[1];
    expect(delivered.verified).toMatchObject({
      kind: "event",
      subscriptionId: sub.result.id,
      event: { name: "comment.created", data: { text: "hi" } },
    });
    expect(delivered.headers.get("x-mcp-subscription-id")).toBe(sub.result.id);
    expect(delivered.headers.get("webhook-signature")).toMatch(/^v1,/);

    story.and("events/unsubscribe with { name, arguments, delivery: { url } } stops delivery");
    const off = await rpc("events/unsubscribe", {
      name: "comment.created",
      arguments: { document_id: "doc_1" },
      delivery: { url },
    });
    expect(off).toMatchObject({ result: {} });
    await emit("comment.created", { document_id: "doc_1", text: "late" });
    await extension.settled();
    expect(received).toHaveLength(2);
  });

  it("refuses a private-address callback outside trustedOrigins", async ({ task }) => {
    story.init(task, { tags: ["mcp", "events"] });
    const { rpc } = setup();
    const subscribe = (url: string) =>
      rpc("events/subscribe", {
        name: "comment.created",
        arguments: { document_id: "doc_1" },
        delivery: { mode: "webhook", url, secret: SECRET },
      });

    story.given("no trustedOrigins, so the default nodeWebhookSender applies its SSRF rules");
    expect((await subscribe(`${origin}/cb`)).error).toMatchObject({ code: -32602 });

    story.then("https to a loopback or link-local address is refused before any connection");
    const port = new URL(origin).port;
    for (const url of [`https://127.0.0.1:${port}/cb`, "https://169.254.169.254/cb"]) {
      // Not blocked, the first would fail TLS against the plain-HTTP receiver instead.
      expect((await subscribe(url)).error).toMatchObject({
        code: -32027,
        data: { reason: "connection_refused" },
      });
    }
  });

  it("authorizes at subscribe time and before each delivery", async ({ task }) => {
    story.init(task, { tags: ["mcp", "events"] });
    const { emit, rpc, extension, received, revoked } = setup({ trustedOrigins: [origin] });
    const params = (url: string) => ({
      name: "comment.created",
      arguments: { document_id: "doc_1" },
      delivery: { mode: "webhook", url, secret: SECRET },
    });

    story.given("onSubscribe refuses mallory, and webhook refuses a caller with no principal");
    const forbidden = { code: -32024 };
    expect((await rpc("events/subscribe", params(`${origin}/m`), "mallory")).error).toMatchObject(
      forbidden,
    );
    expect((await rpc("events/subscribe", params(`${origin}/n`), "")).error).toMatchObject(
      forbidden,
    );

    story.when("bob subscribes, then loses access");
    expect((await rpc("events/subscribe", params(`${origin}/b`), "bob")).error).toBeUndefined();
    received.length = 0;
    revoked.add("bob");
    await emit("comment.created", { document_id: "doc_1", text: "secret" });
    await extension.settled();

    story.then("match drops the delivery");
    expect(received).toHaveLength(0);
  });
});
