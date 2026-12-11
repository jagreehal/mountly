import { readdir, readFile } from "node:fs/promises";
import { loadCatalog } from "mountly-compose";
import { fill, SAMPLE_VALUES } from "./fill.js";

/** Check every page against what the teams publish now. Run it before deploying a page or a team. */
const catalog = await loadCatalog(new URL("../registry.json", import.meta.url));
for (const name of (await readdir(new URL(".", import.meta.url))).filter((f) =>
  f.endsWith(".json"),
)) {
  let errors;
  try {
    const page = fill(await readFile(new URL(name, import.meta.url), "utf8"), SAMPLE_VALUES);
    errors = catalog.validate(page);
  } catch (error) {
    errors = [error.message];
  }
  console.log(errors.length ? `${name}\n  ${errors.join("\n  ")}` : `${name} ok`);
  if (errors.length) process.exitCode = 1;
}
