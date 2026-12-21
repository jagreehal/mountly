/**
 * The View side of MCP Apps (SEP-1865) over `postMessage`. Method and event
 * names match ext-apps' `App`. It imports ext-apps for types only, so a View
 * ships no ext-apps code.
 */
import type {
  App,
  McpUiAppCapabilities,
  McpUiDownloadFileRequest,
  McpUiDownloadFileResult,
  McpUiMessageRequest,
  McpUiMessageResult,
  McpUiOpenLinkRequest,
  McpUiOpenLinkResult,
  McpUiRequestDisplayModeRequest,
  McpUiRequestDisplayModeResult,
  McpUiRequestTeardownNotification,
  McpUiResourceTeardownRequest,
  McpUiResourceTeardownResult,
  McpUiSizeChangedNotification,
  McpUiUpdateModelContextRequest,
  McpUiHostCapabilities,
  McpUiHostContext,
  McpUiHostContextChangedNotification,
  McpUiToolCancelledNotification,
  McpUiToolInputNotification,
  McpUiToolInputPartialNotification,
  McpUiToolResultNotification,
} from "@modelcontextprotocol/ext-apps";
import type {
  CallToolRequest,
  CallToolResult,
  Implementation,
  ListResourcesRequest,
  ListResourcesResult,
  ReadResourceRequest,
  ReadResourceResult,
} from "@modelcontextprotocol/client";

import { MCP_APPS_PROTOCOL_VERSION } from "../schema.js";

type Params<T extends { params?: unknown }> = NonNullable<T["params"]>;

export interface McpViewEventMap {
  toolinput: McpUiToolInputNotification["params"];
  toolinputpartial: McpUiToolInputPartialNotification["params"];
  toolresult: McpUiToolResultNotification["params"];
  toolcancelled: McpUiToolCancelledNotification["params"];
  hostcontextchanged: McpUiHostContextChangedNotification["params"];
}

const NOTIFICATION_EVENTS: Record<string, keyof McpViewEventMap> = {
  "ui/notifications/tool-input": "toolinput",
  "ui/notifications/tool-input-partial": "toolinputpartial",
  "ui/notifications/tool-result": "toolresult",
  "ui/notifications/tool-cancelled": "toolcancelled",
  "ui/notifications/host-context-changed": "hostcontextchanged",
};

/** An error the host answered with. `code` is the JSON-RPC error code. */
export class McpViewRequestError extends Error {
  constructor(
    readonly code: number,
    message: string,
    readonly data?: unknown,
  ) {
    super(message);
    this.name = "McpViewRequestError";
  }
}

export interface McpViewClientOptions {
  /** Report the document's size to the host as it changes. Default `true`. */
  autoResize?: boolean;
  /** Milliseconds before a request to the host gives up. Default 60 000. */
  requestTimeoutMs?: number;
}

export interface McpViewCallOptions {
  /** Cancels the call, and tells the host so. */
  signal?: AbortSignal;
  /** Milliseconds before this call gives up, in place of `requestTimeoutMs`. */
  timeout?: number;
}

interface JsonRpcMessage {
  jsonrpc: "2.0";
  id?: number | string;
  method?: string;
  params?: Record<string, unknown>;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

type Listener<K extends keyof McpViewEventMap> = (params: McpViewEventMap[K]) => void;

export class McpViewClient {
  #target: Window | undefined;
  #nextId = 1;
  #pending = new Map<number, { resolve(value: unknown): void; reject(error: Error): void }>();
  #listeners = new Map<keyof McpViewEventMap, Set<Listener<keyof McpViewEventMap>>>();
  #handlers = new Map<keyof McpViewEventMap, Listener<keyof McpViewEventMap>>();
  #notificationHandlers = new Map<string, (message: unknown) => unknown>();
  #hostCapabilities: McpUiHostCapabilities | undefined;
  #hostInfo: Implementation | undefined;
  #hostContext: McpUiHostContext | undefined;
  #stopResize: (() => void) | undefined;
  #onMessage = (event: MessageEvent) => this.#receive(event);

