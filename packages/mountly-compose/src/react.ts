/** Rendering a spec of teams' elements with json-render's React renderer. */
import {
  type ActionBinding,
  type ActionOnError,
  type ActionOnSuccess,
  resolveAction,
  resolveActionParam,
  resolveDynamicValue,
} from "@json-render/core";
import {
  type ComponentRegistry,
  type ComponentRenderProps,
  createRenderer,
  type CreateRendererProps,
  createStateStore,
  useActions,
  useRepeatScope,
  useStateStore,
  useVisibility,
} from "@json-render/react";
import {
  type ComponentType,
  createElement,
  Fragment,
  type ReactNode,
  useLayoutEffect,
  useRef,
} from "react";
import { createRoot } from "react-dom/client";
import {
  type Actions,
  type Catalog,
  type CatalogElement,
  createCatalog,
  type Spec,
  type TakenAction,
} from "./catalog.js";

/** How an attribute value is written: `true` as present, `false` as absent, objects as JSON. */
function attributeText(value: unknown): string | undefined {
  if (value === false || value === undefined || value === null) return undefined;
  if (value === true) return "";
  return typeof value === "object"
    ? JSON.stringify(value)
    : String(value as string | number | boolean);
}

/** Add a team's embed script the first time one of its tags is rendered. */
function loadEmbed(src: string): void {
  if ([...document.querySelectorAll("script")].some((script) => script.src === src)) return;
  const script = document.createElement("script");
  script.type = "module";
  script.src = src;
  document.head.append(script);
}

/** Steps run once their action settles. Fill in what they read from the event now. */
function pinEvent<T extends ActionOnSuccess | ActionOnError | undefined>(
  steps: T,
  event: unknown,
): T {
  type Step = { params?: ActionBinding["params"] };
  const pin = (step: Step): Step =>
    step.params
      ? {
          ...step,
          params: Object.fromEntries(
            Object.entries(step.params).map(([name, value]) => {
              const path = (value as { $state?: unknown } | null)?.$state;
              const fromEvent = typeof path === "string" && /^\/event(\/|$)/.test(path);
              return [name, fromEvent ? resolveDynamicValue(value, { event }) : value];
            }),
          ) as Step["params"],
        }
      : step;
  return (Array.isArray(steps) ? steps.map(pin) : steps && pin(steps as Step)) as T;
}

/** An element's own key. json-render leaves it out of what a component gets, so `mountPage` adds it. */
const KEY = Symbol("mountly-compose key");
/** The param that carries it to `mountPage`, which removes it before the host sees the action. */
const FROM = "~from";

function elementRenderer(
  el: CatalogElement,
  catalog: Catalog,
): ComponentType<ComponentRenderProps> {
  return function TeamElement({ element, children, slots }) {
    const ref = useRef<HTMLElement>(null);
    const { set, getSnapshot } = useStateStore();
    const { execute } = useActions();
    const { ctx } = useVisibility();
    const repeat = useRepeatScope();
    const latest = useRef<(event: Event) => void>(undefined);

    useLayoutEffect(() => {
      latest.current = (event) => {
        // A widget inside this one may fire an event of the same name.
        if (event.target !== ref.current) return;
        const detail = (event as CustomEvent).detail as unknown;
        // json-render's own `emit` carries no payload. Bindings read it from `/event`.
        set("/event", detail);
        const bindings = [element.on?.[event.type] ?? []].flat();
        // Now, not in `run`: the widget checks as soon as dispatch returns.
        if (bindings.some((binding) => binding.preventDefault)) event.preventDefault();
        const key = (element as { [KEY]?: string })[KEY];
        const from = key === undefined ? {} : { [FROM]: key };
        const run = async () => {
          for (const binding of bindings) {
            // Live state, with this event's payload: another event may have fired since.
            const stateModel = { ...getSnapshot(), event: detail };
            const scope = {
              ...ctx,
              stateModel,
              repeatItem: repeat?.item,
              repeatIndex: repeat?.index,
              repeatBasePath: repeat?.basePath,
            };
            const params = {
              ...Object.fromEntries(
                Object.entries(binding.params ?? {}).map(([name, value]) => [
                  name,
                  resolveActionParam(value, scope),
                ]),
              ),
              ...(catalog.actions[binding.action]?.inPage ? from : {}),
            } as ActionBinding["params"];
            await execute({
              ...resolveAction({ ...binding, params }, stateModel),
              onSuccess: pinEvent(binding.onSuccess, detail),
              onError: pinEvent(binding.onError, detail),
            } as ActionBinding);
          }
        };
        const action = catalog.action({ name: event.type, tag: el.tag, detail });
        // After the spec's own bindings, so the host's action sees the state they set.
        // A spec that binds the same action, or the event of an `inPage` one, has taken it.
        const taken = bindings.some(
          (binding) =>
            catalog.actions[action?.name ?? ""]?.inPage || binding.action === action?.name,
        );
        void run()
          .then(() => {
            if (action && !taken)
              return execute({
                action: action.name,
                params: { ...action.params, ...from } as never,
              });
          })
          .catch((error: unknown) => {
            // json-render rejects when the user cancels a confirmation.
            if ((error as Error | undefined)?.message !== "Action cancelled") throw error;
          });
      };
    });

    useLayoutEffect(() => {
      if (el.embed) loadEmbed(el.embed);
      const dom = ref.current!;
      const listener = (event: Event) => latest.current?.(event);
      for (const { name } of el.events) dom.addEventListener(name, listener);
      return () => {
        for (const { name } of el.events) dom.removeEventListener(name, listener);
      };
    }, []);

    // Attributes, not React's props: React would set a property once the element
    // has upgraded and an attribute before, and the two take different values.
    useLayoutEffect(() => {
      for (const { name } of el.attributes) {
        const text = attributeText(element.props[name]);
        if (text === undefined) ref.current!.removeAttribute(name);
        else if (ref.current!.getAttribute(name) !== text) ref.current!.setAttribute(name, text);
      }
    });

    // Models fill the unnamed slot as `children` or as `slots.default`.
    const unnamed = createElement(Fragment, null, children, slots?.default);
    // A container moves its slotted children into its widget's root. One wrapper
    // per slot, always present, keeps React's own inserts and removals inside
    // nodes React still owns.
    const content: ReactNode = el.slots
      ? el.slots.map((slot) =>
          createElement(
            "div",
            {
              key: slot.name,
              style: { display: "contents" },
              ...(slot.name ? { slot: slot.name } : {}),
            },
            slot.name ? slots?.[slot.name] : unnamed,
          ),
        )
      : // Host layout has no script to render its text; `text` is its content.
        el.team === "host" && el.leaf
        ? attributeText(element.props.text)
        : unnamed;
    return createElement(el.tag, { ref }, content);
  };
}

