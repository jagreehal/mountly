/**
 * Spec constants, written out so Views import no ext-apps code.
 * `tests/mcp-schema-constants.story.test.ts` checks them against ext-apps.
 */
export const MCP_APPS_PROTOCOL_VERSION = "2026-01-26" as const;
export const MCP_APPS_MIME = "text/html;profile=mcp-app" as const;
export const RESOURCE_URI_META_KEY = "ui/resourceUri" as const;
export const EXTENSION_ID = "io.modelcontextprotocol/ui" as const;

export const MCP_APPS_URI_SCHEME = "ui://" as const;

/**
 * Implementation-specific error codes for mountly-mcp's host/bridge layer.
 * The spec doesn't standardize these; they appear in `notifications/message`
 * params so hosts can categorize View failures.
 */
export const MCP_ERROR_CODES = {
  INITIALIZE_FAILED: "mountly-mcp/initialize-failed",
  INITIALIZE_TIMEOUT: "mountly-mcp/initialize-timeout",
  TOOL_CALL_FAILED: "mountly-mcp/tool-call-failed",
  VIEW_MOUNT_THREW: "mountly-mcp/view-mount-threw",
  INVALID_ORIGIN: "mountly-mcp/invalid-origin",
} as const;

export type McpErrorCode = (typeof MCP_ERROR_CODES)[keyof typeof MCP_ERROR_CODES];