  /** Answers the host's `ui/resource-teardown`. The View is about to go. */
  onteardown?: (
    params: McpUiResourceTeardownRequest["params"],
  ) => McpUiResourceTeardownResult | Promise<McpUiResourceTeardownResult>;

  constructor(
    readonly appInfo: Implementation,
    readonly capabilities: McpUiAppCapabilities = {},
    readonly options: McpViewClientOptions = {},
  ) {}

  /** `ui/initialize`, then `ui/notifications/initialized`. Register listeners first. */
  async connect(target: Window = window.parent): Promise<void> {
    if (this.#target) throw new Error("mountly-mcp: View client is already connected");
    this.#target = target;
    window.addEventListener("message", this.#onMessage);
    try {
      const result = (await this.#request("ui/initialize", {
        appInfo: this.appInfo,
        appCapabilities: this.capabilities,
        protocolVersion: MCP_APPS_PROTOCOL_VERSION,
      })) as {
        hostCapabilities?: McpUiHostCapabilities;
        hostInfo?: Implementation;
        hostContext?: McpUiHostContext;
      };
      this.#hostCapabilities = result.hostCapabilities;
      this.#hostInfo = result.hostInfo;
      this.#hostContext = result.hostContext;
      this.#notify("ui/notifications/initialized");
      if (this.options.autoResize ?? true) this.#stopResize = this.setupSizeChangedNotifications();
    } catch (error) {
      await this.close();
      throw error;
    }
  }

  async close(): Promise<void> {
    this.#stopResize?.();
    this.#stopResize = undefined;
    window.removeEventListener("message", this.#onMessage);
    this.#target = undefined;
    for (const request of this.#pending.values()) {
      request.reject(new Error("mountly-mcp: View client closed"));
    }
    this.#pending.clear();
  }

  getHostCapabilities(): McpUiHostCapabilities | undefined {
    return this.#hostCapabilities;
  }

  getHostVersion(): Implementation | undefined {
    return this.#hostInfo;
  }

  getHostContext(): McpUiHostContext | undefined {
    return this.#hostContext;
  }

  /**
   * Call a host method this client has no named method for. Takes the same
   * arguments as ext-apps' `App.request`, so packages built for `App` can use it.
   */
  async request<T>(
    call: { method: string; params?: object },
    schema: { parse(result: unknown): T },
    options?: McpViewCallOptions,
  ): Promise<T> {
    return schema.parse(await this.#request(call.method, call.params, options));
  }

  /** Handle a host notification, named by the schema's `method`. One handler per method. */
  setNotificationHandler<T>(
    schema: { shape: { method: { value: string } }; parse(message: unknown): T },
    handler: (notification: T) => void | Promise<void>,
  ): void {
    this.#notificationHandlers.set(schema.shape.method.value, (message) =>
      handler(schema.parse(message)),
    );
  }

  callServerTool(params: Params<CallToolRequest>): Promise<CallToolResult> {
    return this.#request("tools/call", params) as Promise<CallToolResult>;
  }

  readServerResource(
    params: Params<ReadResourceRequest>,
    options?: McpViewCallOptions,
  ): Promise<ReadResourceResult> {
    return this.#request("resources/read", params, options) as Promise<ReadResourceResult>;
  }

  listServerResources(params: Params<ListResourcesRequest> = {}): Promise<ListResourcesResult> {
    return this.#request("resources/list", params) as Promise<ListResourcesResult>;
  }

  /** Put a message in the conversation, as if the user sent it. */
  sendMessage(
    params: McpUiMessageRequest["params"],
    options?: McpViewCallOptions,
  ): Promise<McpUiMessageResult> {
    return this.#request("ui/message", params, options) as Promise<McpUiMessageResult>;
  }

  /** Tell the model what the user did in the View, without sending a message. */
  updateModelContext(
    params: McpUiUpdateModelContextRequest["params"],
    options?: McpViewCallOptions,
  ): Promise<Record<string, unknown>> {
    return this.#request("ui/update-model-context", params, options) as Promise<
      Record<string, unknown>
    >;
  }

  openLink(params: McpUiOpenLinkRequest["params"]): Promise<McpUiOpenLinkResult> {
    return this.#request("ui/open-link", params) as Promise<McpUiOpenLinkResult>;
  }

  downloadFile(params: McpUiDownloadFileRequest["params"]): Promise<McpUiDownloadFileResult> {
    return this.#request("ui/download-file", params) as Promise<McpUiDownloadFileResult>;
  }

  requestDisplayMode(
    params: McpUiRequestDisplayModeRequest["params"],
  ): Promise<McpUiRequestDisplayModeResult> {
    return this.#request(
      "ui/request-display-mode",
      params,
    ) as Promise<McpUiRequestDisplayModeResult>;
  }

