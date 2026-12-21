import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { story } from "executable-stories-vitest";
import { describe, expect, it } from "vite-plus/test";
import { writeMcpAppManifest } from "../packages/mcp-apps/src/artifact/index";
import { buildMcpResource } from "../packages/mcp-apps/src/build/index";
import { formatConformanceReport, verifyMcpApps } from "../packages/mcp-apps/src/testing/index";

async function fixture(dir: string, description?: string, name = "dashboard") {
  const entry = join(dir, "view.js");
  const bridge = join(dir, "bridge.js");
  writeFileSync(entry, "globalThis.__mountlyMcpView__ = { mount(){}, unmount(){} };", "utf8");
  writeFileSync(bridge, "/* ui/initialize ui/notifications/initialized */", "utf8");
  return buildMcpResource({
    entry,
    bridgeRuntimePath: bridge,
    output: join(dir, `weather_${name}.html`),
    uri: `ui://weather/${name}`,
    name: `weather_${name}`,
    description,
  });
}

describe("MCP Apps conformance", () => {
  it("verifies a canonical manifest deterministically and offline", async ({ task }) => {
    story.init(task, { tags: ["mcp", "conformance"] });
    const dir = mkdtempSync(join(tmpdir(), "mountly-mcp-verify-"));
    const built = await fixture(dir, "Weather dashboard");
    const manifestPath = join(dir, "mountly-mcp.manifest.json");
    await writeMcpAppManifest(manifestPath, [built.artifact]);

    const report = await verifyMcpApps({ manifestPath });

    expect(report.ok).toBe(true);
    expect(report.artifacts.map((artifact) => artifact.uri)).toEqual(["ui://weather/dashboard"]);
    expect(report.mode).toBe("static");
    expect(report.diagnostics.map((diagnostic) => diagnostic.code)).not.toContain(
      "artifact/not-rendered",
    );
    expect(formatConformanceReport(report)).toContain("static checks only");
    expect(formatConformanceReport(report)).toContain("PASS 1 app artifact");
    rmSync(dir, { recursive: true });
  });

  it("keeps advisory diagnostics as warnings for --strict consumers", async ({ task }) => {
    story.init(task, { tags: ["mcp", "conformance", "strict"] });
    const dir = mkdtempSync(join(tmpdir(), "mountly-mcp-verify-warning-"));
    const built = await fixture(dir);
    const manifestPath = join(dir, "mountly-mcp.manifest.json");
    await writeMcpAppManifest(manifestPath, [built.artifact]);

    const report = await verifyMcpApps({ manifestPath });

    expect(report.ok).toBe(true);
    expect(report.diagnostics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          severity: "warning",
          code: "artifact/description",
          source: manifestPath,
        }),
      ]),
    );
    rmSync(dir, { recursive: true });
  });

  it("continues after broken artifacts", async ({ task }) => {
    story.init(task, { tags: ["mcp", "conformance", "diagnostics"] });
    const dir = mkdtempSync(join(tmpdir(), "mountly-mcp-verify-broken-"));
    const one = await fixture(dir, "One", "one");
    const two = await fixture(dir, "Two", "two");
    const manifestPath = join(dir, "mountly-mcp.manifest.json");
    await writeMcpAppManifest(manifestPath, [one.artifact, two.artifact]);
    rmSync(one.htmlPath);
    rmSync(two.htmlPath);

    const broken = await verifyMcpApps({ manifestPath });

    expect(broken.ok).toBe(false);
    expect(broken.diagnostics.map((diagnostic) => diagnostic.code)).toEqual([
      "artifact/files",
      "artifact/files",
    ]);
    rmSync(dir, { recursive: true });
  });
});
