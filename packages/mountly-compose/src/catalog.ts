/** The catalog: what teams publish, read into a json-render catalog a host drives a model with. */
import {
  type Catalog as JsonRenderCatalog,
  defineCatalog,
  type Spec,
  validateSpec,
} from "@json-render/core";
import { schema } from "@json-render/react/schema";
import { z } from "zod";

export type { Spec } from "@json-render/core";

export interface Registry {
  teams: Array<{ id: string; embed: string; elements: string }>;
}

export interface CatalogAttribute {
  name: string;
  /** The type as the author wrote it, e.g. `string` or `"paid" | "overdue"`. */
  type: string;
  description: string;
  /** The allowed values, when the type is a union of string literals. */
  values?: string[];
  /** JSON Schema for the value, when the build derived one from the prop's type and JSDoc. */
  schema?: Record<string, unknown>;
  /** Whether the element needs it: the prop's type has no `?`. */
  required?: boolean;
}

export interface CatalogEvent {
  name: string;
  description: string;
}

export interface CatalogElement {
  tag: string;
  /** The owning team, or `"host"` for layout the page provides. */
  team: string;
  /** Absolute URL of the script that defines the tag. Absent for host layout. */
  embed?: string;
  description: string;
  attributes: CatalogAttribute[];
  events: CatalogEvent[];
  /** Whether the element takes no children: team widgets, unless they declare slots. */
  leaf: boolean;
  /** Where children go, for a team component that renders the page's children. `""` is the default slot. */
  slots?: Array<{ name: string; description: string }>;
}

/** A DOM event a widget fired. */
export interface WidgetEvent {
  name: string;
  tag: string;
  detail?: unknown;
}

/** An action the user took, as the page reports it. */
export interface TakenAction {
  name: string;
  params?: Record<string, unknown>;
}

export interface TurnOptions {
  /** What the user asked. */
  request?: string;
  /** Facts the model may use to fill props: signed-in ids, records. */
  context?: string;
  /** The page on screen. When given, the model edits it instead of starting over. */
  current?: Spec;
  /** The action the user just took inside a widget. */
  action?: TakenAction;
}

/**
 * What a widget event means, named by the host. Teams publish events; the host
 * decides which of them the agent answers and what each is for.
 *
 * ```ts
 * "show-invoice": {
 *   description: "Show that invoice in full, keeping the list.",
 *   label: "Show invoice {invoiceId}",
 *   on: ["billing-invoice-list:pick-invoice"],
 *   params: ["invoiceId"],
 *   show: ["billing-invoice-detail"],
 * }
 * ```
 */
export interface ActionDefinition {
  /** What taking the action means, for the model. */
  description: string;
  /**
   * What the user asked for, in their words: an MCP host shows it in the chat as
   * the user's message. `{name}` is filled from `params`. Defaults to the action's name.
   */
  label?: string;
  /** The widget events that take it, as `tag:event`. */
  on: string[];
  /** The event detail keys passed to the model. Anything else is dropped. */
  params?: string[];
  /** The tags the next page should draw on. Lets a host skip a selection pass. */
  show?: string[];
  /**
   * Let the page answer with no model: it adds the `show` widgets after the one
   * clicked, with `params` as their props (`invoiceId` fills `invoice-id`). The
   * model still answers on a page where it placed such a widget itself.
   */
  inPage?: boolean;
}

export type Actions = Record<string, ActionDefinition>;

export interface CatalogOptions {
  /** Named actions for widget events. */
  actions?: Actions;
}

/** One json-render component definition, as `defineCatalog` takes it. */
export interface ComponentDefinition {
  description: string;
  props: z.ZodObject;
  slots: string[];
  events: string[];
}

