// @vitest-environment jsdom
import { story } from "executable-stories-vitest";
import { defineCatalog } from "@json-render/core";
import { schema } from "@json-render/react/schema";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { z } from "zod";
import {
  componentDefinitions,
  createCatalog,
  DEFAULT_LAYOUT,
  elementsFromCem,
  loadCatalog,
  type Spec,
  typesIn,
} from "../packages/mountly-compose/src/index";
import { connectView, mountPage } from "../packages/mountly-compose/src/react";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** What the embed build writes for two teams. */
const BILLING_CEM = {
  modules: [
    {
      declarations: [
        {
          customElement: true,
          tagName: "billing-invoice-list",
          description: "A customer's invoices.",
          attributes: [
            {
              name: "customer-id",
              type: { text: "string" },
              description: "Customer id.",
              required: true,
            },
            { name: "status", type: { text: '"paid" | "overdue" | "all"' } },
            {
              name: "limit",
              type: { text: "number" },
              schema: { type: "number", minimum: 1, maximum: 20 },
            },
            {
              name: "filter",
              type: { text: "{ year: number }" },
              schema: { type: "object", properties: { year: { type: "number" } } },
            },
          ],
          events: [{ name: "pick-invoice", description: "Detail: `{ invoiceId }`." }],
        },
        {
          customElement: true,
          tagName: "billing-invoice-detail",
          description: "One invoice.",
          attributes: [{ name: "invoice-id", type: { text: "string" }, required: true }],
        },
      ],
    },
  ],
};
const CASES_CEM = {
  modules: [
    {
      declarations: [
        {
          customElement: true,
          tagName: "cases-panel",
          description: "Groups widgets.",
          slots: [
            { name: "", description: "The widgets." },
            { name: "actions", description: "What to do next." },
          ],
        },
      ],
    },
  ],
};

const ELEMENTS = [
  ...DEFAULT_LAYOUT,
  ...elementsFromCem(BILLING_CEM, "billing", "https://cdn.test/billing/embed.js"),
  ...elementsFromCem(CASES_CEM, "cases", "https://cdn.test/cases/embed.js"),
];
const ACTIONS = {
  "show-invoice": {
    description: "Show that invoice.",
    label: "Show invoice {invoiceId}",
    on: ["billing-invoice-list:pick-invoice"],
    params: ["invoiceId"],
    show: ["billing-invoice-detail"],
  },
};
const catalog = () => createCatalog(ELEMENTS, { actions: ACTIONS });

/** A column holding these elements, in order. */
const column = (elements: Record<string, Partial<Spec["elements"][string]>>): Spec => ({
  root: "page",
  elements: {
    page: { type: "ui-stack", props: {}, children: Object.keys(elements) },
    ...Object.fromEntries(
      Object.entries(elements).map(([key, el]) => [key, { props: {}, children: [], ...el }]),
    ),
  } as Spec["elements"],
});
const LIST = { type: "billing-invoice-list", props: { "customer-id": "cus_1" } };

let target: HTMLElement;
beforeEach(() => {
  target = document.body.appendChild(document.createElement("main"));
});
afterEach(() => {
  document.head.replaceChildren();
  target.remove();
});
const pick = (invoiceId: string) =>
  act(async () => {
    target
      .querySelector("billing-invoice-list")!
      .dispatchEvent(
        new CustomEvent("pick-invoice", { detail: { invoiceId, secret: 1 }, bubbles: true }),
      );
  });

