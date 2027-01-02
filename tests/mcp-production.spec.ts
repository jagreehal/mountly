import { expect, test } from "@playwright/test";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { story } from "executable-stories-playwright";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { execSync, spawn, type ChildProcess } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "vite";

/**
 * The scaffold as someone would deploy it: built from the packed npm tarballs,
 * installed without devDependencies, and run as its own process.
 */
const REPO = join(__dirname, "..");
const PACKAGES = {
  mountly: "packages/mountly",
  "mountly-react": "packages/adapters/mountly-react",
  "mountly-mcp": "packages/mcp-apps",
};
const UI = { "io.modelcontextprotocol/ui": { mimeTypes: ["text/html;profile=mcp-app"] } };
const ERAS = { "2026-07-28": { pin: "2026-07-28" }, "2025": "legacy" } as const;

const { NODE_ENV: _inherited, ...ENV } = process.env;
const root = mkdtempSync(join(tmpdir(), "mountly-mcp-production-"));
const app = join(root, "app");
const deployed = join(root, "deployed");

function run(command: string, cwd: string): string {
  try {
    return execSync(command, { cwd, env: { ...ENV, CI: "1" }, encoding: "utf8", stdio: "pipe" });
  } catch (error) {
    const { stdout, stderr } = error as { stdout?: string; stderr?: string };
    throw new Error(`Command failed in ${cwd}:\n  ${command}\n${stdout}\n${stderr}`);
  }
}

async function start(env: Record<string, string> = {}) {
  const child = spawn("node", ["serve-http.mjs"], {
    cwd: deployed,
    env: { ...ENV, NODE_ENV: "production", PORT: "0", ...env },
  });
  let output = "";
  const port = await new Promise<number>((resolve, reject) => {
    const read = (chunk: Buffer) => {
      output += String(chunk);
      const listening = /:(\d+)\/mcp/.exec(output);
      if (listening) resolve(Number(listening[1]));
    };
    child.stdout.on("data", read);
    child.stderr.on("data", read);
    child.once("exit", (code) => reject(new Error(`exited with ${code}\n${output}`)));
  });
  return { child, port };
}

async function connect(url: string, era: keyof typeof ERAS) {
  const client = new Client(
    { name: "host", version: "1.0.0" },
    { versionNegotiation: { mode: ERAS[era] }, capabilities: { extensions: UI } },
  );
  await client.connect(new StreamableHTTPClientTransport(new URL(url)));
  return client;
}

const exited = (child: ChildProcess) =>
  new Promise<number | null>((resolve) => child.once("exit", resolve));

test.describe.configure({ mode: "serial" });

test.beforeEach(({}, testInfo) => {
  story.init(testInfo);
});

test.beforeAll(() => {
  test.setTimeout(240_000);
  const tarballs = Object.fromEntries(
    Object.entries(PACKAGES).map(([name, dir]) => {
      const out = run(
        `pnpm pack --json --pack-destination ${JSON.stringify(root)}`,
        join(REPO, dir),
      );
      const { filename } = JSON.parse(out.slice(out.indexOf("{"))) as { filename: string };
      return [name, `file:${filename}`];
    }),
  );
  run(
    `node ${JSON.stringify(join(REPO, "packages/mcp-apps/dist/cli.js"))} create app --dir ${JSON.stringify(app)}`,
    root,
  );
  const packagePath = join(app, "package.json");
  const pkg = JSON.parse(readFileSync(packagePath, "utf8"));
  pkg.dependencies["mountly-mcp"] = tarballs["mountly-mcp"];
  pkg.pnpm = { overrides: tarballs };
  writeFileSync(packagePath, JSON.stringify(pkg, null, 2));
  // mountly-mcp.views.js is for the Worker below.
  const config = join(app, "vite.config.ts");
  writeFileSync(
    config,
    readFileSync(config, "utf8").replace("mountlyMcpViews({", "mountlyMcpViews({ module: true,"),
  );

  run("pnpm install", app);
  run("pnpm typecheck", app);
  run("pnpm build", app);

  for (const path of ["dist", "server.mjs", "serve-http.mjs", "package.json", "pnpm-lock.yaml"]) {
    cpSync(join(app, path), join(deployed, path), { recursive: true });
  }
  run("pnpm install --prod --frozen-lockfile", deployed);
});

test.afterAll(() => rmSync(root, { recursive: true, force: true }));

test("the scaffold renders its View in a sandboxed host", () => {
  test.setTimeout(60_000);
  story.given("an app scaffolded and built from the packed npm packages");
  story.then("its View mounts with content and no accessibility violations");
  run("pnpm exec playwright install chromium", app);
  run("pnpm verify:render", app);
});

for (const era of Object.keys(ERAS) as (keyof typeof ERAS)[]) {
  test(`a deployed server gives a ${era} host its tools and View`, async () => {
    story.given("the app deployed without devDependencies");
    const { child, port } = await start();
    try {
      const client = await connect(`http://127.0.0.1:${port}/mcp`, era);

      story.when("the host lists tools and opens the View");
      const { tools } = await client.listTools();
      const shown = tools.find((tool) => tool.name === "showDashboard");
      const { resourceUri } = shown?._meta?.ui as { resourceUri: string };
      const view = await client.readResource({ uri: resourceUri });

      story.then("it gets the built HTML");
      expect(view.contents[0]).toMatchObject({ mimeType: "text/html;profile=mcp-app" });
      expect((view.contents[0] as { text: string }).text).toContain("mountly-mcp-root");

      story.and("500 overlapping calls each get their own answer");
      const topics = Array.from({ length: 500 }, (_, index) => `topic-${index}`);
      const results = await Promise.all(
        topics.map((topic) => client.callTool({ name: "showDashboard", arguments: { topic } })),
      );
      expect(
        results.map((result) => (result.structuredContent as { topic: string }).topic),
      ).toEqual(topics);

      story.and("arguments that break the schema are refused");
      const refused = await client.callTool({ name: "showDashboard", arguments: { topic: 1 } });
      expect(refused.isError).toBe(true);
    } finally {
      child.kill("SIGKILL");
    }
  });
}