  /**
   * MCP Apps keeps `notifications/message` as the View-to-host log channel;
   * the 2026-07-28 deprecation of MCP logging (SEP-2577) covers server logs.
   */
  async sendLog(params: Parameters<App["sendLog"]>[0]): Promise<void> {
    this.#notify("notifications/message", params);
  }

  async requestTeardown(params: McpUiRequestTeardownNotification["params"] = {}): Promise<void> {
    this.#notify("ui/notifications/request-teardown", params);
  }

  async sendSizeChanged(params: McpUiSizeChangedNotification["params"]): Promise<void> {
    this.#notify("ui/notifications/size-changed", params);
  }

  /** Report the document's size whenever it changes. Returns a stop function. */
  setupSizeChangedNotifications(): () => void {
    let scheduled = false;
    let width = 0;
    let height = 0;
    const measure = () => {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        const root = document.documentElement;
        const previous = root.style.height;
        root.style.height = "max-content";
        const nextHeight = Math.ceil(root.getBoundingClientRect().height);
        root.style.height = previous;
        const nextWidth = Math.ceil(window.innerWidth);
        if (nextWidth === width && nextHeight === height) return;
        width = nextWidth;
        height = nextHeight;
        void this.sendSizeChanged({ width, height });
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(document.documentElement);
    observer.observe(document.body);
    return () => observer.disconnect();
  }

  addEventListener<K extends keyof McpViewEventMap>(event: K, listener: Listener<K>): void {
    const set = this.#listeners.get(event) ?? new Set();
    set.add(listener as Listener<keyof McpViewEventMap>);
    this.#listeners.set(event, set);
  }

  removeEventListener<K extends keyof McpViewEventMap>(event: K, listener: Listener<K>): void {
    this.#listeners.get(event)?.delete(listener as Listener<keyof McpViewEventMap>);
  }

  get ontoolinput() {
    return this.#handlers.get("toolinput") as Listener<"toolinput"> | undefined;
  }
  set ontoolinput(handler: Listener<"toolinput"> | undefined) {
    this.#setHandler("toolinput", handler);
  }
  get ontoolinputpartial() {
    return this.#handlers.get("toolinputpartial") as Listener<"toolinputpartial"> | undefined;
  }
  set ontoolinputpartial(handler: Listener<"toolinputpartial"> | undefined) {
    this.#setHandler("toolinputpartial", handler);
  }
  get ontoolresult() {
    return this.#handlers.get("toolresult") as Listener<"toolresult"> | undefined;
  }
  set ontoolresult(handler: Listener<"toolresult"> | undefined) {
    this.#setHandler("toolresult", handler);
  }
  get ontoolcancelled() {
    return this.#handlers.get("toolcancelled") as Listener<"toolcancelled"> | undefined;
  }
  set ontoolcancelled(handler: Listener<"toolcancelled"> | undefined) {
    this.#setHandler("toolcancelled", handler);
  }
  get onhostcontextchanged() {
    return this.#handlers.get("hostcontextchanged") as Listener<"hostcontextchanged"> | undefined;
  }
  set onhostcontextchanged(handler: Listener<"hostcontextchanged"> | undefined) {
    this.#setHandler("hostcontextchanged", handler);
  }

  #setHandler<K extends keyof McpViewEventMap>(event: K, handler: Listener<K> | undefined): void {
    if (handler) this.#handlers.set(event, handler as Listener<keyof McpViewEventMap>);
    else this.#handlers.delete(event);
  }

