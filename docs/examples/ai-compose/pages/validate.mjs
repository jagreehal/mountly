import { readdir, readFile } from "node:fs/promises";
import { loadCatalog } from "mountly-compose";

/** Check every page against what the teams publish now. Run it before deploying a page or a team. */
const catalog = await loadCatalog(new URL("../registry.json", import.meta.url));
const read = async (name) => JSON.parse(await readFile(new URL(name, import.meta.url), "utf8"));
const hostState = await read("state.json");

/** Each value under this key, anywhere in the page. */
const valuesOf = (node, key) =>
  node && typeof node === "object"
    ? Object.entries(node).flatMap(([k, v]) => (k === key ? [v] : valuesOf(v, key)))
    : [];

for (const name of await readdir(new URL(".", import.meta.url))) {
  if (!name.endsWith(".json") || name === "state.json") continue;
  const page = await read(name);
  const errors = catalog.validate(
    page.state ? { ...page, state: { ...page.state, ...hostState } } : page,
  );
  // A misspelt path reads as undefined, so check each against what sets it:
  // the host, the page's own state, an action, or the last widget event.
  const known = new Set(["event", ...Object.keys({ ...hostState, ...page.state })]);
  for (const path of valuesOf(valuesOf(page, "params"), "statePath")) known.add(path.split("/")[1]);
  // An `$item` path is relative to the repeat around it.
  const repeats = valuesOf(page, "repeat").map((repeat) => repeat.statePath);
  const reads = [...valuesOf(page, "$state"), ...repeats.filter((p) => typeof p === "string")];
  for (const path of reads) {
    if (!known.has(path.split("/")[1])) errors.push(`nothing sets ${path}`);
  }
  console.log(errors.length ? `${name}\n  ${errors.join("\n  ")}` : `${name} ok`);
  if (errors.length) process.exitCode = 1;
}
