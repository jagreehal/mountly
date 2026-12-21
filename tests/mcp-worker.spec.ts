import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { createBuilder } from "vite-plus";

/**
 * Build a View from `files` and mount it into a bare page — no server and no
 * origin, exactly what a host's srcdoc iframe gives the View. Inside the repo so
 * framework imports (`vue`) resolve.
 */
async function buildAndMount(
  page: Page,
  files: Record<string, string>,
  plugins: unknown[] = [],
): Promise<void> {
  mkdirSync("test-results", { recursive: true });
  const dir = mkdtempSync(join(process.cwd(), "test-results", "mcp-worker-"));
  try {
    for (const [path, source] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), source);
    }
    writeFileSync(join(dir, "bridge.js"), "");
    // Dynamic: the source uses import.meta, which Playwright's CJS loader rejects statically.
    const { mountlyMcpViews } = await import("../packages/mcp-apps/src/vite/index.js");
    const builder = await createBuilder(
      {
        root: dir,
        logLevel: "silent",
        plugins: [
          ...plugins,
          mountlyMcpViews({
            apps: [
              {
                entry: join(dir, "src/view.ts"),
                uri: "ui://w/view",
                name: "w",
                bridgeRuntimePath: join(dir, "bridge.js"),
              },
            ],
          }),
        ],
      } as never,
      false,
    );
    await builder.buildApp();
    await page.setContent(readFileSync(join(dir, "dist/w.html"), "utf8"));
    await page.evaluate(() => {
      const root = document.createElement("output");
      document.body.append(root);
      (
        globalThis as never as { __mountlyMcpView__: { mount(el: Element): void } }
      ).__mountlyMcpView__.mount(root);
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const WORKER = {
  // A worker with its own import: the inline bundle has to carry the graph.
  "src/double.ts": `export const double = (n: number) => n * 2;`,
  "src/worker.ts": `import { double } from "./double";
self.onmessage = (e: MessageEvent<number>) => self.postMessage("worker " + double(e.data));`,
};

test("a View's module worker runs from inside the single HTML document", async ({ page }) => {
  await buildAndMount(page, {
    ...WORKER,
    "src/view.ts": `const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
// Retired: new Worker(new URL("./deleted.ts", import.meta.url));
const note = "new Worker(new URL('./also-deleted.ts', import.meta.url))";
globalThis.__mountlyMcpView__ = {
  mount(c) { worker.onmessage = (e) => { c.textContent = e.data + " | " + note; }; worker.postMessage(21); },
  unmount() { worker.terminate(); },
};`,
  });
  // Only the real call is rewritten: the comment imports nothing, the string is untouched.
  await expect(page.locator("output")).toHaveText(
    "worker 42 | new Worker(new URL('./also-deleted.ts', import.meta.url))",
  );
});
