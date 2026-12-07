/**
 * Spec types come straight from `@modelcontextprotocol/ext-apps` under their
 * own names — `McpUiDisplayMode`, `McpUiHostContext`, and the rest. mountly
 * deliberately does not rename them: the names in the MCP Apps spec (SEP-1865)
 * are the vocabulary users already learned, and every alias is one more thing
 * to translate and one more place to drift.
 *
 * Only genuinely mountly-specific types live here: the props a View's
 * `mount()` receives, and the sidecar declaration written next to the built HTML.
 */
export type {
  McpUiAppCapabilities,
  McpUiDisplayMode,
  McpUiHostCapabilities,
  McpUiHostContext,
  McpUiHostContextChangedNotification,
  McpUiResourceCsp,
  McpUiResourceMeta,
  McpUiResourcePermissions,
  McpUiToolCancelledNotification,
  McpUiToolInputNotification,
  McpUiToolInputPartialNotification,
  McpUiToolMeta,
  McpUiToolResultNotification,
  McpUiToolVisibility,
} from "@modelcontextprotocol/ext-apps";

import type { McpViewClient } from "./bridge/view-client.js";
import type {
  McpUiDisplayMode,
  McpUiHostContext,
  McpUiResourceMeta,
  McpUiToolInputNotification,
  McpUiToolInputPartialNotification,
  McpUiToolResultNotification,
} from "@modelcontextprotocol/ext-apps";
import type { OpenAIUiResourceMetadata } from "@openai/mcp-extensions/server";
import type { MCP_APPS_MIME, MCP_APPS_PROTOCOL_VERSION } from "./schema.js";

/**
 * Props passed to an `McpView.mount(container, props)` call.
 *
 * The bridge surfaces the View's client plus the latest tool input/result and a
 * snapshot of host context. Views receive new props through `update()` as
 * notifications arrive — see `runBridge` in `bridge/index.ts`.
 */
export interface McpViewProps {
  /** The View's MCP Apps client: call server tools, send messages, open links. */
  mcp: McpViewClient;
  /** Tool arguments (after `ui/notifications/tool-input`). */
  toolInput?: McpUiToolInputNotification["params"];
  /**
   * Streaming tool arguments (`ui/notifications/tool-input-partial`), only when
   * the bridge runs with `streamToolInput`. Best-effort recovered JSON: fields
   * may be missing or change between notifications, so never drive a critical
   * operation from it. Cleared once the complete `toolInput` arrives.
   */
  toolInputPartial?: McpUiToolInputPartialNotification["params"];
  /** Tool result (after `ui/notifications/tool-result`). */
  toolResult?: McpUiToolResultNotification["params"];
  /** Host context (theme, styles, displayMode, container dimensions, etc.). */
  hostContext?: McpUiHostContext;
}

/**
 * Resource metadata written to the `.meta.json` sidecar next to the emitted
 * HTML, consumed by `mountly-mcp/server` when registering the `ui://`
 * resource with `_meta.ui = {...}`.
 */
export interface McpResourceDeclaration {
  protocolVersion: typeof MCP_APPS_PROTOCOL_VERSION;
  uri: string;
  name: string;
  description?: string;
  mimeType: typeof MCP_APPS_MIME;
  /** Whether `runBridge` defers mount until the first tool-result arrives. */
  awaitToolResult: boolean;
  displayModes: ReadonlyArray<McpUiDisplayMode>;
  _meta: {
    ui: McpUiResourceMeta;
    /** ChatGPT resource display metadata (`_meta["openai/ui"]`). */
    "openai/ui"?: OpenAIUiResourceMetadata;
  };
}

/**
 * A built MCP Apps View: the `mount`/`update`/`unmount` module the bridge drives
 * inside the sandboxed iframe.
 *
 * Structurally this is core mountly's `WidgetModule` — core is a general-purpose
 * UI platform and keeps its own vocabulary. `mountly-mcp` speaks the MCP Apps
 * spec, where the iframe side of an App is the **View**, so that is the only
 * name this package's public API uses.
 */
export type { WidgetModule as McpView } from "mountly/adapter";
