// Same widget as zero-config-svelte-widget.js, in light DOM: the markup stays
// reachable to the page, and the core's sibling-CSS link styles it.
import { createWidget } from "/packages/adapters/mountly-svelte/dist/index.js";
import { mount, unmount } from "/tests/fixtures/svelte-runtime-stub.js";

function HelloComponent(target, props) {
  const el = document.createElement("span");
  el.className = "styled-widget";
  el.textContent = String(props?.msg ?? "");
  target.appendChild(el);
}

export default createWidget(HelloComponent, { mount, unmount, shadow: false });
