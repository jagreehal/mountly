import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { typesIn } from "mountly-compose";
import { complete } from "../lab/strategies.mjs";
import { openChat } from "./chat.mjs";
import { serveHttp } from "./http.mjs";

/**
 * A whole conversation with a real model as the agent and real clicks in the
 * views. Run it before trying a ChatGPT or Claude release by hand.
 */
const model = process.env.MODEL ?? "deepseek-v4.1-flash";
const http = await serveHttp(0);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 740, height: 900 } });
const chat = await openChat(page, http.address().port);
const { name, description, inputSchema: parameters } = chat.tool;
const history = [];

/** Send a message, let the agent call the tool until a page shows, and check the page. */
async function say(text, expected) {
  console.log(`\n> ${text}`);
  history.push({ role: "user", content: text });
  for (let attempt = 0; attempt < 3; attempt++) {
    const { choices } = await complete({
      model,
      messages: history,
      tools: [{ type: "function", function: { name, description, parameters } }],
    });
    const { message } = choices[0];
    history.push(message);
    assert(message.tool_calls?.length, `no tool call: ${message.content}`);
    let shown;
    for (const call of message.tool_calls) {
      const result = await chat.call(JSON.parse(call.function.arguments));
      const { text: reply } = result.content[0];
      history.push({ role: "tool", tool_call_id: call.id, content: reply });
      console.log(`  ${reply}`);
      if (!result.isError) shown = result;
    }
    if (!shown) continue;
    const { spec } = shown.structuredContent;
    const missing = expected.filter((tag) => !typesIn(spec).includes(tag));
    assert.deepEqual(missing, [], "the page leaves out widgets it needs");
    return { spec, frame: await chat.show(shown) };
  }
  throw new Error("no valid page in three attempts");
}

/** Click, and wait for the message the view sends. */
async function click(frame, text) {
  const before = chat.messages.length;
  await frame.getByRole("button", { name: text }).first().click();
  for (let i = 0; i < 50 && chat.messages.length === before; i++) await page.waitForTimeout(100);
  assert.equal(chat.messages.length, before + 1, `${text} sends one message`);
  return chat.messages.at(-1);
}

try {
  const LIST = "billing-invoice-list";
  const DETAIL = "billing-invoice-detail";
  const SUPPORT = ["support-contact-card", "support-ticket-list"];
  const first = await say("Show me my invoices, just the list.", [LIST]);

  /** Open an invoice in the first page, with no message, then dispute a charge on it. */
  async function dispute(id) {
    await first.frame.getByRole("button", { name: id }).click();
    await first.frame.locator(DETAIL, { hasText: id }).waitFor();
    const { spec } = await say(await click(first.frame, "Dispute a charge"), [DETAIL, ...SUPPORT]);
    return Object.values(spec.elements).find((el) => el.type === DETAIL).props["invoice-id"];
  }
  assert.equal(await dispute("INV-0998"), "INV-0998");
  // Back to the first page: the answer builds on that one, not the latest.
  assert.equal(await dispute("INV-1042"), "INV-1042");
  assert.equal(chat.messages.length, 2, "opening an invoice sends no message");
  console.log("\nok");
} finally {
  const results = new URL("../lab/results/", import.meta.url);
  await mkdir(results, { recursive: true });
  await page.screenshot({ path: new URL("chat.png", results).pathname });
  await browser.close();
  await chat.close();
  http.close();
}
