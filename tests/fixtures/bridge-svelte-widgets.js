// Bridge package: imports the pure Svelte UI library, composes its
// primitives into product surfaces, wraps each with mountly-svelte's
// createWidget. Library file has zero mountly references.
import { createWidget } from "/packages/adapters/mountly-svelte/dist/index.js";
import { Button, Card, Stack } from "/tests/fixtures/bridge-pure-svelte-lib.js";
import { mount, unmount } from "/tests/fixtures/svelte-runtime-stub.js";

function HeroSurface(target, props = {}) {
  const card = mount(Card, { target, props: { tone: "primary", title: "Hero" } });
  const stack = mount(Stack, { target: card.body, props: { gap: 8 } });
  const para = document.createElement("p");
  para.className = "ui-muted";
  para.textContent = props.headline ?? "";
  stack.root.appendChild(para);
  const cta = document.createElement("a");
  cta.className = "ui-btn ui-btn-primary";
  cta.href = props.ctaHref ?? "#";
  cta.textContent = props.ctaLabel ?? "";
  cta.setAttribute("data-testid", "hero-cta");
  stack.root.appendChild(cta);
}

function PricingSurface(target, props = {}) {
  const card = mount(Card, { target, props: { tone: "primary", title: "Pricing" } });
  const stack = mount(Stack, { target: card.body, props: { gap: 8 } });
  const blurb = document.createElement("p");
  blurb.className = "ui-muted";
  blurb.textContent = props.blurb ?? "";
  stack.root.appendChild(blurb);
  const amount = document.createElement("p");
  amount.className = "ui-amount";
  amount.textContent = `$${props.price ?? 0}/mo`;
  stack.root.appendChild(amount);
  mount(Button, {
    target: stack.root,
    props: { variant: "primary", label: `Subscribe to ${props.plan ?? "Pro"}` },
  });
}

function EmailCaptureSurface(target, props = {}) {
  const card = mount(Card, { target, props: { tone: "neutral", title: "Newsletter" } });
  const stack = mount(Stack, { target: card.body, props: { gap: 8 } });
  const input = document.createElement("input");
  input.type = "email";
  input.placeholder = "you@example.com";
  input.className = "ui-input";
  stack.root.appendChild(input);
  mount(Button, {
    target: stack.root,
    props: { variant: "default", label: props.buttonLabel ?? "Subscribe" },
  });
}

const lightDom = { mount, unmount, shadow: false };
export const hero = createWidget(HeroSurface, lightDom);
export const pricing = createWidget(PricingSurface, lightDom);
export const newsletter = createWidget(EmailCaptureSurface, lightDom);

export const __bridge_id = "svelte-widgets-bridge@1.0.0";