describe("A json-render catalog read from teams' custom-elements.json", () => {
  it("loads every team the registry names, resolving paths against it", async ({ task }) => {
    story.init(task);
    const files: Record<string, string> = {
      "https://host.test/registry.json": JSON.stringify({
        teams: [{ id: "billing", embed: "billing/embed.js", elements: "billing/cem.json" }],
      }),
      "https://host.test/billing/cem.json": JSON.stringify(BILLING_CEM),
    };
    const loaded = await loadCatalog("https://host.test/registry.json", {
      read: async (url) => files[url.href]!,
    });

    const invoices = loaded.elements.find((el) => el.tag === "billing-invoice-list")!;
    expect(invoices.embed).toBe("https://host.test/billing/embed.js");
    expect(loaded.elements.map((el) => el.tag)).toContain("ui-stack");
  });

  it("is an ordinary json-render catalog, and its components mix with others", ({ task }) => {
    story.init(task);
    expect(catalog().jsonRender.prompt()).toContain("billing-invoice-list");

    story.then("a host can spread the teams' components next to its own");
    const mixed = defineCatalog(schema, {
      components: {
        Card: { props: z.object({ title: z.string() }), description: "A card." },
        ...componentDefinitions(ELEMENTS),
      },
      actions: {},
    });
    const spec = column({ card: { type: "Card", props: { title: "Hi" } }, list: LIST });
    expect(mixed.validate(spec).success).toBe(true);
  });

  it("gives a model a short prompt and a schema of literal props", ({ task }) => {
    story.init(task);
    const c = catalog();
    expect(c.prompt()).toContain("billing-invoice-list — A customer's invoices.");
    expect(c.prompt()).toContain("customer-id: string (required) — Customer id.");
    expect(c.prompt()).toContain('status: "paid" | "overdue" | "all"');
    expect(c.prompt()).toContain("cases-panel (children — The widgets.; slot actions — What");
    expect(c.menu().split("\n")[0]).toBe("billing-invoice-list — A customer's invoices.");

    const variants = (c.jsonSchema() as any).properties.elements.additionalProperties.anyOf;
    const list = variants.find((v: any) => v.properties.type.const === "billing-invoice-list");
    expect(list.properties.props.properties.status.enum).toEqual(["paid", "overdue", "all"]);
    expect(list.properties.props.required).toEqual(["customer-id"]);
    expect(list.properties.children.maxItems).toBe(0);
  });

  it("rejects anything the catalog does not allow", ({ task }) => {
    story.init(task);
    const errors = (spec: unknown) => catalog().validate(spec).join("\n");

    expect(errors(column({ list: LIST }))).toBe("");
    story.then("a required prop may come from state, but may not be missing");
    const bound = { ...LIST, props: { "customer-id": { $state: "/id" } } };
    expect(errors(column({ list: bound }))).toBe("");
    expect(errors(column({ list: { ...LIST, props: {} } }))).toContain(
      "elements/list/props/customer-id",
    );

    story.then("each mistake a model makes is named with its place");
    const props = (extra: object) =>
      column({ list: { ...LIST, props: { ...LIST.props, ...extra } } });
    expect(errors(props({ status: "late" }))).toContain("elements/list/props/status");
    expect(errors(props({ limit: 99 }))).toContain("elements/list/props/limit");
    expect(errors(props({ colour: "red" }))).toContain("colour");
    expect(errors(column({ x: { type: "script" } }))).toContain("elements/x/type");
    expect(errors("text")).not.toBe("");
    expect(errors(undefined)).not.toBe("");
    expect(errors(column({ list: { ...LIST, children: ["gone"] } }))).toContain('"gone"');
    expect(errors(column({ note: LIST, list: { ...LIST, children: ["note"] } }))).toContain(
      "billing-invoice-list has no default slot",
    );
    expect(
      errors(column({ list: LIST, panel: { type: "cases-panel", slots: { footer: ["list"] } } })),
    ).toContain("footer");

    story.then("an element may not contain itself, directly or through children and slots");
    const stack = (children: string[]) => ({ type: "ui-stack", props: {}, children });
    expect(errors({ root: "a", elements: { a: stack(["a"]) } })).toContain("a → a");
    const loop = {
      a: stack(["b"]),
      b: { type: "cases-panel", props: {}, children: [], slots: { actions: ["a"] } },
    };
    expect(errors({ root: "a", elements: loop })).toContain("a → b → a");
    const shared = { ...LIST, children: [] };
    expect(
      errors({
        root: "a",
        elements: { a: stack(["b", "c"]), b: stack(["s"]), c: stack(["s"]), s: shared },
      }),
    ).toBe("");

    story.then("a widget the turn requires is reported when it is missing");
    const missing = (spec: Spec) => catalog().validate(spec, { require: [LIST.type] });
    const message = "spec: missing billing-invoice-list";
    expect(missing(column({}))).toEqual([message]);

    story.then("being in the map is not enough: it has to be reachable from the root");
    const list = { ...LIST, children: [] };
    expect(missing({ root: "a", elements: { a: stack([]), list } })).toEqual([message]);
    const panel = { type: "cases-panel", props: {}, children: [], slots: { actions: ["list"] } };
    expect(missing({ root: "a", elements: { a: stack(["b"]), b: panel, list } })).toEqual([]);
  });

  it("refuses an action that could never fire", ({ task }) => {
    story.init(task);
    const withAction = (action: object) => () =>
      createCatalog(ELEMENTS, { actions: { x: { description: "", on: [], ...action } } });
    expect(withAction({ on: ["billing-invoice-list:nope"] })).toThrow(/declares "nope"/);
    expect(withAction({ show: ["nope-tag"] })).toThrow(/unknown tag <nope-tag>/);
    expect(withAction({ label: "Show {id}" })).toThrow(/label needs param "id"/);
  });
});