export interface Catalog {
  readonly elements: readonly CatalogElement[];
  readonly actions: Actions;
  /** The json-render catalog: pass it to anything that takes one. */
  readonly jsonRender: JsonRenderCatalog;
  /** The action a widget event takes, with its declared params. Undefined when unmapped. */
  action(event: WidgetEvent): TakenAction | undefined;
  /**
   * The page with an `inPage` action's widgets added after `from`, the key of the
   * element clicked. Without `from`, the page needs one element that fires the
   * action. Undefined when the model should answer instead. `mountPage` calls this.
   */
  open(spec: Spec, action: TakenAction, from?: string): Spec | undefined;
  /**
   * A short system prompt: rules plus every component, prop and description.
   * `jsonRender.prompt()` is the long one, which also teaches state, repeat and
   * visibility.
   */
  prompt(options?: { rules?: string[] }): string;
  /** One line per team widget, for a first pass that picks what to use. */
  menu(): string;
  /** A short JSON Schema for a spec of literal props, for constrained decoding. */
  jsonSchema(): Record<string, unknown>;
  /** What stops the spec rendering. Empty when it is valid. */
  validate(spec: unknown, options?: { require?: Iterable<string> }): string[];
  /** Host layout plus only these tags, for a second pass. */
  narrow(tags: Iterable<string>): Catalog;
  /**
   * The catalog for answering an action: what it shows, what is on the page,
   * and host containers. It includes host text elements (`ui-note`) when the
   * action shows them, so the host reports outcomes.
   */
  forAction(action: TakenAction, current?: Spec): Catalog;
  /** The user message for one turn, including the current page when editing. */
  turn(options: TurnOptions): string;
}

/** Layout the page owns: teams supply content, the host decides arrangement. */
export const DEFAULT_LAYOUT: CatalogElement[] = [
  {
    tag: "ui-stack",
    team: "host",
    description: "Vertical column of children. Use as the root.",
    attributes: [],
    events: [],
    leaf: false,
  },
  {
    tag: "ui-grid",
    team: "host",
    description: "Side-by-side columns of children, for related widgets.",
    attributes: [{ name: "columns", type: "number", description: "1 to 3" }],
    events: [],
    leaf: false,
  },
  {
    tag: "ui-note",
    team: "host",
    description: "One short sentence of text addressed to the user.",
    attributes: [{ name: "text", type: "string", description: "" }],
    events: [],
    leaf: true,
  },
];

/** `"paid" | "overdue"` → `["paid", "overdue"]`; any other type → undefined. */
function literals(text: string | undefined): string[] | undefined {
  if (!text) return undefined;
  const parts = text.split("|").map((part) => part.trim());
  return parts.every((part) => /^"[^"]*"$/.test(part))
    ? parts.map((part) => part.slice(1, -1))
    : undefined;
}

interface CemDeclaration {
  customElement?: boolean;
  tagName?: string;
  description?: string;
  attributes?: Array<{
    name: string;
    type?: { text?: string };
    description?: string;
    schema?: Record<string, unknown>;
    required?: boolean;
  }>;
  events?: Array<{ name: string; description?: string }>;
  slots?: Array<{ name: string; description?: string }>;
}

/** The elements one team's `custom-elements.json` declares. */
export function elementsFromCem(
  cem: { modules?: Array<{ declarations?: CemDeclaration[] }> },
  team: string,
  embed?: string,
): CatalogElement[] {
  return (cem.modules ?? []).flatMap((module) =>
    (module.declarations ?? [])
      .filter((d) => d.customElement && d.tagName)
      .map((d) => ({
        tag: d.tagName!,
        team,
        ...(embed ? { embed } : {}),
        description: d.description ?? "",
        attributes: (d.attributes ?? []).map((a) => {
          const values = literals(a.type?.text);
          return {
            name: a.name,
            type: a.type?.text ?? "string",
            description: a.description ?? "",
            ...(values ? { values } : {}),
            ...(a.schema ? { schema: a.schema } : {}),
            ...(a.required ? { required: true } : {}),
          };
        }),
        events: (d.events ?? []).map((e) => ({ name: e.name, description: e.description ?? "" })),
        ...(d.slots?.length
          ? {
              slots: d.slots.map((slot) => ({
                name: slot.name,
                description: slot.description ?? "",
              })),
            }
          : {}),
        leaf: !d.slots?.length,
      })),
  );
}