  #post(message: Omit<JsonRpcMessage, "jsonrpc">): void {
    if (!this.#target) throw new Error("mountly-mcp: View client is not connected");
    // "*" because the host frames the View with an opaque origin; incoming
    // messages are checked by source instead, in #receive.
    this.#target.postMessage({ jsonrpc: "2.0", ...message }, "*");
  }

  #notify(method: string, params?: object): void {
    this.#post(
      params === undefined ? { method } : { method, params: params as Record<string, unknown> },
    );
  }

  #request(
    method: string,
    params?: object,
    { signal, timeout }: McpViewCallOptions = {},
  ): Promise<unknown> {
    const id = this.#nextId++;
    const timeoutMs = timeout ?? this.options.requestTimeoutMs ?? 60_000;
    return new Promise((resolve, reject) => {
      signal?.throwIfAborted();
      const timer = setTimeout(() => {
        settle();
        reject(new McpViewRequestError(-32001, `Request timed out: ${method}`));
      }, timeoutMs);
      const cancel = () => {
        settle();
        reject(signal!.reason);
        this.#notify("notifications/cancelled", { requestId: id, reason: String(signal!.reason) });
      };
      const settle = () => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", cancel);
        this.#pending.delete(id);
      };
      signal?.addEventListener("abort", cancel);
      this.#pending.set(id, {
        resolve: (value) => {
          settle();
          resolve(value);
        },
        reject: (error) => {
          settle();
          reject(error);
        },
      });
      this.#post({ id, method, ...(params && { params: params as Record<string, unknown> }) });
    });
  }

  #receive(event: MessageEvent): void {
    if (event.source !== this.#target) return;
    this.handleMessage(event.data);
  }

  /**
   * Handle one JSON-RPC message from the host. `connect()` feeds this from
   * `postMessage`; call it directly to drive the client from another transport
   * or from a test.
   */
  handleMessage(data: unknown): void {
    const message = data as JsonRpcMessage | undefined;
    if (message?.jsonrpc !== "2.0") return;

    if (message.method === undefined) {
      const pending = typeof message.id === "number" ? this.#pending.get(message.id) : undefined;
      if (!pending) return;
      this.#pending.delete(message.id as number);
      if (message.error) {
        pending.reject(
          new McpViewRequestError(message.error.code, message.error.message, message.error.data),
        );
      } else {
        pending.resolve(message.result);
      }
      return;
    }

    if (message.id !== undefined) {
      void this.#answer(message.id, message.method, message.params ?? {});
      return;
    }

    void this.#notificationHandlers.get(message.method)?.(message);
    const name = NOTIFICATION_EVENTS[message.method];
    if (!name) return;
    const params = (message.params ?? {}) as McpViewEventMap[typeof name];
    if (name === "hostcontextchanged") {
      this.#hostContext = { ...this.#hostContext, ...(params as McpUiHostContext) };
    }
    this.#handlers.get(name)?.(params);
    for (const listener of this.#listeners.get(name) ?? []) listener(params);
  }

  async #answer(
    id: number | string,
    method: string,
    params: Record<string, unknown>,
  ): Promise<void> {
    try {
      if (method === "ping") {
        this.#post({ id, result: {} });
      } else if (method === "ui/resource-teardown") {
        const result = await this.onteardown?.(params as McpUiResourceTeardownRequest["params"]);
        this.#post({ id, result: result ?? {} });
      } else {
        this.#post({ id, error: { code: -32601, message: `Method not found: ${method}` } });
      }
    } catch (error) {
      this.#post({
        id,
        error: { code: -32603, message: error instanceof Error ? error.message : String(error) },
      });
    }
  }
}