describe("Turns that edit the page instead of starting over", () => {
  it("sends the page and the action, from a catalog scoped to it", ({ task }) => {
    story.init(task);
    const c = catalog();
    const action = c.action({
      name: "pick-invoice",
      tag: "billing-invoice-list",
      detail: { invoiceId: "INV-1", secret: 1 },
    })!;
    story.then("only the declared params pass through");
    expect(action).toEqual({ name: "show-invoice", params: { invoiceId: "INV-1" } });
    expect(c.action({ name: "other", tag: "billing-invoice-list" })).toBeUndefined();

    const current = column({ list: LIST });
    const turn = c.turn({ current, action, request: "Go." });
    expect(turn).toContain(JSON.stringify(current));
    expect(turn).toContain('The user chose "show-invoice" with {"invoiceId":"INV-1"}');
    expect(turn).toContain("The page must include billing-invoice-detail.");
    expect(turn).toContain("Request: Go.");

    story.then("the model gets no free text, so it cannot report an outcome");
    expect(c.forAction(action, current).elements.map((el) => el.tag)).toEqual([
      "ui-stack",
      "ui-grid",
      "billing-invoice-list",
      "billing-invoice-detail",
    ]);
    expect(c.narrow([]).elements.map((el) => el.tag)).toEqual(["ui-stack", "ui-grid", "ui-note"]);
  });
});

