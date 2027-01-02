import { MCP_APPS_PROTOCOL_VERSION } from "../schema.js";
import { escapeInlineScript, serializeInlineScriptValue } from "../html.js";

/**
 * Runtime config the emitted HTML hands to the inlined bridge
 * (`bridge/iframe-entry.ts` reads these off `globalThis`). Without it the view
 * falls back to `awaitToolResult: true` / `streamToolInput: false`,
 * regardless of what the build declared.
 */
export interface EmitHtmlConfig {
  awaitToolResult?: boolean;
  streamToolInput?: boolean;
}

interface EmitHtmlDocument {
  uri: string;
  /** The document title, which assistive technology reads out. Defaults to the uri. */
  title?: string;
  /** The language of the View's text. Defaults to `en`. */
  lang?: string;
}

export interface EmitHtmlSelfContainedInput extends EmitHtmlDocument {
  mode: "self-contained";
  js: string;
  css: string;
  bridgeRuntimeJs: string;
  config?: EmitHtmlConfig;
}

export interface EmitHtmlCdnInput extends EmitHtmlDocument {
  mode: "cdn";
  jsUrl: string;
  cssUrl: string;
  bridgeRuntimeJs: string;
  config?: EmitHtmlConfig;
}

export type EmitHtmlInput = EmitHtmlSelfContainedInput | EmitHtmlCdnInput;

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeStyle(value: string): string {
  return value.replace(/<\/style/gi, "<\\/style");
}

/**
 * Classic (non-module) script so it runs at parse time — before the deferred
 * module scripts that boot the bridge.
 */
function configScript(config: EmitHtmlConfig | undefined): string[] {
  if (!config) return [];
  const assignments: string[] = [];
  if (config.awaitToolResult !== undefined) {
    assignments.push(
      `globalThis.__mountlyMcpAwaitToolResult__=${serializeInlineScriptValue(config.awaitToolResult)};`,
    );
  }
  if (config.streamToolInput !== undefined) {
    assignments.push(
      `globalThis.__mountlyMcpStreamToolInput__=${serializeInlineScriptValue(config.streamToolInput)};`,
    );
  }
  if (assignments.length === 0) return [];
  return [`<script>${assignments.join("")}</script>`];
}

export function emitHtml(input: EmitHtmlInput): string {
  const head = [
    `<meta charset="utf-8">`,
    `<title>${escapeAttr(input.title ?? input.uri)}</title>`,
    `<meta name="mountly-mcp-protocol" content="${MCP_APPS_PROTOCOL_VERSION}">`,
    `<meta name="mountly-mcp-uri" content="${escapeAttr(input.uri)}">`,
  ];

  if (input.mode === "self-contained") {
    head.push(`<style>${escapeStyle(input.css)}</style>`);
    const body = [
      `<div id="mountly-mcp-root"></div>`,
      ...configScript(input.config),
      `<script type="module">${escapeInlineScript(input.js)}\n${escapeInlineScript(input.bridgeRuntimeJs)}</script>`,
    ];
    return template(head, body, input.lang);
  }

  head.push(`<link rel="stylesheet" href="${escapeAttr(input.cssUrl)}">`);
  // The View bundle MUST load before the bridge: module scripts execute in
  // document order, and the bridge reads the published View synchronously.
  const body = [
    `<div id="mountly-mcp-root"></div>`,
    ...configScript(input.config),
    `<script type="module" src="${escapeAttr(input.jsUrl)}"></script>`,
    `<script type="module">${escapeInlineScript(input.bridgeRuntimeJs)}</script>`,
  ];
  return template(head, body, input.lang);
}

function template(head: string[], body: string[], lang = "en"): string {
  return `<!doctype html>
<html lang="${escapeAttr(lang)}" data-mountly-mcp>
<head>
${head.join("\n")}
</head>
<body>
${body.join("\n")}
</body>
</html>`;
}
