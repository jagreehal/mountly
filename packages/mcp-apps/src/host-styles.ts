/** Apply the host's theme, CSS variables and fonts to the View's document. */
import type { McpUiHostContext } from "@modelcontextprotocol/ext-apps";

export type McpUiTheme = "light" | "dark";

/** The document's theme: `data-theme`, else a `dark` class, else light. */
export function getDocumentTheme(): McpUiTheme {
  const root = document.documentElement;
  const theme = root.getAttribute("data-theme");
  if (theme === "dark" || theme === "light") return theme;
  return root.classList.contains("dark") ? "dark" : "light";
}

export function applyDocumentTheme(theme: McpUiTheme): void {
  const root = document.documentElement;
  root.setAttribute("data-theme", theme);
  root.style.colorScheme = theme;
}

export function applyHostStyleVariables(
  variables: Record<string, string | undefined>,
  target: HTMLElement = document.documentElement,
): void {
  for (const [name, value] of Object.entries(variables)) {
    if (value !== undefined) target.style.setProperty(name, value);
  }
}

/** Inject the host's `@font-face` / `@import` rules once. */
export function applyHostFonts(css: string): void {
  if (document.getElementById("__mcp-host-fonts")) return;
  const style = document.createElement("style");
  style.id = "__mcp-host-fonts";
  style.textContent = css;
  document.head.appendChild(style);
}

/** Theme and CSS variables from a host context, or a host-context-changed delta. */
export function applyHostTheme(context: Partial<McpUiHostContext> | null | undefined): boolean {
  if (context?.theme) applyDocumentTheme(context.theme);
  const variables = context?.styles?.variables as Record<string, string | undefined> | undefined;
  if (variables) applyHostStyleVariables(variables);
  return Boolean(context?.theme || variables);
}

/** Fonts from a host context, or a host-context-changed delta. */
export function applyHostContextFonts(
  context: Partial<McpUiHostContext> | null | undefined,
): boolean {
  const fonts = context?.styles?.css?.fonts;
  if (fonts) applyHostFonts(fonts);
  return Boolean(fonts);
}
