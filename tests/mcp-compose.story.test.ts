import { story } from "executable-stories-vitest";
import { describe, expect, it } from "vite-plus/test";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  createCatalog,
  DEFAULT_LAYOUT,
  elementsFromCem,
} from "../packages/mountly-compose/src/index";
import { composeViewHtml, registerComposeApp } from "../packages/mcp-apps/src/compose/index";

const CEM = {
  modules: [
    {
      declarations: [
        {
          customElement: true,
          tagName: "billing-invoice-list",
          description: "A customer's invoices.",
          attributes: [
            { name: "customer-id", type: { text: "string" }, schema: { type: "string" } },
            {
              name: "limit",
              type: { text: "number" },
              schema: { type: "number", minimum: 1, maximum: 20 },
            },
          ],
          events: [{ name: "pick-invoice", description: "Detail: { invoiceId }." }],
        },
      ],
    },
  ],
};

const IMPORTS = {
  "mountly-compose": "https://cdn.acme.test/mountly-compose.js",
  "@modelcontextprotocol/ext-apps": "https://cdn.acme.test/ext-apps.js",
  react: "https://esm.test/react.js",
};

async function connect() {
  const packageRequire = createRequire(join(process.cwd(), "packages/mcp-apps/package.json"));
  const sdk = (path: string) => pathToFileURL(packageRequire.resolve(path)).href;
  const [{ McpServer }, { Client }, { InMemoryTransport }] = await Promise.all([
    import(sdk("@modelcontextprotocol/sdk/server/mcp.js")),
    import(sdk("@modelcontextprotocol/sdk/client/index.js")),
    import(sdk("@modelcontextprotocol/sdk/inMemory.js")),
  ]);
  const { EXTENSION_ID, RESOURCE_MIME_TYPE } =
    await import("../packages/mcp-apps/src/server/index");
  const server = new McpServer(
    { name: "compose", version: "1.0.0" },
    { capabilities: { resources: {}, tools: {} } },
  );
  const catalog = createCatalog(
    [...DEFAULT_LAYOUT, ...elementsFromCem(CEM, "billing", "https://billing.acme.test/embed.js")],
    {
      actions: {
        "show-invoice": {
          description: "Show that invoice.",
          label: "Show invoice {invoiceId}",
          on: ["billing-invoice-list:pick-invoice"],
          params: ["invoiceId"],
        },
      },
    },
  );
  registerComposeApp(server, {
    catalog,
    imports: IMPORTS,
    instructions: "Fill customer ids from the conversation.",
  });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: "host", version: "1.0.0" }, {
    capabilities: { extensions: { [EXTENSION_ID]: { mimeTypes: [RESOURCE_MIME_TYPE] } } },
  } as never);
  await client.connect(clientTransport);
  return { client, server };
}

describe("A page composed by the agent, shown in an MCP host", () => {
  it("offers the agent the catalog as the tool's description", async ({ task }) => {
    story.init(task);
    const { client, server } = await connect();

    const { tools } = await client.listTools();
    const tool = tools.find((t: { name: string }) => t.name === "show_page");
    story.then("the agent reads every component, its attributes and the actions");
    expect(tool.description).toContain("billing-invoice-list — A customer's invoices.");
    expect(tool.description).toContain("limit: number");
    expect(tool.description).toContain("Fill customer ids from the conversation.");
    expect(tool.description).toContain("- show-invoice — Show that invoice.");
    expect(tool.description).toContain('"Show invoice {invoiceId}" is the action show-invoice.');
    expect(tool._meta.ui.resourceUri).toBe("ui://mountly/compose.html");
    expect(tool.annotations).toEqual({
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    });

    story.then("the view is allowed to load exactly the teams' and runtime origins");
    const resource = await client.readResource({ uri: "ui://mountly/compose.html" });
    const csp = resource.contents[0]._meta.ui.csp;
    expect(csp.resourceDomains.sort()).toEqual([
      "https://billing.acme.test",
      "https://cdn.acme.test",
      "https://esm.test",
    ]);
    expect(resource.contents[0].text).toContain('"mountly-compose":"https://cdn.acme.test');

    await client.close();
    await server.close();
  });

  it("validates the page, fixes its structure, and hands the rest back", async ({ task }) => {
    story.init(task);
    const { client, server } = await connect();
    const show = (element: object, children = ["list"]) =>
      client.callTool({
        name: "show_page",
        arguments: {
          spec: {
            root: "page",
            elements: { page: { type: "ui-stack", props: {}, children }, list: element },
          },
        },
      });
    const list = (props: object) => ({ type: "billing-invoice-list", props, children: [] });

    story.then("a valid page reaches the view with the elements and actions to render it");
    const ok = await show(list({ "customer-id": "c1" }));
    expect(ok.isError).toBeFalsy();
    expect(ok.content[0].text).toMatch(/^Page \w{6} shows billing-invoice-list\.$/);
    expect(ok.structuredContent.spec.elements.list.type).toBe("billing-invoice-list");
    expect(ok.structuredContent.elements.map((el: { tag: string }) => el.tag)).toEqual([
      "ui-stack",
      "ui-grid",
      "ui-note",
      "billing-invoice-list",
    ]);
    expect(Object.keys(ok.structuredContent.actions)).toEqual(["show-invoice"]);

    story.then("the agent hears only about widgets on the page");
    const detached = await show(list({ "customer-id": "c1" }), []);
    expect(detached.content[0].text).toMatch(/shows host layout only\.$/);

    story.then("a widget needs no empty children");
    const { children: _, ...childless } = list({ "customer-id": "c1" });
    expect((await show(childless)).isError).toBeFalsy();

    story.then("a child that does not exist is dropped");
    const fixed = await show(list({ "customer-id": "c1" }), ["list", "gone"]);
    expect(fixed.structuredContent.spec.elements.page.children).toEqual(["list"]);

    story.then("anything else is an error the agent can act on");
    const range = await show(list({ "customer-id": "c1", limit: 99 }));
    expect(range.isError).toBe(true);
    expect(range.content[0].text).toContain("elements/list/props/limit");
    const bad = await client.callTool({ name: "show_page", arguments: { spec: "div" } });
    expect(bad.isError).toBe(true);
    for (const [broken, where] of [
      [null, "elements/list"],
      [{ ...list({}), children: "x" }, "elements/list/children"],
      [{ ...list({}), repeat: null }, "elements/list/repeat"],
    ] as const) {
      const result = await show(broken as never);
      expect(result.isError).toBe(true);
      expect(result.content[0].text).toContain(where);
    }

    await client.close();
    await server.close();
  });

  it("escapes what it writes into the view", ({ task }) => {
    story.init(task);

    const html = composeViewHtml({
      imports: { x: "https://a.test/</script><script>alert(1)</script>" },
      styles: "main{} </style><script>alert(2)</script>",
      title: "<b>Page</b>",
    });
    expect(html).not.toContain("</script><script>alert(1)");
    expect(html).not.toContain("</style><script>");
    expect(html).toContain("<title>b>Page/b></title>");
  });
});
