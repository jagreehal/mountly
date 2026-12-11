import { useContext, useEffect, useRef, useSyncExternalStore } from "react";
import type {
  McpUiDisplayMode,
  McpUiHostContext,
  McpUiUpdateModelContextRequest,
} from "@modelcontextprotocol/ext-apps";
import type { McpViewClient } from "../bridge/view-client.js";
import { downloadFile, type DownloadableFile } from "../download.js";
import {
  applyHostContextFonts,
  applyHostTheme,
  getDocumentTheme,
  type McpUiTheme,
} from "../host-styles.js";
import { McpContext } from "./context.js";

function useEnsuredContext() {
  const ctx = useContext(McpContext);
  if (!ctx) {
    throw new Error(
      "mountly-mcp/react: useMcpApp/useToolInput/etc must be used inside a View wrapped with createMcpView().",
    );
  }
  return ctx;
}

/** The View's MCP Apps client. Use it to call server tools, send messages, open links, etc. */
export function useMcpApp(): McpViewClient {
  return useEnsuredContext().app;
}

/** Complete notification params; read the tool arguments from `.arguments`. */
export function useToolInput<T = unknown>(): T | undefined {
  return useEnsuredContext().toolInput as T | undefined;
}

/**
 * Streaming tool arguments (`ui/notifications/tool-input-partial`), present only
 * when the bridge runs with `streamToolInput`. Best-effort recovered JSON —
 * fields may be missing or change between notifications, so render loading
 * states from it, never critical operations. Undefined once the complete
 * {@link useToolInput} arrives.
 */
export function useToolInputPartial<T = unknown>(): Partial<T> | undefined {
  return useEnsuredContext().toolInputPartial as Partial<T> | undefined;
}

/** Complete MCP tool result; structured data is available at `.structuredContent`. */
export function useToolResult<T = unknown>(): T | undefined {
  return useEnsuredContext().toolResult as T | undefined;
}

/** Latest host context snapshot (theme, styles, displayMode, container dimensions, etc.). */
export function useHostContext(): McpUiHostContext | undefined {
  return useEnsuredContext().hostContext;
}

/** Current display mode reported by the host. */
export function useDisplayMode(): McpUiDisplayMode | undefined {
  return useHostContext()?.displayMode;
}

/**
 * Request a display mode change, resolving to the mode the host actually
 * applied — which the spec allows to differ from the one asked for.
 *
 * Modes the host didn't list in `availableDisplayModes` are never requested
 * (the spec requires views to check first); the current mode comes back
 * unchanged instead.
 */
export function useRequestDisplayMode(): (
  mode: McpUiDisplayMode,
) => Promise<McpUiDisplayMode | undefined> {
  const { app, hostContext } = useEnsuredContext();
  return async (mode) => {
    const available = hostContext?.availableDisplayModes;
    if (available && !available.includes(mode)) return hostContext?.displayMode;
    const result = await app.requestDisplayMode({ mode });
    return result.mode;
  };
}

/** Apply once from the initial context, then on every host-context change. */
function useHostContextEffect(
  apply: (context: Partial<McpUiHostContext> | undefined) => boolean,
): void {
  const { app, hostContext } = useEnsuredContext();
  const applied = useRef(false);
  useEffect(() => {
    if (!applied.current) applied.current = apply(hostContext);
  }, [hostContext]);
  useEffect(() => {
    const onChange = (delta: Partial<McpUiHostContext>) => void apply(delta);
    app.addEventListener("hostcontextchanged", onChange);
    return () => app.removeEventListener("hostcontextchanged", onChange);
  }, [app]);
}

/** Apply the host's theme and CSS variables, and follow changes. */
export function useHostStyleVariables(): void {
  useHostContextEffect(applyHostTheme);
}

/** Apply host-provided `@font-face`/`@import` rules. */
export function useHostFonts(): void {
  useHostContextEffect(applyHostContextFonts);
}

/** Apply both host style variables and host fonts. */
export function useHostStyles(): void {
  useHostStyleVariables();
  useHostFonts();
}

function observeDocumentTheme(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme", "class"],
  });
  return () => observer.disconnect();
}

/** The document theme, kept current as `data-theme` or the `dark` class change. */
export function useDocumentTheme(): McpUiTheme {
  return useSyncExternalStore(observeDocumentTheme, getDocumentTheme);
}

/**
 * Return a function that calls `app.updateModelContext(params)`.
 *
 * Context updates are available to the model in future turns without
 * triggering an immediate response. Only the last update is kept.
 */
export function useUpdateModelContext(): (
  params: McpUiUpdateModelContextRequest["params"],
) => Promise<void> {
  const { app } = useEnsuredContext();
  return async (params) => {
    await app.updateModelContext(params);
  };
}

/**
 * Return a function that hands the user a file: through the host's
 * `ui/download-file` where it has one, else an ordinary `<a download>`.
 * Resolves `false` when the host declined or the user cancelled.
 */
export function useDownload(): (file: DownloadableFile) => Promise<boolean> {
  const { app } = useEnsuredContext();
  return (file) => downloadFile(app, file);
}

/** Manually control auto-resize (rarely needed — the bridge calls setupSizeChangedNotifications by default). */
export function useAutoResize(app: McpViewClient | null | undefined): void {
  useEffect(() => app?.setupSizeChangedNotifications(), [app]);
}
