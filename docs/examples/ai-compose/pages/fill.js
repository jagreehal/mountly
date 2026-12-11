/** What a page may ask the host for. A real host reads these from its session. */
export const SAMPLE_VALUES = { customerId: "cus_ada", latestOrderId: "ord_77" };

/** Parse a page, replacing each `"$name"` with the host's value for it. */
export function fill(json, values) {
  return JSON.parse(json, (_key, value) => {
    const name = typeof value === "string" && /^\$([a-z]\w*)$/i.exec(value)?.[1];
    if (!name) return value;
    if (!Object.hasOwn(values, name)) throw new Error(`the host has no value for "$${name}"`);
    return values[name];
  });
}
