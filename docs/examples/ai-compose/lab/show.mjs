// node lab/show.mjs <results.json> — one line per run: the page it composed.
import { readFileSync } from "node:fs";
const s = (spec, key) => {
  const el = spec.elements[key];
  return (
    el.type +
    (Object.keys(el.props).length ? JSON.stringify(el.props) : "") +
    (el.children?.length ? `[${el.children.map((child) => s(spec, child)).join(", ")}]` : "")
  );
};
for (const file of process.argv.slice(2)) {
  for (const r of JSON.parse(readFileSync(file, "utf8"))) {
    console.log(
      `${r.model} ${r.strategy} p${r.prompt} ${r.correct ? "✓" : "✗"} ${r.errors?.join("; ") ?? r.error ?? ""}\n   ${r.spec ? s(r.spec, r.spec.root) : ""}`,
    );
  }
}