describe("Rendering", () => {
  it("writes attributes and loads each team's code once", async ({ task }) => {
    story.init(task);
    const props = { "customer-id": "cus_1", limit: 5, filter: { year: 2026 } };
    await act(async () => {
      mountPage(
        column({
          note: { type: "ui-note", props: { text: "<b>hi</b>" } },
          a: { ...LIST, props },
          b: LIST,
        }),
        target,
        catalog(),
      );
    });
    const list = target.querySelector("billing-invoice-list")!;
    expect(list.getAttribute("customer-id")).toBe("cus_1");
    expect(list.getAttribute("limit")).toBe("5");
    expect(list.getAttribute("filter")).toBe('{"year":2026}');
    expect(target.querySelector("ui-note")!.textContent).toBe("<b>hi</b>");
    expect([...document.scripts].map((s) => s.src)).toEqual(["https://cdn.test/billing/embed.js"]);
  });

  it("refuses an invalid spec, leaving the page as it was", async ({ task }) => {
    story.init(task);
    const bad = column({ x: { type: "script" } });
    expect(() => mountPage(bad, target, catalog())).toThrow(/invalid spec/);
    expect(target.childNodes).toHaveLength(0);
  });

  it("connects one team's event to another widget from the spec alone", async ({ task }) => {
    story.init(task);
    const spec = column({
      list: {
        type: "billing-invoice-list",
        props: { "customer-id": { $state: "/customerId" } },
        on: {
          "pick-invoice": {
            action: "setState",
            params: { statePath: "/invoiceId", value: { $state: "/event/invoiceId" } },
          },
        },
      },
      detail: {
        type: "billing-invoice-detail",
        props: { "invoice-id": { $state: "/invoiceId" } },
        visible: { $state: "/invoiceId" },
      },
    });
    const taken: unknown[] = [];
    let page!: ReturnType<typeof mountPage>;
    await act(async () => {
      page = mountPage(spec, target, catalog(), {
        state: { customerId: "cus_9" },
        onAction: (...args) => taken.push(args),
      });
    });
    const list = target.querySelector("billing-invoice-list")!;
    expect(list.getAttribute("customer-id")).toBe("cus_9");
    expect(target.querySelector("billing-invoice-detail")).toBeNull();

    await pick("INV-1");
    await pick("INV-2");
    expect(target.querySelector("billing-invoice-detail")!.getAttribute("invoice-id")).toBe(
      "INV-2",
    );
    expect(target.querySelector("billing-invoice-list")).toBe(list);
    story.then("the host hears the action it named, too");
    expect(taken[0]).toEqual(["show-invoice", { invoiceId: "INV-1" }]);
    story.then("the page reports its live state, leaving out what the host supplied");
    expect(page.spec()).toEqual({ ...spec, state: { invoiceId: "INV-2" } });
  });

  it("gives each event's bindings that event's payload, however late they run", async ({
    task,
  }) => {
    story.init(task);
    const id = { $state: "/event/invoiceId" };
    const c = createCatalog(ELEMENTS, {
      actions: Object.fromEntries(
        ["wait", "log", "open"].map((name) => [name, { description: "", on: [] }]),
      ),
    });
    const spec = column({
      list: {
        ...LIST,
        on: {
          "pick-invoice": [
            { action: "setState", params: { statePath: "/first", value: id } },
            { action: "wait", onSuccess: { action: "log", params: { id } } },
            {
              action: "open",
              params: { id, first: { $state: "/first" } },
              confirm: { title: "Open", message: "Open ${/event/invoiceId}?" },
            },
          ],
        },
      },
      other: LIST,
    });
    const taken: unknown[] = [];
    await act(async () => {
      mountPage(spec, target, c, { onAction: (...args) => taken.push(args) });
    });

    story.when("another widget fires while the first one's bindings are still running");
    await act(async () => {
      const [list, other] = target.querySelectorAll("billing-invoice-list");
      const fire = (from: Element, invoiceId: string) =>
        from.dispatchEvent(new CustomEvent("pick-invoice", { detail: { invoiceId } }));
      fire(list!, "INV-1");
      fire(other!, "INV-2");
    });

    story.then("the follow-up step, the question and the action all name the first invoice");
    expect(taken).toContainEqual(["log", { id: "INV-1" }]);
    expect(target.textContent).toContain("Open INV-1?");
    const confirm = [...target.querySelectorAll("button")].at(-1)!;
    await act(async () => confirm.click());
    expect(taken.at(-1)).toEqual(["open", { id: "INV-1", first: "INV-1" }]);
  });

  it("shows every widget of a page it accepts", async ({ task }) => {
    story.init(task);
    const detail = { type: "billing-invoice-detail", props: { "invoice-id": "INV-1" } };
    const box = (type: string, rest: object) => {
      const spec = column({ box: { type, ...rest }, list: LIST, detail });
      spec.elements.page!.children = ["box"];
      return spec;
    };
    const both = ["list", "detail"];
    const pages = {
      "stack, children": box("ui-stack", { children: both }),
      "stack, default slot": box("ui-stack", { slots: { default: both } }),
      "grid, one of each": box("ui-grid", { children: ["list"], slots: { default: ["detail"] } }),
      "panel, children": box("cases-panel", { children: both }),
      "panel, default slot": box("cases-panel", { slots: { default: both } }),
      "panel, named slot": box("cases-panel", {
        children: ["list"],
        slots: { actions: ["detail"] },
      }),
    };
    for (const [name, spec] of Object.entries(pages)) {
      expect(catalog().validate(spec), name).toEqual([]);
      const at = target.appendChild(document.createElement("div"));
      await act(async () => void mountPage(spec, at, catalog()));
      const missing = typesIn(spec).filter((tag) => !at.querySelector(tag));
      expect(missing, name).toEqual([]);
    }
  });

  it("checks a repeat against the state the page has, not only the spec's", async ({ task }) => {
    story.init(task);
    const { page: root, ...rest } = column({
      rows: { type: "ui-stack", repeat: { statePath: "/rows" }, children: ["detail"] },
      detail: { type: "billing-invoice-detail", props: { "invoice-id": { $item: "id" } } },
    }).elements;
    const spec = (state: Spec["state"]): Spec => ({
      root: "page",
      elements: { page: { ...root!, children: ["rows"] }, ...rest },
      state,
    });
    let page!: ReturnType<typeof mountPage>;
    await act(async () => {
      page = mountPage(spec({ tab: "a" }), target, catalog(), {
        state: { rows: [{ id: "1" }, { id: "2" }] },
      });
    });
    expect(target.querySelectorAll("billing-invoice-detail")).toHaveLength(2);
    story.then("the page's own report of itself is a valid update");
    await act(async () => page.update(page.spec()));
    await act(async () => page.update(spec({ tab: "b" })));
    expect(target.querySelectorAll("billing-invoice-detail")).toHaveLength(2);
    expect(page.spec().state).toEqual({ tab: "b" });
    story.then("a path with no array is refused");
    expect(() => mountPage(spec({ tab: "a" }), target, catalog())).toThrow(/no value there/);
  });

  it("takes the host's action once, and only when the spec's bindings finish", async ({ task }) => {
    story.init(task);
    const show = { action: "show-invoice", params: { invoiceId: { $state: "/event/invoiceId" } } };
    const confirm = { title: "Show", message: "Show it?" };
    const taken: unknown[] = [];
    const mount = (on: object) =>
      act(async () =>
        mountPage(
          column({ list: { ...LIST, on: { "pick-invoice": on } } as never }),
          target,
          catalog(),
          {
            onAction: (...args) => taken.push(args),
          },
        ),
      );

    story.when("the spec binds the action the catalog maps, and asks first");
    const page = await mount({ ...show, confirm });
    const press = (label: string) =>
      act(async () =>
        [...target.querySelectorAll("button")].find((b) => b.textContent === label)!.click(),
      );
    await pick("INV-1");
    await press("Cancel");
    expect(taken).toEqual([]);
    await pick("INV-1");
    await press("Confirm");
    expect(taken).toEqual([["show-invoice", { invoiceId: "INV-1" }]]);
    await act(async () => page.unmount());

    story.when("the widget fires a bare value");
    await mount({ action: "setState", params: { statePath: "/id", value: { $state: "/event" } } });
    await act(async () => {
      target
        .querySelector("billing-invoice-list")!
        .dispatchEvent(new CustomEvent("pick-invoice", { detail: "INV-2" }));
    });
    expect(taken[1]).toEqual(["show-invoice", {}]);
  });

  it("cancels an event when any of its bindings asks to", async ({ task }) => {
    story.init(task);
    const set = (preventDefault?: boolean) => ({
      action: "setState",
      params: { statePath: "/picked", value: true },
      ...(preventDefault ? { preventDefault } : {}),
    });
    await act(async () => {
      mountPage(
        column({
          list: { ...LIST, on: { "pick-invoice": [set(), set(true)] } },
          other: { ...LIST, on: { "pick-invoice": set() } },
        }),
        target,
        catalog(),
      );
    });
    const [list, other] = target.querySelectorAll("billing-invoice-list");
    const fire = (from: Element) =>
      from.dispatchEvent(new CustomEvent("pick-invoice", { cancelable: true }));
    await act(async () => {
      story.then("the widget sees it as soon as dispatch returns");
      expect(fire(list!)).toBe(false);
      expect(fire(other!)).toBe(true);
    });
  });

  it("keeps widgets mounted across updates, even in a container that moves its slots", async ({
    task,
  }) => {
    story.init(task);
    const panel = (children: string[], elements: object): Spec => ({
      root: "panel",
      elements: {
        panel: { type: "cases-panel", props: {}, children, slots: { actions: ["note"] } },
        note: { type: "ui-note", props: { text: "Call us" }, children: [] },
        ...elements,
      } as Spec["elements"],
    });
    const list = { ...LIST, children: [] };
    let page!: ReturnType<typeof mountPage>;
    await act(async () => {
      page = mountPage(panel(["list"], { list }), target, catalog());
    });
    const before = target.querySelector("billing-invoice-list")!;

    story.given("the team's element moved its slotted children into its own root");
    const host = target.querySelector("cases-panel")!;
    const root = document.createElement("div");
    root.append(...host.children);
    host.append(root);
    expect(target.querySelector("[slot=actions] ui-note")!.textContent).toBe("Call us");

    const detail = {
      type: "billing-invoice-detail",
      props: { "invoice-id": "INV-1" },
      children: [],
    };
    await act(async () => page.update(panel(["detail", "list"], { list, detail })));
    story.then("an insert before it lands in the slot, and the widget is the same node");
    expect(target.querySelector("billing-invoice-list")).toBe(before);
    expect(before.previousElementSibling!.tagName).toBe("BILLING-INVOICE-DETAIL");

    await act(async () => page.update(panel(["detail"], { detail })));
    expect(target.querySelector("billing-invoice-list")).toBeNull();
  });
});

