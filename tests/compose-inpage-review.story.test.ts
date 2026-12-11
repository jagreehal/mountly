// @vitest-environment jsdom
import { act } from "react";
import { expect, it } from "vite-plus/test";
import { createCatalog, DEFAULT_LAYOUT, type Spec } from "../packages/mountly-compose/src/index";
import { mountPage } from "../packages/mountly-compose/src/react";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("opens an inPage result beside the instance the user clicked", async () => {
  const catalog = createCatalog(
    [
      ...DEFAULT_LAYOUT,
      {
        tag: "review-list",
        team: "review",
        description: "",
        attributes: [],
        events: [{ name: "pick", description: "" }],
        leaf: true,
      },
      {
        tag: "review-detail",
        team: "review",
        description: "",
        attributes: [{ name: "invoice-id", type: "string", description: "", required: true }],
        events: [],
        leaf: true,
      },
    ],
    {
      actions: {
        show: {
          description: "",
          on: ["review-list:pick"],
          params: ["invoiceId"],
          show: ["review-detail"],
          inPage: true,
        },
      },
    },
  );
  const spec: Spec = {
    root: "root",
    elements: {
      root: { type: "ui-stack", props: {}, children: ["first", "second"] },
      first: { type: "ui-stack", props: {}, children: ["list1"] },
      second: { type: "ui-stack", props: {}, children: ["list2"] },
      list1: { type: "review-list", props: {}, children: [] },
      list2: { type: "review-list", props: {}, children: [] },
    },
  };
  const target = document.body.appendChild(document.createElement("main"));
  let page!: ReturnType<typeof mountPage>;
  await act(async () => {
    page = mountPage(spec, target, catalog);
  });
  try {
    const lists = target.querySelectorAll("review-list");
    const clicked = lists[1]!;
    await act(async () => {
      clicked.dispatchEvent(new CustomEvent("pick", { detail: { invoiceId: "INV-2" } }));
    });
    expect(target.querySelector("review-detail")?.getAttribute("invoice-id")).toBe("INV-2");
    expect(clicked.nextElementSibling?.tagName).toBe("REVIEW-DETAIL");
    expect(lists[0]!.nextElementSibling).toBeNull();
  } finally {
    await act(async () => page.unmount());
    target.remove();
  }
});
