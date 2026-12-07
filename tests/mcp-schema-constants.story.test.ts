import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { story } from "executable-stories-vitest";
import { describe, expect, it } from "vite-plus/test";
import * as schema from "../packages/mcp-apps/src/schema";

// ext-apps is a dependency of the package, not of the repo root.
const packageRequire = createRequire(join(process.cwd(), "packages/mcp-apps/package.json"));
const load = (path: string) => import(pathToFileURL(packageRequire.resolve(path)).href);

describe("spec constants", () => {
  it("match ext-apps", async ({ task }) => {
    story.init(task, { tags: ["mcp", "spec"] });
    const [extApps, extAppsServer] = await Promise.all([
      load("@modelcontextprotocol/ext-apps"),
      load("@modelcontextprotocol/ext-apps/server"),
    ]);

    story.then("every constant equals its ext-apps source");
    expect(schema.MCP_APPS_PROTOCOL_VERSION).toBe(extApps.LATEST_PROTOCOL_VERSION);
    expect(schema.MCP_APPS_MIME).toBe(extApps.RESOURCE_MIME_TYPE);
    expect(schema.RESOURCE_URI_META_KEY).toBe(extApps.RESOURCE_URI_META_KEY);
    expect(schema.EXTENSION_ID).toBe(extAppsServer.EXTENSION_ID);
  });
});
