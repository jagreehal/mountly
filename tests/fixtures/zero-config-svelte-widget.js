// Simulates a user's pre-built Svelte widget bundle. The host references this
// file's URL via `moduleUrl` and the mountly-svelte adapter auto-fetches the
// sibling .css file.
import { createWidget } from "/packages/adapters/mountly-svelte/dist/index.js";
import { mount, unmount } from "/tests/fixtures/svelte-runtime-stub.js";

function HelloComponent(target, props) {
  const el = document.createElement("span");
  el.className = "styled-widget";
  el.textContent = String(props?.msg ?? "");
  target.appendChild(el);
}

export default createWidget(HelloComponent, { mount, unmount, shadow: true });