describe("Actions the page answers itself", () => {
  const inPage = (action = {}) =>
    createCatalog(ELEMENTS, {
      actions: { "show-invoice": { ...ACTIONS["show-invoice"], inPage: true, ...action } },
    });
  const DETAIL = { type: "billing-invoice-detail", props: { "invoice-id": "INV-9" } };
  const shown = () =>
    [...target.querySelectorAll("billing-invoice-detail")].map((el) =>
      el.getAttribute("invoice-id"),
    );

  it("adds the widget beside the one clicked, then updates it in place", async ({ task }) => {
    story.init(task);
    const asked: unknown[] = [];
    const spec = column({
      panel: { type: "cases-panel", slots: { actions: ["list"] } },
      list: LIST,
      note: { type: "ui-note", props: { text: "Pick one." } },
    });
    spec.elements.page!.children = ["panel", "note"];
    let page!: ReturnType<typeof mountPage>;
    await act(async () => {
      page = mountPage(spec, target, inPage(), { onAction: (...args) => asked.push(args) });
    });

    await pick("INV-1");
    const detail = target.querySelector('[slot="actions"] > billing-invoice-detail');
    expect(shown()).toEqual(["INV-1"]);
    await pick("INV-2");
    expect(shown()).toEqual(["INV-2"]);
    expect(target.querySelector("billing-invoice-detail")).toBe(detail);
    expect(asked).toEqual([]);

    story.then("the page reports what it added, as a spec a model can edit");
    expect(page.opened()).toEqual([{ name: "show-invoice", params: { invoiceId: "INV-2" } }]);
    expect(page.spec().elements["show-invoice-billing-invoice-detail"]).toMatchObject({
      type: "billing-invoice-detail",
      props: { "invoice-id": "INV-2" },
    });

    story.then("a new page starts without it");
    await act(async () => page.update(spec));
    expect(shown()).toEqual([]);
    expect(page.opened()).toEqual([]);
  });

  it("leaves to the host what it cannot place or fill", async ({ task }) => {
    story.init(task);
    const asked: unknown[] = [];
    const tryOn = async (spec: Spec, detail: unknown = { invoiceId: "INV-1" }) => {
      const at = target.appendChild(document.createElement("div"));
      await act(
        async () => void mountPage(spec, at, inPage(), { onAction: (name) => asked.push(name) }),
      );
      await act(async () => {
        at.querySelector("billing-invoice-list")!.dispatchEvent(
          new CustomEvent("pick-invoice", { detail }),
        );
      });
      const answered = asked.splice(0);
      const details = shown();
      target.replaceChildren();
      return [answered, details];
    };
    story.then("the model placed one, and may have built the page around it");
    expect(await tryOn(column({ list: LIST, detail: DETAIL }))).toEqual([
      ["show-invoice"],
      ["INV-9"],
    ]);
    story.then("the event has no invoice id");
    expect(await tryOn(column({ list: LIST }), "INV-1")).toEqual([["show-invoice"], []]);
    story.then("the list is the whole page, so there is nowhere beside it");
    const alone = { root: "list", elements: { list: { ...LIST, children: [] } } };
    expect(await tryOn(alone)).toEqual([["show-invoice"], []]);

    story.then("the list shows more than once, so the widget would too");
    const box = (rest: object) =>
      ({ type: "ui-stack", props: {}, ...rest }) as Spec["elements"][string];
    const item = { type: "ui-stack", children: ["list"] };
    const repeated = column({ rows: {}, item, list: LIST });
    repeated.elements.page!.children = ["rows"];
    repeated.elements.rows = box({ repeat: { statePath: "/rows" }, children: ["item"] });
    expect(await tryOn({ ...repeated, state: { rows: [1, 2] } })).toEqual([["show-invoice"], []]);
    const twice = column({ a: item, b: item, list: LIST });
    twice.elements.page!.children = ["a", "b"];
    expect(await tryOn(twice)).toEqual([["show-invoice"], []]);

    story.then("an action that could never fill its widget is refused up front");
    expect(() => inPage({ params: [] })).toThrow(/no param fills <billing-invoice-detail>/);
    expect(() => inPage({ show: [] })).toThrow(/needs a tag to show/);
  });

  it("follows the user from one list to another", async ({ task }) => {
    story.init(task);
    const asked: unknown[] = [];
    const other = {
      ...LIST,
      on: {
        "pick-invoice": {
          action: "show-invoice",
          params: { invoiceId: { $state: "/event/invoiceId" } },
        },
      },
    };
    const spec = column({
      a: { type: "ui-stack", children: ["list"] },
      b: { type: "ui-stack", children: ["other"] },
      list: LIST,
      other,
    });
    spec.elements.page!.children = ["a", "b"];
    let page!: ReturnType<typeof mountPage>;
    await act(async () => {
      page = mountPage(spec, target, inPage(), { onAction: (...args) => asked.push(args) });
    });
    const lists = [...target.querySelectorAll("billing-invoice-list")];
    for (const at of [1, 0, 1]) {
      await act(async () => {
        lists[at]!.dispatchEvent(
          new CustomEvent("pick-invoice", { detail: { invoiceId: `INV-${at}` } }),
        );
      });
      expect(shown()).toEqual([`INV-${at}`]);
      expect(lists[at]!.nextElementSibling?.tagName).toBe("BILLING-INVOICE-DETAIL");
    }
    story.then("the host never sees how the page tracks the click");
    expect(asked).toEqual([]);
    expect(page.opened()).toEqual([{ name: "show-invoice", params: { invoiceId: "INV-1" } }]);
    expect(JSON.stringify(page.spec())).not.toContain("~from");
  });

  it("stays out of the way when the spec handles the event", async ({ task }) => {
    story.init(task);
    const set = {
      action: "setState",
      params: { statePath: "/id", value: { $state: "/event/invoiceId" } },
    };
    const bound = { ...LIST, on: { "pick-invoice": set } };
    await act(async () => void mountPage(column({ list: bound }), target, inPage()));
    await pick("INV-1");
    expect(shown()).toEqual([]);
  });
});

