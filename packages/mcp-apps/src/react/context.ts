import { createContext } from "react";
import type { McpViewClient } from "../bridge/view-client.js";
import type {
  McpUiHostContext,
  McpUiToolInputNotification,
  McpUiToolInputPartialNotification,
  McpUiToolResultNotification,
} from "@modelcontextprotocol/ext-apps";

/**
 * Shared per-View context. The bridge populates this on each mount/update,
 * so consumers can synchronously read the initial values (no event subscription
 * race) and the React tree re-renders when the bridge calls `update()`.
 */
export interface McpContextValue {
  app: McpViewClient;
  toolInput?: McpUiToolInputNotification["params"];
  toolInputPartial?: McpUiToolInputPartialNotification["params"];
  toolResult?: McpUiToolResultNotification["params"];
  hostContext?: McpUiHostContext;
}

export const McpContext = createContext<McpContextValue | null>(null);
McpContext.displayName = "McpContext";
