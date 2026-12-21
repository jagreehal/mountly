import { MCP_APPS_MIME, MCP_APPS_PROTOCOL_VERSION } from "../schema.js";
import type {
  McpUiDisplayMode,
  McpUiResourceCsp,
  McpUiResourcePermissions,
} from "@modelcontextprotocol/ext-apps";
import type { OpenAIUiResourceMetadata } from "@openai/mcp-extensions/server";
import type { McpResourceDeclaration } from "../types.js";

export interface EmitMetaInput {
  uri: string;
  name: string;
  description?: string;
  awaitToolResult?: boolean;
  displayModes?: ReadonlyArray<McpUiDisplayMode>;
  csp?: McpUiResourceCsp;
  /** Sandbox permissions requested by the view (camera/microphone/geolocation/clipboardWrite). */
  permissions?: McpUiResourcePermissions;
  /** Dedicated sandbox origin requested by the view (host-dependent format). */
  domain?: string;
  /** Whether the view requests the host to show a visible border + background. */
  prefersBorder?: boolean;
  /** ChatGPT resource display metadata written to `_meta["openai/ui"]`. */
  openaiUi?: OpenAIUiResourceMetadata;
}

function assertUiUri(uri: string): void {
  if (!uri.startsWith("ui://")) {
    throw new Error(`mountly-mcp: UI resource uri must use the 'ui://' scheme (received '${uri}')`);
  }
}

export function emitMeta(input: EmitMetaInput): McpResourceDeclaration {
  assertUiUri(input.uri);

  // Hosts read the View's display modes from the resource before they render it.
  const ui: McpResourceDeclaration["_meta"]["ui"] = {
    availableDisplayModes: [...(input.displayModes ?? ["inline"])],
  };
  if (input.csp) ui.csp = input.csp;
  if (input.permissions) ui.permissions = input.permissions;
  if (input.domain !== undefined) ui.domain = input.domain;
  if (input.prefersBorder !== undefined) ui.prefersBorder = input.prefersBorder;

  const decl: McpResourceDeclaration = {
    protocolVersion: MCP_APPS_PROTOCOL_VERSION,
    uri: input.uri,
    name: input.name,
    mimeType: MCP_APPS_MIME,
    awaitToolResult: input.awaitToolResult ?? true,
    _meta: { ui },
  };
  if (input.openaiUi !== undefined) decl._meta["openai/ui"] = input.openaiUi;
  if (input.description !== undefined) decl.description = input.description;
  return decl;
}
