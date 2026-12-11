import { experimental_composeSpec } from "@json-render/core";
import { typesIn } from "mountly-compose";

const BASE = process.env.HOSTED_BASE_URL ?? "https://opencode.ai/zen/go/v1";
const sessionId = crypto.randomUUID();

/** Ask an OpenAI-compatible host. Run with `node --env-file=…` so the key stays out of the repo. */
export async function complete(request) {
  const key = process.env.HOSTED_API_KEY ?? process.env.OPENCODE_API_KEY;
  if (!key) throw new Error("set HOSTED_API_KEY or OPENCODE_API_KEY");
  const res = await fetch(`${BASE}/chat/completions`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
      // opencode.ai requires a session header; other hosts ignore it.
      "x-opencode-session": sessionId,
    },
    body: JSON.stringify({
      temperature: 0,
      // Without this, some models write over a thousand reasoning tokens per answer.
      reasoning_effort: "none",
      ...request,
    }),
  });
  if (!res.ok) throw new Error(`hosted ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

/** One reply that follows a JSON Schema. */
export async function chat(model, messages, format) {
  const body = await complete({
    model,
    messages,
    response_format: { type: "json_schema", json_schema: { name: "reply", schema: format } },
  });
  return {
    text: body.choices?.[0]?.message?.content ?? "",
    inputTokens: body.usage?.prompt_tokens ?? null,
  };
}

/** A host may ignore the schema and wrap the JSON in a code fence. The outermost object is the answer. */
export function parseJson(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end < start) throw new Error(`no JSON object in: ${text.slice(0, 80)}`);
  return JSON.parse(text.slice(start, end + 1));
}

/** Jev answers the composer's choice questions natively. */
export async function jevEvaluator(usage) {
  const { createTypeSafeAi } = await import("@ai-sdk/typesafe-ai");
  const { experimental_evaluate: evaluate } = await import("ai");
  const model = createTypeSafeAi({ apiKey: process.env.TYPESAFE_API_KEY }).evaluationModel(
    "jev-latest",
  );
  return async ({ state, questions, signal }) => {
    const result = await evaluate({
      model,
      state: JSON.parse(JSON.stringify(state)),
      questions,
      abortSignal: signal,
    });
    usage.push(result.usage.inputTokens ?? null);
    return {
      answers: Object.fromEntries(
        Object.entries(result.answers).map(([name, answer]) => [
          name,
          { choice: answer.choice, confidence: answer.probabilities?.[answer.choice] },
        ]),
      ),
      usage: { inputTokens: result.usage.inputTokens },
    };
  };
}

const contextText = (context) =>
  `Signed-in customer: ${context.customerId}. Orders: ${context.orders
    .map((o) => `${o.id} (${o.status})`)
    .join(", ")}.`;

/** The user message: context, the page on screen and any action, then the request. */
const userMessage = ({ full, catalog, prompt, context, current, action }) =>
  (full ?? catalog).turn({ request: prompt, context: contextText(context), current, action });

/** 1. A json-render spec, written against the catalog's short prompt and schema. */
export async function constrained(args) {
  const { model, catalog, require = [] } = args;
  const messages = [
    { role: "system", content: catalog.prompt() },
    { role: "user", content: userMessage(args) },
  ];
  const reply = await chat(model, messages, catalog.jsonSchema());
  let errors;
  try {
    const spec = parseJson(reply.text);
    errors = catalog.validate(spec, { require });
    if (!errors.length) return { spec, inputTokens: reply.inputTokens };
  } catch (error) {
    errors = [String(error.message ?? error)];
  }
  // One more turn: the validator's own words are the clearest correction.
  messages.push(
    { role: "assistant", content: reply.text },
    {
      role: "user",
      content: `That page cannot be used:\n${errors.join("\n")}\nReply with the corrected spec.`,
    },
  );
  const retry = await chat(model, messages, catalog.jsonSchema());
  return {
    spec: parseJson(retry.text),
    inputTokens: (reply.inputTokens ?? 0) + (retry.inputTokens ?? 0),
    calls: 2,
  };
}

/**
 * Candidates derived from the catalog and the request context, with no
 * per-widget code: `*-id` attributes are filled from context records, and an
 * enum or boolean attribute becomes mutually exclusive variants.
 */
export function candidatesFor(elements, context, params = {}) {
  const out = [
    { id: "stack", description: "Page column", element: { type: "ui-stack", props: {} } },
    {
      id: "grid",
      description: "Side-by-side row of related widgets",
      element: { type: "ui-grid", props: { columns: 2 } },
      root: false,
      maxUses: 2,
    },
  ];
  for (const el of elements) {
    if (el.team === "host") continue;
    let variants = [{ props: {}, notes: [] }];
    for (const a of el.attributes) {
      let options;
      // An action's params fill the matching attribute: `invoiceId` → `invoice-id`.
      const param = params[a.name.replace(/-([a-z])/g, (_, c) => c.toUpperCase())];
      if (param !== undefined) options = [[param, ""]];
      else if (a.name === "customer-id") options = [[context.customerId, ""]];
      else if (a.name === "order-id")
        options = context.orders.map((o) => [o.id, `order ${o.id} (${o.status})`]);
      else if (a.values) options = a.values.map((v) => [v, `${a.name}=${v}`]);
      else if (a.type === "boolean")
        options = [
          [false, ""],
          [true, a.description || a.name],
        ];
      else continue; // free text cannot be chosen, only generated
      variants = variants.flatMap((v) =>
        options.map(([value, note]) => ({
          props: { ...v.props, [a.name]: value },
          notes: note ? [...v.notes, note] : v.notes,
        })),
      );
    }
    // An id nothing supplies yet, such as an invoice the user has not picked.
    if (el.attributes.some((a) => a.required && variants[0].props[a.name] === undefined)) continue;
    const exclusive = variants.length > 1 && !el.attributes.some((a) => a.name === "order-id");
    variants.forEach((v, i) =>
      out.push({
        id: `${el.tag}${variants.length > 1 ? `-${i}` : ""}`,
        description: `${el.description}${v.notes.length ? ` [${v.notes.join(", ")}]` : ""}`,
        element: { type: el.tag, props: v.props },
        root: false,
        ...(exclusive ? { resource: el.tag } : {}),
      }),
    );
  }
  return out;
}

export function chatEvaluator(model, usage) {
  return async ({ state, questions }) => {
    const { text, inputTokens } = await chat(
      model,
      [
        {
          role: "system",
          content:
            "Answer each question by choosing exactly one of its criteria keys. Reply as a JSON object mapping question name to the chosen key.",
        },
        { role: "user", content: JSON.stringify({ state, questions }, null, 1) },
      ],
      {
        type: "object",
        properties: Object.fromEntries(
          Object.entries(questions).map(([name, q]) => [
            name,
            { type: "string", enum: Object.keys(q.criteria) },
          ]),
        ),
        required: Object.keys(questions),
      },
    );
    usage.push(inputTokens);
    const picked = parseJson(text);
    return {
      answers: Object.fromEntries(Object.keys(questions).map((q) => [q, { choice: picked[q] }])),
      usage: { inputTokens: inputTokens ?? undefined },
    };
  };
}

/** 2. json-render's experimental composer: the model only chooses among prepared candidates. */
export async function choose(args) {
  const { model, context, catalog } = args;
  const usage = [];
  let result;
  for await (const event of experimental_composeSpec({
    catalog: catalog.jsonRender,
    candidates: candidatesFor(catalog.elements, context, args.action?.params),
    // The composer takes one request string; the action and current page ride in it.
    prompt: (args.full ?? catalog).turn({
      request: args.prompt,
      current: args.current,
      action: args.action,
    }),
    context: { customer: contextText(context) },
    evaluate: model === "jev" ? await jevEvaluator(usage) : chatEvaluator(model, usage),
    maxSteps: 8,
  })) {
    if (event.type === "complete") result = event;
  }
  if (!result?.spec) throw new Error(`composer stopped: ${result?.stopReason}`);
  return {
    spec: result.spec,
    inputTokens: usage.reduce((a, b) => a + (b ?? 0), 0),
    calls: usage.length,
  };
}

/**
 * 3. Two passes, for catalogs too big to send whole: pick up to five tags from
 * one-line descriptions, then compose from only those.
 */
export async function shortlist(args) {
  const { model, catalog, current } = args;
  // A host action already says what to draw on: no selection pass needed.
  if (args.action) return constrained(args);
  const tags = catalog.elements.filter((el) => el.team !== "host").map((el) => el.tag);
  const pick = await chat(
    model,
    [
      {
        role: "system",
        content: `Pick the widgets (at most 5) a page answering the user needs. Only what is asked for.\n\n${catalog.menu()}`,
      },
      { role: "user", content: userMessage(args) },
    ],
    {
      type: "object",
      properties: {
        tags: { type: "array", items: { type: "string", enum: tags }, maxItems: 5 },
      },
      required: ["tags"],
    },
  );
  const chosen = tags.filter((tag) => pick.text.includes(tag));
  // Whatever is on the page stays available, so an edit can keep it.
  const onPage = current ? typesIn(current) : [];
  const out = await constrained({ ...args, catalog: catalog.narrow([...chosen, ...onPage]) });
  return {
    ...out,
    inputTokens: (pick.inputTokens ?? 0) + (out.inputTokens ?? 0),
    calls: 1 + (out.calls ?? 1),
  };
}

/**
 * On an action turn: the catalog scoped to that action (no free text unless it
 * shows some) and the widgets the page must include. Otherwise the whole catalog.
 */
export function scope({ catalog, current, action }) {
  return action
    ? {
        catalog: catalog.forAction(action, current),
        require: catalog.actions[action.name]?.show ?? [],
      }
    : { catalog, require: [] };
}

/** Every strategy answers an action turn from the same scoped catalog. */
export const STRATEGIES = Object.fromEntries(
  Object.entries({ constrained, shortlist, choose }).map(([name, run]) => [
    name,
    (args) => run({ ...args, full: args.catalog, ...scope(args) }),
  ]),
);