test("a deployed server refuses what it should", async () => {
  const { child, port } = await start();
  const url = `http://127.0.0.1:${port}`;
  try {
    const status = (host: string, path: string) =>
      new Promise((resolve, reject) => {
        request({ port, host: "127.0.0.1", path, method: "POST", headers: { host } }, (res) => {
          res.resume();
          resolve(res.statusCode);
        })
          .on("error", reject)
          .end();
      });

    story.then("a hostname that is not allowed gets 403, but a health check may use any");
    expect(await status("attacker.example", "/mcp")).toBe(403);
    expect(await status("10.0.0.7", "/healthz")).toBe(200);

    story.and("a body over 4 MiB gets 413, and broken JSON 400");
    const post = (body: string) =>
      fetch(`${url}/mcp`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
        },
        body,
      });
    expect((await post(JSON.stringify("x".repeat(5 * 1024 * 1024)))).status).toBe(413);
    expect((await post("{")).status).toBe(400);

    story.and("it still serves the next client");
    const client = await connect(`${url}/mcp`, "2026-07-28");
    expect((await client.listTools()).tools).toHaveLength(2);
  } finally {
    child.kill("SIGKILL");
  }
});

test("a deployed server finishes the call in progress when it is told to stop", async () => {
  story.given("a tool call that takes a second");
  const path = join(deployed, "server.mjs");
  const original = readFileSync(path, "utf8");
  writeFileSync(
    path,
    original.replace(
      "handler: async ({ topic }) => ({",
      'handler: async ({ topic }) => (console.log("called"), await new Promise((done) => setTimeout(done, 1000)), {',
    ),
  );
  const { child, port } = await start();
  try {
    const client = await connect(`http://127.0.0.1:${port}/mcp`, "2026-07-28");
    const called = new Promise((resolve) => child.stdout?.once("data", resolve));
    const call = client.callTool({ name: "showDashboard", arguments: { topic: "deploys" } });
    await called;

    story.when("the process gets SIGTERM during it");
    const exit = exited(child);
    child.kill("SIGTERM");

    story.then("the caller gets the result, and the process exits cleanly");
    expect((await call).structuredContent).toMatchObject({ topic: "deploys" });
    expect(await exit).toBe(0);
  } finally {
    child.kill("SIGKILL");
    writeFileSync(path, original);
  }
});

test("a server whose Views are not built does not start", async () => {
  await expect(
    (async () => {
      renameSync(join(deployed, "dist"), join(root, "dist-aside"));
      try {
        const { child } = await start();
        child.kill("SIGKILL");
      } finally {
        renameSync(join(root, "dist-aside"), join(deployed, "dist"));
      }
    })(),
  ).rejects.toThrow("could not read manifest");
});

test("the documented Worker serves its View from the Cloudflare runtime", async () => {
  test.setTimeout(60_000);
  story.given("the Worker from the docs, built without nodejs_compat");
  writeFileSync(
    join(app, "worker.js"),
    `import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { registerMcpApps } from "mountly-mcp/server";
import views from "./dist/mountly-mcp.views.js";

const handler = createMcpHandler(async () => {
  const server = new McpServer({ name: "tools", version: "1.0.0" });
  await registerMcpApps(server, {
    views: views.map((artifact) => ({ artifact })),
    tools: [
      {
        name: "lookup",
        resourceUri: views[0].uri,
        config: { inputSchema: { type: "object", properties: { id: { type: "string" } } } },
        handler: async ({ id }) => ({ structuredContent: { id } }),
      },
    ],
  });
  return server;
});

export default { fetch: (request) => handler.fetch(request) };
`,
  );
  await build({
    root: app,
    configFile: false,
    logLevel: "error",
    resolve: { conditions: ["workerd", "worker"] },
    ssr: { target: "webworker", noExternal: true, resolve: { conditions: ["workerd", "worker"] } },
    build: { ssr: "worker.js", outDir: "worker-dist", minify: false },
  });
  const worker = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: readFileSync(join(app, "worker-dist/worker.js"), "utf8"),
      compatibilityDate: "2026-12-01",
    }),
  );
  try {
    const url = new URL("/mcp", await worker.ready).href;
    for (const era of Object.keys(ERAS) as (keyof typeof ERAS)[]) {
      story.when(`a ${era} host calls its tool and reads the View`);
      const client = await connect(url, era);
      const result = await client.callTool({ name: "lookup", arguments: { id: "a" } });
      const { resources } = await client.listResources();
      const view = await client.readResource({ uri: resources[0].uri });

      story.then("both come back");
      expect(result.structuredContent).toEqual({ id: "a" });
      expect((view.contents[0] as { text: string }).text).toContain("mountly-mcp-root");
    }
  } finally {
    await worker.dispose();
  }
});
