import { expect, test, vi } from "vitest";
import { McpViewClient, runBridge } from "../../packages/mcp-apps/src/bridge/index";
import { createMcpView } from "../../packages/mcp-apps/src/react/index";
import type { AdapterOptions } from "mountly/adapter";
import { Quote } from "./fixtures/Quote";

/**
 * COMPONENT TIER — rendering claims for the React entry point.
 *
 * These are here rather than in the jsdom tier because "the styles actually
 * applied" is a claim about a CSS engine. `getComputedStyle` in jsdom does not
 * resolve stylesheet rules the way a browser does, so asserting it there proves
 * less than production.
 *
 * Claims that are pure logic — which notifications the bridge acts on, whether
 * a display mode gets requested — stay in the jsdom tier, which runs in
 * milliseconds. Nothing is proved twice.
 */

const STYLED: AdapterOptions = {
  styles: "[data-testid='quote'] { color: rgb(0, 128, 0); }",
};

async function mountView(
  view: Parameters<typeof runBridge>[0]["view"],
): Promise<{ app: McpViewClient; container: HTMLElement }> {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const bridge = runBridge({
    app: new McpViewClient({ name: "component-test", version: "0" }),
    view,
    container,
  });
  await bridge.ready;

  emitToolResult(bridge.app, { structuredContent: { total: 99, currency: "USD" } });
  return { app: bridge.app, container };
}

function emitToolResult(app: McpViewClient, params: unknown): void {
  app.handleMessage({ jsonrpc: "2.0", method: "ui/notifications/tool-result", params });
}

/** Views mount into the light DOM unless a View opts into `shadow: true`. */
function quote(root: ParentNode): HTMLElement | null {
  return root.querySelector("[data-testid='quote']");
}

function total(root: ParentNode): string {
  return root.querySelector("[data-testid='total']")?.textContent?.trim() ?? "";
}

test("a View renders tool-result, with its stylesheet really applied", async () => {
  const { container } = await mountView(createMcpView(Quote, STYLED));

  await vi.waitFor(() => expect(total(container)).toContain("99"));
  expect(total(container)).toContain("USD");

  const section = quote(container) as HTMLElement;
  expect(getComputedStyle(section).color).toBe("rgb(0, 128, 0)");
});

test("a second tool-result updates the same instance rather than remounting", async () => {
  const { app, container } = await mountView(createMcpView(Quote));
  await vi.waitFor(() => expect(total(container)).toContain("99"));

  emitToolResult(app, { structuredContent: { total: 12, currency: "GBP" } });

  await vi.waitFor(() => expect(total(container)).toContain("12"));
  expect(container.querySelectorAll("[data-testid='quote']").length).toBe(1);
});

// Host-context propagation is NOT tested here. The bridge reads it from
// `app.getHostContext()`, which only the transport populates, so calling the
// handler by hand would assert against a context that is permanently empty —
// green, and meaningless. The journey tier drives a real host and owns it.

test("shadow: true isolates the View from page styles", async () => {
  const leak = document.createElement("style");
  leak.textContent = "[data-testid='quote'] { color: rgb(255, 0, 0); }";
  document.head.appendChild(leak);

  const { container } = await mountView(createMcpView(Quote, { ...STYLED, shadow: true }));

  await vi.waitFor(() => expect(container.shadowRoot).not.toBeNull());
  const shadow = container.shadowRoot as ShadowRoot;
  await vi.waitFor(() => expect(total(shadow)).toContain("99"));

  // The page's rule does not cross the boundary; the View's own does.
  expect(getComputedStyle(quote(shadow) as HTMLElement).color).toBe("rgb(0, 128, 0)");

  leak.remove();
});