async function readUrl(url: URL): Promise<string> {
  // Node's fetch cannot read file: URLs, and a lab or server usually starts there.
  if (url.protocol === "file:") {
    const { readFile } = await import("node:fs/promises");
    return readFile(url, "utf8");
  }
  const response = await fetch(url);
  if (!response.ok) throw new Error(`[mountly-compose] ${url}: HTTP ${response.status}`);
  return response.text();
}

export interface LoadCatalogOptions extends CatalogOptions {
  /** How to read the registry and each description file. Defaults to fetch (or the file system for file: URLs). */
  read?: (url: URL) => Promise<string>;
  /** The page's own layout elements. Defaults to {@link DEFAULT_LAYOUT}. */
  layout?: CatalogElement[];
}

/**
 * Read a registry and every team's `custom-elements.json` it points at. Paths
 * in the registry resolve against the registry's own URL.
 */
export async function loadCatalog(
  registryUrl: string | URL,
  options: LoadCatalogOptions = {},
): Promise<Catalog> {
  const read = options.read ?? readUrl;
  const base = new URL(registryUrl);
  const registry = JSON.parse(await read(base)) as Registry;
  const teams = await Promise.all(
    registry.teams.map(async (team) =>
      elementsFromCem(
        JSON.parse(await read(new URL(team.elements, base))),
        team.id,
        new URL(team.embed, base).href,
      ),
    ),
  );
  return createCatalog([...(options.layout ?? DEFAULT_LAYOUT), ...teams.flat()], options);
}

const RULES = [
  "Compose the smallest page that answers the user.",
  "Use only the listed components and props, with literal values.",
  "Fill ids from the context; never invent one.",
  "The root is a ui-stack element.",
];

const attributeSchema = (a: CatalogAttribute): Record<string, unknown> =>
  a.schema ??
  (a.values
    ? { type: "string", enum: a.values }
    : { type: a.type === "number" || a.type === "boolean" ? a.type : "string" });

/** Where children go: `"default"` is json-render's name for the unnamed slot. */
const slotsOf = (el: CatalogElement): string[] =>
  el.slots ? el.slots.map((slot) => slot.name || "default") : el.leaf ? [] : ["default"];

/**
 * Teams' elements as json-render component definitions. Spread them into your
 * own `defineCatalog` to mix them with other json-render components.
 */
export function componentDefinitions(
  elements: readonly CatalogElement[],
): Record<string, ComponentDefinition> {
  return Object.fromEntries(
    elements.map((el) => [
      el.tag,
      {
        description: el.description,
        props: z.strictObject(
          Object.fromEntries(
            el.attributes.map((a) => {
              const type = z.fromJSONSchema(attributeSchema(a)).describe(a.description);
              return [a.name, a.required ? type : type.optional()];
            }),
          ),
        ),
        slots: slotsOf(el),
        events: el.events.map((e) => e.name),
      },
    ]),
  );
}

/** The first chain of elements that leads back to its own start, through children or slots. */
function cycleIn(spec: Spec): string[] | undefined {
  const done = new Set<string>();
  const visit = (key: string, path: string[]): string[] | undefined => {
    if (path.includes(key)) return [...path.slice(path.indexOf(key)), key];
    if (done.has(key)) return undefined;
    for (const child of childKeys(spec.elements[key])) {
      const loop = visit(child, [...path, key]);
      if (loop) return loop;
    }
    done.add(key);
    return undefined;
  };
  for (const key of Object.keys(spec.elements)) {
    const loop = visit(key, []);
    if (loop) return loop;
  }
  return undefined;
}