/**
 * A json-render component for each of the catalog's elements. Spread them into
 * your own registry to mix them with other json-render components.
 */
export function elementRenderers(catalog: Catalog): ComponentRegistry {
  return Object.fromEntries(catalog.elements.map((el) => [el.tag, elementRenderer(el, catalog)]));
}

/** json-render's renderer for this catalog. Create it once, outside a component. */
export function createPage(catalog: Catalog): ComponentType<CreateRendererProps> {
  return createRenderer(catalog.jsonRender as never, elementRenderers(catalog) as never);
}

/** `live` is state the page has beyond the spec's own, which a `repeat` may read. */
function problemsIn(spec: Spec, catalog: Catalog, live?: Record<string, unknown>): string[] {
  return catalog.validate(
    spec?.state && live ? { ...spec, state: { ...spec.state, ...live } } : spec,
  );
}

function assertValid(...page: Parameters<typeof problemsIn>): void {
  const errors = problemsIn(...page);
  if (errors.length) throw new Error(`[mountly-compose] invalid spec:\n${errors.join("\n")}`);
}

export interface MountPageOptions {
  /** Values the page reads with `$state`. They win over the spec's own `state`. */
  state?: Record<string, unknown>;
  /**
   * Called with each action: the ones events take, and the ones a spec binds.
   * Actions the page answers itself (`inPage`) are left out.
   */
  onAction?: (name: string, params?: Record<string, unknown>) => void;
}

export interface MountedPage {
  /**
   * Show another spec. Elements under the same key and type stay mounted, and
   * state the spec does not set keeps its value.
   */
  update(spec: Spec): void;
  /**
   * The spec on screen with its state as it is now: what to send a model as the
   * current page. Leaves out `options.state`, and the last event's raw detail.
   */
  spec(): Spec;
  /** The `inPage` actions answered since the last update, each with its latest params. */
  opened(): TakenAction[];
  unmount(): void;
}

/**
 * Put a spec on a page that is not a React app. Throws, changing nothing, when
 * the spec fails {@link Catalog.validate}.
 */
