import { createServer } from "node:http";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { typesIn } from "mountly-compose";

/** Runs in the page: one new sandboxed frame per tool result, sized by the view. */
function addView({ html, result }) {
  const frame = document.body.appendChild(document.createElement("iframe"));
  frame.sandbox = "allow-scripts";
  frame.style.cssText = "display:block;width:700px;height:0;border:0";
  const send = (message) => frame.contentWindow.postMessage({ jsonrpc: "2.0", ...message }, "*");
  addEventListener("message", ({ source, data }) => {
    if (source !== frame.contentWindow) return;
    if (data.method === "ui/initialize") {
      const { protocolVersion } = data.params;
      const hostInfo = { name: "chat", version: "1.0.0" };
      send({
        id: data.id,
        result: { protocolVersion, hostInfo, hostCapabilities: {}, hostContext: {} },
      });
    } else if (data.method === "ui/notifications/initialized") {
      send({ method: "ui/notifications/tool-result", params: result });
    } else if (data.method === "ui/notifications/size-changed") {
      frame.style.height = `${data.params.height}px`;
    } else if (data.method === "ui/message") {
      send({ id: data.id, result: {} });
      globalThis.viewMessage(data.params.content[0].text);
    } else if (data.method === "notifications/message") {
      globalThis.viewLog(data.params.data);
    }
  });
  frame.srcdoc = html;
  // A chat follows its newest message, and browsers do not paint a frame out of view.
  new ResizeObserver(() => frame.scrollIntoView({ block: "end" })).observe(frame);
}

/**
 * A chat host in a Playwright page, set up the way web hosts run MCP Apps: the
 * view's CSP, a `null` origin, a frame that starts with no height, and a new
 * frame for each tool result. `show` fails unless every widget on the page it
 * was given is visible with something in it.
 */
export async function openChat(page, port) {
  const origin = `http://localhost:${port}`;
  const client = new Client({ name: "chat", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL("/mcp", origin)));
  const tool = (await client.listTools()).tools.find((t) => t.name === "show_page");
  const [view] = (await client.readResource({ uri: tool._meta.ui.resourceUri })).contents;
  const { resourceDomains, connectDomains } = view._meta.ui.csp;
  const csp = `default-src 'none'; script-src 'unsafe-inline' ${resourceDomains.join(" ")}; style-src 'unsafe-inline' ${resourceDomains.join(" ")}; connect-src ${connectDomains.join(" ")}`;
  const html = view.text.replace(
    "<head>",
    `<head><meta http-equiv="Content-Security-Policy" content="${csp}">`,
  );

  const messages = [];
  const problems = [];
  let views = 0;
  page.on("requestfailed", (r) => problems.push(`${r.url()}: ${r.failure()?.errorText}`));
  page.on("pageerror", (error) => problems.push(error.message));
  await page.exposeFunction("viewMessage", (text) => void messages.push(text));
  await page.exposeFunction("viewLog", (text) => void problems.push(text));
  // A real server: Chrome lets a page reach localhost files only from localhost.
  const host = createServer((_, res) => {
    res.writeHead(200, { "content-type": "text/html" });
    res.end("<!doctype html><body></body>");
  });
  await new Promise((resolve) => host.listen(0, "127.0.0.1", resolve));
  await page.goto(`http://localhost:${host.address().port}`);

  return {
    tool,
    /** What the views asked the agent, oldest first. */
    messages,
    call: (args) => client.callTool({ name: "show_page", arguments: args }),
    /** Put a tool result on screen. Resolves to its frame, once its widgets are visible. */
    async show(result) {
      await page.evaluate(addView, { html, result });
      const frame = page.frameLocator("iframe").nth(views++);
      for (const tag of typesIn(result.structuredContent.spec)) {
        if (tag.startsWith("ui-")) continue;
        try {
          await frame
            .locator(`${tag} :visible:text-matches("\\\\S")`)
            .first()
            .waitFor({ timeout: 10_000 });
        } catch {
          throw new Error(
            [`<${tag}> passed validation and did not appear`, ...problems].join("\n"),
          );
        }
      }
      if (problems.length) throw new Error(problems.join("\n"));
      return frame;
    },
    async close() {
      host.close();
      await client.close();
    },
  };
}