const childKeys = (node?: Spec["elements"][string]): string[] => [
  ...(node?.children ?? []),
  ...Object.values(node?.slots ?? {}).flat(),
];

/** The keys the root reaches through children and slots. */
function keysIn(spec: Spec): string[] {
  const keys = new Set([spec.root]);
  for (const key of keys) for (const child of childKeys(spec.elements[key])) keys.add(child);
  return [...keys];
}

/** Every component on the page: those the root reaches through children and slots. */
export function typesIn(spec: Spec): string[] {
  return [...new Set(keysIn(spec).flatMap((key) => spec.elements[key]?.type ?? []))];
}

/** The param that fills an attribute: `invoiceId` fills `invoice-id`. */
const paramFor = (attribute: string, params: string[]): string | undefined =>
  params.find(
    (param) =>
      param === attribute ||
      param.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`) === attribute,
  );

export function createCatalog(elements: CatalogElement[], options: CatalogOptions = {}): Catalog {
  const byTag = new Map(elements.map((el) => [el.tag, el]));
  const actions = options.actions ?? {};

  // Every action names a real tag, event and widget, checked up front.
  const byTrigger = new Map<string, string>();
  for (const [name, action] of Object.entries(actions)) {
    for (const trigger of action.on) {
      const [tag = "", event = ""] = trigger.split(":");
      if (!byTag.get(tag)?.events.some((e) => e.name === event)) {
        throw new Error(`[mountly-compose] action "${name}": no <${tag}> declares "${event}"`);
      }
      byTrigger.set(trigger, name);
    }
    for (const tag of action.show ?? []) {
      if (!byTag.has(tag))
        throw new Error(`[mountly-compose] action "${name}": unknown tag <${tag}>`);
    }
    if (action.inPage) {
      if (!action.show?.length)
        throw new Error(`[mountly-compose] action "${name}": inPage needs a tag to show`);
      for (const tag of action.show) {
        const unfilled = byTag
          .get(tag)!
          .attributes.find((a) => a.required && !paramFor(a.name, action.params ?? []));
        if (unfilled)
          throw new Error(
            `[mountly-compose] action "${name}": no param fills <${tag}> ${unfilled.name}`,
          );
      }
    }
    for (const [, param = ""] of action.label?.matchAll(/\{(\w+)\}/g) ?? []) {
      if (!action.params?.includes(param))
        throw new Error(`[mountly-compose] action "${name}": its label needs param "${param}"`);
    }
  }

  const jsonRender = defineCatalog(schema, {
    components: componentDefinitions(elements),
    actions: Object.fromEntries(
      Object.entries(actions).map(([name, a]) => [
        name,
        {
          description: a.description,
          params: z.object(
            Object.fromEntries((a.params ?? []).map((key) => [key, z.unknown().optional()])),
          ),
        },
      ]),
    ),
  }) as unknown as JsonRenderCatalog;

  /** A smaller catalog, keeping only the actions whose widgets all survived. */
  const subset = (kept: CatalogElement[]): Catalog => {
    const present = new Set(kept.map((el) => el.tag));
    const valid = Object.entries(actions).filter(([, a]) =>
      [...a.on.map((t) => t.split(":")[0]!), ...(a.show ?? [])].every((tag) => present.has(tag)),
    );
    return createCatalog(kept, { actions: Object.fromEntries(valid) });
  };

  const resolve = (event: WidgetEvent): TakenAction | undefined => {
    const name = byTrigger.get(`${event.tag}:${event.name}`);
    if (!name) return undefined;
    // A widget may fire a bare id, which has no keys to pass on.
    const detail = Object(event.detail) as Record<string, unknown>;
    const params = (actions[name]!.params ?? []).filter((key) => key in detail);
    return { name, params: Object.fromEntries(params.map((key) => [key, detail[key]])) };
  };

  const namedSlots = (el: CatalogElement) => slotsOf(el).filter((slot) => slot !== "default");
  const anyNamedSlots = elements.some((el) => namedSlots(el).length);

  const describe = (el: CatalogElement) => {
    const where = el.slots
      ? ` (${el.slots.map((slot) => `${slot.name ? `slot ${slot.name}` : "children"} — ${slot.description}`).join("; ")})`
      : el.leaf
        ? ""
        : " (container)";
    // Events are left out: the host answers them, so the model never wires one.
    const props = el.attributes.map(
      (a) =>
        `    ${a.name}: ${a.type}${a.required ? " (required)" : ""}${a.description ? ` — ${a.description}` : ""}`,
    );
    return [`${el.tag}${where} — ${el.description}`, ...props].join("\n");
  };

  return {
    elements,
    actions,
    jsonRender,
    action: resolve,

    open(spec, { name, params = {} }, from) {
      const action = actions[name];
      const show = action?.inPage ? (action.show ?? []) : [];
      const onPage = typesIn(spec);
      if (!show.length || show.some((tag) => onPage.includes(tag))) return undefined;

      const keys = keysIn(spec);
      const triggers = new Set(action!.on.map((trigger) => trigger.split(":")[0]));
      const candidates = from
        ? [from]
        : keys.filter((key) => triggers.has(spec.elements[key]?.type));
      const [clicked] = candidates;
      if (!clicked || candidates.length > 1 || clicked === spec.root) return undefined;

      // The widget needs one place: every container up to the root shows once.
      const parentsOf = (key: string) =>
        keys.filter((parent) => childKeys(spec.elements[parent]).includes(key));
      for (let key = clicked; key !== spec.root; key = parentsOf(key)[0]!) {
        const parents = parentsOf(key);
        if (parents.length !== 1 || spec.elements[parents[0]!]!.repeat) return undefined;
      }

      const added = Object.fromEntries(
        show.map((tag) => {
          const props: Record<string, unknown> = {};
          for (const { name: attribute } of byTag.get(tag)!.attributes) {
            const param = paramFor(attribute, Object.keys(params));
            if (param) props[attribute] = params[param];
          }
          return [`${name}-${tag}`, { type: tag, props, children: [] }];
        }),
      );
      const insert = (list: string[] = []) =>
        list.flatMap((key) => (key === clicked ? [key, ...Object.keys(added)] : [key]));
      const parentKey = parentsOf(clicked)[0]!;
      const parent = spec.elements[parentKey]!;
      const next = {
        ...parent,
        children: insert(parent.children),
        ...(parent.slots
          ? {
              slots: Object.fromEntries(
                Object.entries(parent.slots).map(([slot, list]) => [slot, insert(list)]),
              ),
            }
          : {}),
      };
      return { ...spec, elements: { ...spec.elements, ...added, [parentKey]: next } };
    },

    prompt({ rules = [] } = {}) {
      return [
        "You build pages from a company's components.",
        ...RULES,
        ...rules,
        'Reply with a JSON spec: {"root": key, "elements": {key: {"type": component, "props": {}, "children": [keys]}}}. Every key in children must be in elements.' +
          (anyNamedSlots
            ? ' A named slot is filled beside children: "slots": {name: [keys]}.'
            : ""),
        "",
        "Components:",
        ...elements.map(describe),
        ...(Object.keys(actions).length
          ? [
              "",
              "Actions (the page runs these when the user acts in a widget; include the widget if the action would help):",
              ...Object.entries(actions).map(
                ([name, a]) =>
                  `- ${name} — ${a.description} From ${a.on.join(", ")}.` +
                  (a.inPage
                    ? ` The page adds ${a.show!.join(", ")} by itself, so include it only when the user asks for a particular one.`
                    : a.show?.length
                      ? ` The next page must include ${a.show.join(", ")}.`
                      : ""),
              ),
            ]
          : []),
      ].join("\n");
    },

    menu() {
      return elements
        .filter((el) => el.team !== "host")
        .map((el) => `${el.tag} — ${el.description}`)
        .join("\n");
    },

    jsonSchema() {
      const keys = { type: "array", items: { type: "string" } };
      const variants = elements.map((el) => {
        const required = el.attributes.filter((a) => a.required).map((a) => a.name);
        const slots = namedSlots(el);
        return {
          type: "object",
          properties: {
            type: { const: el.tag },
            props: {
              type: "object",
              properties: Object.fromEntries(
                el.attributes.map((a) => [a.name, attributeSchema(a)]),
              ),
              ...(required.length ? { required } : {}),
              additionalProperties: false,
            },
            children: slotsOf(el).includes("default") ? keys : { ...keys, maxItems: 0 },
            ...(slots.length
              ? {
                  slots: {
                    type: "object",
                    properties: Object.fromEntries(slots.map((slot) => [slot, keys])),
                    additionalProperties: false,
                  },
                }
              : {}),
          },
          required: ["type", "props", "children"],
          additionalProperties: false,
        };
      });
      return {
        type: "object",
        properties: {
          root: { type: "string" },
          elements: { type: "object", additionalProperties: { anyOf: variants } },
        },
        required: ["root", "elements"],
      };
    },

    validate(spec, { require = [] } = {}) {
      const checked = jsonRender.validate(spec);
      if (!checked.success) {
        return (checked.error?.issues ?? []).map(
          (issue) => `${issue.path.join("/") || "spec"}: ${issue.message}`,
        );
      }
      const valid = spec as Spec;
      const noRepeat = Object.keys(valid.elements).filter(
        (key) => valid.elements[key]!.repeat === null,
      );
      if (noRepeat.length) {
        return noRepeat.map((key) => `elements/${key}/repeat: needs a statePath, or leave it out`);
      }
      const errors = validateSpec(valid)
        .issues.filter((issue) => issue.severity === "error")
        .map((issue) => issue.message);
      for (const [key, node] of Object.entries(valid.elements)) {
        const slots = slotsOf(byTag.get(node.type)!);
        const filled = Object.keys(node.slots ?? {});
        if (node.children?.length) filled.push("default");
        for (const slot of new Set(filled)) {
          if (!slots.includes(slot))
            errors.push(`elements/${key}: ${node.type} has no ${slot} slot`);
        }
      }
      const loop = cycleIn(valid);
      if (loop) errors.push(`elements/${loop[0]}: contains itself (${loop.join(" → ")})`);
      const present = new Set(typesIn(valid));
      for (const tag of require) {
        if (!present.has(tag)) errors.push(`spec: missing ${tag}`);
      }
      return errors;
    },

    narrow(tags) {
      const keep = new Set(tags);
      return subset(elements.filter((el) => el.team === "host" || keep.has(el.tag)));
    },

    forAction(action, current) {
      const show = actions[action.name]?.show ?? [];
      const widgets = new Set([...show, ...(current ? typesIn(current) : [])]);
      return subset(
        elements.filter((el) =>
          el.team === "host" ? !el.leaf || show.includes(el.tag) : widgets.has(el.tag),
        ),
      );
    },

    turn({ request, context, current, action }) {
      const parts: string[] = [];
      if (context) parts.push(`Context: ${context}`);
      if (current) {
        parts.push(
          "Current page — change only what the user's action or request calls for; " +
            "keep every element that still helps, under the same key and in the same order:",
          JSON.stringify(current),
        );
      }
      const taken = action && actions[action.name];
      if (taken) {
        parts.push(
          `The user chose "${action.name}"` +
            `${Object.keys(action.params ?? {}).length ? ` with ${JSON.stringify(action.params)}` : ""}: ` +
            taken.description +
            (taken.show?.length ? ` The page must include ${taken.show.join(", ")}.` : ""),
        );
      }
      if (request) parts.push(`Request: ${request}`);
      return parts.join("\n\n");
    },
  };
}