describe("Inside an MCP Apps view", () => {
  const payload = (spec: Spec, page = "p1") => ({
    structuredContent: { page, spec, elements: ELEMENTS, actions: ACTIONS },
  });
  /** Stands in for `@modelcontextprotocol/ext-apps`'s `App`. */
  const fakeApp = () => {
    const sent: string[] = [];
    const logged: string[] = [];
    const app = {
      ontoolresult: undefined as ((params: { structuredContent?: unknown }) => void) | undefined,
      sendMessage: (message: { content: Array<{ text: string }> }) =>
        sent.push(message.content[0]!.text),
      sendLog: ({ data }: { data: string }) => logged.push(data),
    };
    return { app, sent, logged };
  };

  it("renders each tool result, and sends an action back as the agent's next turn", async ({
    task,
  }) => {
    story.init(task);
    const { app, sent } = fakeApp();
    connectView(app, target);
    await act(async () => app.ontoolresult!(payload(column({ list: LIST }))));
    const list = target.querySelector("billing-invoice-list")!;

    await pick("INV-1");
    expect(sent).toEqual(["Show invoice INV-1 (page p1)"]);

    story.then("the next result updates the same widgets, and its page is the one named");
    const next = { ...LIST, props: { "customer-id": "cus_2" } };
    await act(async () => app.ontoolresult!(payload(column({ list: next }), "p2")));
    expect(target.querySelector("billing-invoice-list")).toBe(list);
    await pick("INV-2");
    expect(sent).toHaveLength(2);
    expect(sent[1]).toBe("Show invoice INV-2 (page p2)");
  });

  it("sends the state the user changed, without the raw event", async ({ task }) => {
    story.init(task);
    const { app, sent } = fakeApp();
    const select = (statePath: string) => ({
      action: "setState",
      params: { statePath, value: { $state: "/event/invoiceId" } },
    });
    const spec = (invoiceId: string): Spec => ({
      ...column({
        list: { ...LIST, on: { "pick-invoice": [select("/invoiceId"), select("/last")] } },
        detail: {
          type: "billing-invoice-detail",
          props: { "invoice-id": { $state: "/invoiceId" } },
        },
      }),
      state: { invoiceId },
    });
    const shown = () => target.querySelector("billing-invoice-detail")!.getAttribute("invoice-id");
    connectView(app, target);
    await act(async () => app.ontoolresult!(payload(spec("old"))));

    await pick("new");
    expect(shown()).toBe("new");
    expect(sent).toHaveLength(1);
    expect(sent[0]).toBe(
      'Show invoice new (page p1). The page\'s state is now {"invoiceId":"new","last":"new"}.',
    );
    expect(sent[0]).not.toContain("secret");

    story.then("the agent's reply can set that state again, or leave it out to keep it");
    await act(async () => app.ontoolresult!(payload({ ...spec(""), state: undefined })));
    expect(shown()).toBe("new");
    await act(async () => app.ontoolresult!(payload(spec("old"))));
    expect(shown()).toBe("old");
  });

  it("reports a result it cannot render instead of showing nothing", async ({ task }) => {
    story.init(task);
    const { app, logged } = fakeApp();
    connectView(app, target);
    await act(async () => app.ontoolresult!(payload(column({ x: { type: "script" } }))));
    app.ontoolresult!({ structuredContent: { content: "no page here" } });
    expect(logged).toEqual([expect.stringContaining("elements/x/type")]);
  });

  it("names an action without a label, and the params a label leaves out", async ({ task }) => {
    story.init(task);
    const said = async (label?: string) => {
      const { app, sent } = fakeApp();
      const { structuredContent } = payload(column({ list: LIST }));
      const actions = { "show-invoice": { ...ACTIONS["show-invoice"], label } };
      connectView(app, target.appendChild(document.createElement("div")));
      await act(async () =>
        app.ontoolresult!({ structuredContent: { ...structuredContent, actions } }),
      );
      await pick("INV-1");
      target.replaceChildren();
      return sent;
    };
    expect(await said()).toEqual(["show-invoice (invoiceId: INV-1, page p1)"]);
    expect(await said("Show it")).toEqual(["Show it (invoiceId: INV-1, page p1)"]);
  });

  it("says what the page added before the action the agent answers", async ({ task }) => {
    story.init(task);
    const { app, sent } = fakeApp();
    const actions = {
      "show-invoice": { ...ACTIONS["show-invoice"], inPage: true },
      dispute: {
        description: "",
        label: "Dispute {invoiceId}",
        on: ["cases-panel:dispute"],
        params: ["invoiceId"],
      },
    };
    const elements = ELEMENTS.map((el) =>
      el.tag === "cases-panel" ? { ...el, events: [{ name: "dispute", description: "" }] } : el,
    );
    const { structuredContent } = payload(column({ list: LIST, panel: { type: "cases-panel" } }));
    connectView(app, target);
    await act(async () =>
      app.ontoolresult!({ structuredContent: { ...structuredContent, elements, actions } }),
    );
    await pick("INV-1");
    await pick("INV-2");
    expect(sent).toEqual([]);
    await act(async () => {
      target
        .querySelector("cases-panel")!
        .dispatchEvent(new CustomEvent("dispute", { detail: { invoiceId: "INV-2" } }));
    });
    expect(sent).toEqual(["Dispute INV-2 (page p1, after: Show invoice INV-2)"]);
  });

  it("logs a message the host refuses", async ({ task }) => {
    story.init(task);
    const { app, logged } = fakeApp();
    const refusing = Object.assign(app, { sendMessage: () => Promise.reject(new Error("denied")) });
    connectView(refusing, target);
    await act(async () => app.ontoolresult!(payload(column({ list: LIST }))));
    await pick("INV-1");
    expect(logged).toEqual(["denied"]);
  });
});
