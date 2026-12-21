/**
 * MCP Events (SEP-3415, protocol `2026-07-28`) on the official SDK's `EventsExtension`.
 *
 * `defineEvents()` registers emit-only event types from one map, turns webhook delivery
 * on with the SDK's SSRF-hardened `nodeWebhookSender()` when you pass `getPrincipal`, and
 * returns a typed `emit()`. Every delivery mode the SDK serves is on: poll and push
 * (Claude Code) and webhook (ChatGPT). This entry tracks the draft spec and stays
 * experimental until the spec settles.
 */
import type { StandardSchemaWithJSON } from "@modelcontextprotocol/server";
import {
  EventsExtension,
  type EmitOnlyEventDefinition,
  type EmitOnlyEventHandle,
  type EventInput,
  type EventsOptions,
  type WebhookSender,
} from "@modelcontextprotocol/server/ext/events";

export * from "@modelcontextprotocol/server/ext/events";

type Schema = StandardSchemaWithJSON;
type Infer<S extends Schema> = StandardSchemaWithJSON.InferInput<S>;

/** One emit-only event type: the SDK's definition with `input` and `payload` schemas. */
export type EventSpec<I extends Schema = Schema, P extends Schema = Schema> = Omit<
  EmitOnlyEventDefinition<I, P>,
  "emitOnly" | "inputSchema" | "payloadSchema"
> & {
  /** Subscription arguments, e.g. `z.object({ document_id: z.string() })`. */
  input: I;
  /** Event `data`; must describe an object. */
  payload: P;
};

export interface DefineEventsOptions<
  I extends Record<string, Schema>,
  P extends Record<string, Schema>,
> extends EventsOptions {
  /** `input` and `payload` type each entry's `match`, `onSubscribe` and `emit`. */
  events: { [K in keyof I]: { input: I[K] } } & { [K in keyof P]: { payload: P[K] } } & NoInfer<{
      [K in keyof I & keyof P]: EventSpec<I[K], P[K]>;
    }>;
}

/** Webhook grants a day at most by default, the upper end the spec recommends. */
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The SDK's sender imports `node:http`, `node:dns` and `node:net`. Loading it on first
 * send keeps a poll and push server loadable on a runtime without them, such as workerd.
 */
function lazyNodeWebhookSender(): WebhookSender {
  let sender: Promise<WebhookSender> | undefined;
  return async (request) => {
    sender ??= import("@modelcontextprotocol/server/ext/events/node").then((node) =>
      node.nodeWebhookSender(),
    );
    return (await sender)(request);
  };
}

export function defineEvents<I extends Record<string, Schema>, P extends Record<string, Schema>>(
  options: DefineEventsOptions<I, P>,
) {
  const { events, ...rest } = options;
  const extension = new EventsExtension({
    // The spec allows webhook only for an authenticated principal, so it is on only with `getPrincipal`.
    ...(rest.getPrincipal ? { webhookTtlMs: DAY_MS, webhookSender: lazyNodeWebhookSender() } : {}),
    ...rest,
  });
  const handles = {} as { [K in keyof P & string]: EmitOnlyEventHandle<Infer<P[K]>> };
  for (const [name, { input, payload, ...definition }] of Object.entries(
    events as Record<string, EventSpec>,
  )) {
    handles[name as keyof P & string] = extension.registerEvent(name, {
      ...definition,
      emitOnly: true,
      inputSchema: input,
      payloadSchema: payload,
    });
  }

  return {
    /** Pass in each server's `extensions`: `new McpServer(info, { extensions: [extension] })`. */
    extension,
    /** The SDK handle of each event type, for `terminate`, `update` and `remove`. */
    handles,
    /** Publish one event to every subscription whose `match` accepts it. */
    emit: <N extends keyof P & string>(
      name: N,
      data: Infer<P[N]>,
      event: Omit<EventInput, "data"> = {},
    ): Promise<void> => handles[name].emit({ ...event, data }),
  };
}
