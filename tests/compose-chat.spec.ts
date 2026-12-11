import { expect, test } from "@playwright/test";
import { story } from "executable-stories-playwright";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";

/** The ai-compose MCP server in a chat host, with the agent's replies written here. */
test.describe("Composed pages in an MCP chat", () => {
  let http: Server;
  let openChat: typeof import("../docs/examples/ai-compose/mcp/chat.mjs").openChat;
  test.beforeAll(async () => {
    // The example is ESM, and Playwright compiles static imports to `require`.
    ({ openChat } = await import("../docs/examples/ai-compose/mcp/chat.mjs"));
    const { serveHttp } = await import("../docs/examples/ai-compose/mcp/http.mjs");
    http = await serveHttp(0);
  });
  test.afterAll(() => void http.close());

  const el = (type: string, props = {}, rest = {}) => ({ type, props, children: [], ...rest });
  const list = el("billing-invoice-list", { "customer-id": "cus_ada" });
  const detail = el("billing-invoice-detail", { "invoice-id": "INV-0998" });

  test("shows each page, answers simple clicks in it, and sends the rest to the agent", async ({
    page,
  }, testInfo) => {
    test.setTimeout(45_000);
    story.init(testInfo);
    const chat = await openChat(page, (http.address() as AddressInfo).port);

    story.given("a page whose containers fill children and the default slot");
    const first = await chat.call({
      spec: {
        root: "page",
        elements: {
          page: el("ui-stack", {}, { slots: { default: ["case"] } }),
          case: el("cases-case-panel", { heading: "Invoices" }, { slots: { default: ["list"] } }),
          list,
        },
      },
    });
    const firstView = await chat.show(first);
    const second = await chat.call({
      spec: {
        root: "page",
        elements: { page: el("ui-stack", {}, { children: ["list", "detail"] }), list, detail },
      },
    });
    const secondView = await chat.show(second);
    await expect(secondView.getByText("Charged £2400 for a £1200 invoice.")).toBeVisible();

    story.when("the user opens an invoice, which the page answers itself");
    await firstView.getByRole("button", { name: /INV-0998/ }).click();
    await expect(firstView.getByText("Charged £2400 for a £1200 invoice.")).toBeVisible();
    await firstView.getByRole("button", { name: /INV-1042/ }).click();
    await expect(firstView.locator("billing-invoice-detail")).toContainText("INV-1042");
    expect(chat.messages).toEqual([]);

    story.when("the user disputes a charge in the newer page, then in the older one");
    await secondView.getByRole("button", { name: "Dispute a charge" }).click();
    await expect.poll(() => chat.messages.length).toBe(1);
    await firstView.getByRole("button", { name: "Dispute a charge" }).click();
    await expect.poll(() => chat.messages.length).toBe(2);

    story.then("each message is one readable line that names its page");
    const name = (result: { structuredContent: { page: string } }) => result.structuredContent.page;
    expect(chat.messages).toEqual([
      `Dispute a charge on INV-0998 (page ${name(second)})`,
      `Dispute a charge on INV-1042 (page ${name(first)}, after: Show invoice INV-1042)`,
    ]);
    expect(second.content[0].text).toContain(`Page ${name(second)} shows`);
    await chat.close();
  });

  test("serves built files only", async ({ request }) => {
    const origin = `http://localhost:${(http.address() as AddressInfo).port}`;
    expect((await request.get(`${origin}/teams/billing/dist/embed.js`)).status()).toBe(200);
    for (const path of [
      "/package.json",
      "/host/serve.mjs",
      "/teams/billing/dist/%2e%2e/vite.config.js",
    ])
      expect((await request.get(origin + path)).status()).toBe(404);
  });
});
