import { attachShadow } from "mountly/shadow";
import { loadCssText, resolveCssUrl } from "mountly/assets";
import type { AdapterOptions, WidgetModule } from "mountly/adapter";
import type { Component, mount, unmount } from "svelte";

// Svelte's `mount()` returns the component's exports; `unmount()` takes them back.
type SvelteMount = typeof mount;
type SvelteUnmount = typeof unmount;
// Svelte's own constraint on a component's props.
type Props = Record<string, any>;

interface SvelteWidgetOptions extends AdapterOptions {
  /**
   * URL to the component's JavaScript bundle. Used to derive the CSS URL
   * if `cssUrl` is not provided (e.g., "/dist/index.js" -> "/dist/index.css").
   */
  moduleUrl?: string;
  /**
   * URL to the component's CSS file. If not provided, derived from
   * `moduleUrl` (replaces ".js" with ".css").
   */
  cssUrl?: string;
  /**
   * Svelte's `mount` and `unmount`, imported from "svelte" by the consumer
   * and passed in. Omit them and the adapter imports `svelte` itself.
   */
  mount?: SvelteMount;
  unmount?: SvelteUnmount;
}

let cachedSvelteRuntime: { mount: SvelteMount; unmount: SvelteUnmount } | null = null;

async function getSvelteRuntime(): Promise<{
  mount: SvelteMount;
  unmount: SvelteUnmount;
}> {
  if (cachedSvelteRuntime) return cachedSvelteRuntime;
  let runtime: typeof import("svelte");
  try {
    runtime = await import("svelte");
  } catch (error) {
    const wrapped = new Error(
      "[mountly-svelte] Could not import `svelte` runtime. " +
        "In plain HTML, map `svelte` in your import map; in bundled apps, ensure `svelte` is installed and resolvable.",
    );
    (wrapped as Error & { cause?: unknown }).cause = error;
    throw wrapped;
  }
  if (typeof runtime.mount !== "function" || typeof runtime.unmount !== "function") {
    throw new Error(
      "[mountly-svelte] Failed to load `mount`/`unmount` from `svelte`. " +
        "Make sure your app installs a Svelte 5 runtime.",
    );
  }
  cachedSvelteRuntime = { mount: runtime.mount, unmount: runtime.unmount };
  return cachedSvelteRuntime;
}

interface ActiveInstance {
  handle: Record<string, unknown>;
  /** Present only when we own the runtime, and so can hand Svelte a tracked object. */
  props?: Record<string, unknown>;
  unmount: SvelteUnmount;
}

export function createWidget<P extends Props>(
  Component: Component<P>,
  options: SvelteWidgetOptions = {},
): WidgetModule {
  const instances = new WeakMap<Element, ActiveInstance>();
  const { mount: svelteMount, unmount: svelteUnmount, moduleUrl, cssUrl } = options;

  function unmount(container: Element): void {
    const existing = instances.get(container);
    if (!existing) return;
    void existing.unmount(existing.handle);
    instances.delete(container);
  }

  /**
   * `mount()` reads its `props` once, so a plain object handed to it is inert
   * and a later prop change would never reach the screen. `$state` gives Svelte
   * an object it tracks — but it compiles to Svelte's client runtime, which a
   * host passing its own `mount` has no reason to map. Import it beside the
   * runtime we are already fetching, and cache it.
   */
  let makeReactive: ((initial: Record<string, unknown>) => Record<string, unknown>) | null = null;
  async function loadReactive(): Promise<
    (initial: Record<string, unknown>) => Record<string, unknown>
  > {
    if (!makeReactive) {
      const module = await import("./props.svelte.js");
      makeReactive = module.reactiveProps;
    }
    return makeReactive;
  }

  // Sync return path keeps tests/hosts that don't await mount() working.
  function mountWith(
    container: Element,
    props: Record<string, unknown> | undefined,
    fetched: string | undefined,
  ): void | Promise<void> {
    if (options.reserveSize) {
      (container as HTMLElement).style.cssText += `;${options.reserveSize}`;
    }
    const target = attachShadow(container, fetched ? { ...options, styles: fetched } : options);
    // A host that brought its own `mount` brought its own runtime with it, and
    // reads the DOM straight after this call. Stay synchronous and leave its
    // props alone; reactive updates belong to the runtime we load ourselves.
    if (svelteMount && svelteUnmount) {
      const handle = svelteMount(Component, { target, props: (props ?? {}) as P });
      instances.set(container, { handle, unmount: svelteUnmount });
      return;
    }
    return Promise.all([getSvelteRuntime(), loadReactive()]).then(([runtime, reactiveProps]) => {
      const reactive = reactiveProps(props ?? {});
      const handle = runtime.mount(Component, { target, props: reactive as P });
      instances.set(container, { handle, props: reactive, unmount: runtime.unmount });
    });
  }

  return {
    mount(container, props) {
      unmount(container);
      const cssUrlFromProps = (props as Record<string, unknown>)?.cssUrl as string | undefined;
      const moduleUrlFromProps = (props as Record<string, unknown>)?.moduleUrl as
        | string
        | undefined;
      const cssUrlResolved = resolveCssUrl({
        cssUrlOption: cssUrl,
        moduleUrlOption: moduleUrl,
        cssUrlProp: cssUrlFromProps,
        moduleUrlProp: moduleUrlFromProps,
      });
      const propsRecord = props as Record<string, unknown> | undefined;
      // Fast path: no CSS to fetch — stay synchronous when possible so
      // hosts that don't await mount() and synchronously inspect the
      // shadow root keep working. The auto-imported runtime still needs
      // to wait for the dynamic import; in that case mountWith returns a
      // promise we forward.
      if (!cssUrlResolved) {
        return mountWith(container, propsRecord, undefined);
      }
      return loadCssText(cssUrlResolved).then((css) =>
        mountWith(container, propsRecord, css || undefined),
      );
    },
    update(container, props) {
      const existing = instances.get(container);
      if (!existing) {
        return this.mount(container, props);
      }
      const newProps = (props ?? {}) as Record<string, unknown>;
      // Without a tracked props object (host-supplied mount) there is nothing
      // to patch, so assign onto the component's exports.
      const target = existing.props ?? existing.handle;
      // A prop the host dropped must clear, not linger from the last render.
      if (existing.props) {
        for (const key of Object.keys(existing.props)) {
          if (!(key in newProps)) existing.props[key] = undefined;
        }
      }
      Object.assign(target, newProps);
    },
    unmount,
  };
}
