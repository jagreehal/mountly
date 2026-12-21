// Svelte 5's `mount` and `unmount` for the hand-written components in these
// fixtures, which stand in for compiled `.svelte` files: no fixture runs the
// Svelte compiler. A component is a function `(target, props)` that renders into
// `target` and returns its exports; `unmount` removes what it rendered.
const rendered = new WeakMap();

export function mount(Component, { target, props }) {
  const before = new Set(target.childNodes);
  const exports = Component(target, props ?? {}) ?? {};
  rendered.set(
    exports,
    [...target.childNodes].filter((node) => !before.has(node)),
  );
  return exports;
}

export function unmount(exports) {
  for (const node of rendered.get(exports) ?? []) node.remove();
  rendered.delete(exports);
}

// From "svelte/internal/client": the `$state` proxy behind the adapter's tracked
// props, and the effect a compiled component wraps around each read of `$$props`.
// A write to the proxy reruns every effect that read it.
let activeEffect = null;

export function proxy(initial) {
  const readers = new Set();
  return new Proxy(
    { ...initial },
    {
      get(target, key) {
        if (activeEffect) readers.add(activeEffect);
        return target[key];
      },
      set(target, key, value) {
        target[key] = value;
        for (const run of [...readers]) run();
        return true;
      },
    },
  );
}

export function template_effect(fn) {
  const run = () => {
    activeEffect = run;
    try {
      fn();
    } finally {
      activeEffect = null;
    }
  };
  run();
}
