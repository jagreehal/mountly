// Simulates a built bundle that exports three Svelte widgets sharing
// utility code. In a real project this is produced by Vite library mode
// with multiple component imports concatenated through a single entry.
import { createWidget } from "/packages/adapters/mountly-svelte/dist/index.js";
import { mount, unmount } from "/tests/fixtures/svelte-runtime-stub.js";

// Shared utility — each widget consumes it without needing its own copy.
function badge(text, tone) {
  const span = document.createElement("span");
  span.className = `badge badge-${tone}`;
  span.textContent = text;
  return span;
}

function CounterCard(target, props) {
  const root = document.createElement("div");
  root.className = "card";
  root.appendChild(badge("counter", "primary"));
  const value = props?.start ?? 0;
  const num = document.createElement("strong");
  num.className = "num";
  num.textContent = String(value);
  root.appendChild(num);
  target.appendChild(root);
}

function ClockCard(target, props) {
  const root = document.createElement("div");
  root.className = "card";
  root.appendChild(badge("clock", "info"));
  const time = document.createElement("time");
  time.className = "num";
  time.textContent = props?.now ?? "12:00";
  root.appendChild(time);
  target.appendChild(root);
}

function StatusCard(target, props) {
  const root = document.createElement("div");
  root.className = "card";
  root.appendChild(badge("status", "success"));
  const msg = document.createElement("p");
  msg.className = "msg";
  msg.textContent = props?.message ?? "OK";
  root.appendChild(msg);
  target.appendChild(root);
}

// Each export is a fully-formed WidgetModule. Sharing one bundle means
// shared bytes for the `badge` helper and any future utility additions.
export const counter = createWidget(CounterCard, { mount, unmount, shadow: true });
export const clock = createWidget(ClockCard, { mount, unmount, shadow: true });
export const status = createWidget(StatusCard, { mount, unmount, shadow: true });