export function mountPage(
  spec: Spec,
  target: Element,
  catalog: Catalog,
  options: MountPageOptions = {},
): MountedPage {
  const Page = createPage(catalog);
  assertValid(spec, catalog, options.state);
  const root = createRoot(target);
  const store = createStateStore({ ...spec.state, ...options.state });
  const hidden = new Set(["event", ...Object.keys(options.state ?? {})]);
  const visible = (state: Record<string, unknown> = {}) =>
    Object.entries(state).filter(([key]) => !hidden.has(key));
  let given = spec;
  let shown = spec;
  let opened = new Map<string, { action: TakenAction; from?: string }>();

  /** Add an `inPage` action's widgets to the page it was given. False leaves it to the host. */
  const open = (action: TakenAction, from?: string): boolean => {
    const actions = new Map(opened).set(action.name, { action, from });
    let next: Spec | undefined = given;
    for (const each of actions.values()) next = next && catalog.open(next, each.action, each.from);
    if (!next || problemsIn(next, catalog, store.getSnapshot()).length) return false;
    opened = actions;
    shown = next;
    show();
    return true;
  };
  const onAction = (name: string, given?: Record<string, unknown>) => {
    const { [FROM]: from, ...params } = given ?? {};
    if (!open({ name, params }, from as string | undefined))
      options.onAction?.(name, given && params);
  };
  const show = () => {
    const elements = Object.fromEntries(
      Object.entries(shown.elements).map(([key, element]) => [key, { ...element, [KEY]: key }]),
    );
    root.render(createElement(Page, { spec: { ...shown, elements }, store, onAction }));
  };
  show();
  return {
    update(next) {
      const changes = visible(next?.state);
      assertValid(next, catalog, { ...store.getSnapshot(), ...Object.fromEntries(changes) });
      given = shown = next;
      opened = new Map();
      for (const [key, value] of changes) {
        store.set(`/${key.replace(/~/g, "~0").replace(/\//g, "~1")}`, value);
      }
      show();
    },
    spec() {
      const { state: _, ...rest } = shown;
      const state = visible(store.getSnapshot());
      return state.length ? { ...rest, state: Object.fromEntries(state) } : rest;
    },
    opened: () => [...opened.values()].map(({ action }) => action),
    unmount: () => root.unmount(),
  };
}

/**
 * The parts of an MCP Apps `App` (`@modelcontextprotocol/ext-apps`) a composed
 * view uses. Typed structurally, so this package does not depend on it.
 */
export interface ViewApp {
  ontoolresult?: ((params: { structuredContent?: unknown }) => void) | undefined;
  sendMessage(message: { role: "user"; content: Array<{ type: "text"; text: string }> }): unknown;
  sendLog?(params: { level: "error"; data: string }): unknown;
}

/** What a compose tool returns as `structuredContent`. */
export interface ViewPayload {
  /** The name the agent knows this page by. The tool's text result gives it too. */
  page: string;
  spec: Spec;
  elements: CatalogElement[];
  actions?: Actions;
}

/** An action in the user's words: its label filled in, and the params the label leaves out. */
function say({ name, params }: TakenAction, catalog: Catalog): [text: string, details: string[]] {
  const rest = { ...params };
  const write = (value: unknown) => (typeof value === "string" ? value : JSON.stringify(value));
  const text = (catalog.actions[name]?.label ?? name).replace(/\{(\w+)\}/g, (_, key: string) => {
    const value = rest[key];
    delete rest[key];
    return value === undefined ? "" : write(value);
  });
  return [text.trim(), Object.entries(rest).map(([key, value]) => `${key}: ${write(value)}`)];
}

/**
 * Render each tool result into `target`, and turn a widget action into the
 * agent's next message. Hosts show that message in the chat, so it names the page,
 * which the agent wrote, and adds only the state that has changed since. The
 * tool's description tells the agent how to answer it. Call before
 * `app.connect()` so the first result is not missed.
 *
 * A result that fails validation goes to the host's log through `sendLog`.
 */
export function connectView(app: ViewApp, target: Element): void {
  let page: MountedPage | undefined;
  let current: Partial<ViewPayload> = {};
  let shown = "";
  const report = (error: unknown) =>
    void app.sendLog?.({
      level: "error",
      data: String(error instanceof Error ? error.message : error),
    });

  app.ontoolresult = ({ structuredContent }) => {
    const payload = structuredContent as Partial<ViewPayload> | undefined;
    if (!payload?.spec) return;
    try {
      const { spec, elements = [], actions = {} } = payload;
      // The same catalog keeps the page, and its widgets, mounted.
      const key = JSON.stringify([elements, actions]);
      if (page && key === shown) {
        page.update(spec);
      } else {
        const catalog = createCatalog(elements, { actions });
        assertValid(spec, catalog);
        page?.unmount();
        page = mountPage(spec, target, catalog, {
          onAction: async (name, params) => {
            const state = JSON.stringify(page?.spec().state ?? {});
            const changed = state !== JSON.stringify(current.spec?.state ?? {});
            const [said, details] = say({ name, params }, catalog);
            const before = (page?.opened() ?? []).map((action) =>
              say(action, catalog).flat().join(" "),
            );
            details.push(`page ${current.page}`);
            if (before.length) details.push(`after: ${before.join("; ")}`);
            const text =
              `${said} (${details.join(", ")})` +
              (changed ? `. The page's state is now ${state}.` : "");
            try {
              await app.sendMessage({ role: "user", content: [{ type: "text", text }] });
            } catch (error) {
              report(error);
            }
          },
        });
        shown = key;
      }
      current = payload;
    } catch (error) {
      report(error);
    }
  };
}
