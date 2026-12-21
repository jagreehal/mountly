import { readFile } from "node:fs/promises";
import {
  MCP_APP_MANIFEST_FILE,
  McpAppConformanceError,
  parseMcpAppSource,
  readMcpAppManifest,
  type ConformanceDiagnostic,
  type McpAppArtifact,
} from "../artifact/index.js";
import { renderMcpAppArtifact } from "./render-artifact.js";

export interface VerifyMcpAppsOptions {
  /** Canonical manifest. Defaults to `dist/mountly-mcp.manifest.json`. */
  manifestPath?: string;
  /**
   * Load each View in a real browser and confirm the View mounts with content.
   *
   * Off by default: it needs Playwright and a Chromium download, which the
   * static checks do not. Turn it on in CI. Everything else here inspects
   * files, and a View can satisfy every file-level check while failing to
   * render — a framework left external, a Node global in the bundle, a bridge
   * that never completes the handshake all produce conforming HTML.
   */
  render?: boolean;
}

export interface McpAppConformanceReport {
  ok: boolean;
  /** Verification tier selected by the caller. */
  mode: "static" | "browser";
  artifacts: ReadonlyArray<McpAppArtifact>;
  diagnostics: ReadonlyArray<ConformanceDiagnostic>;
}

function error(code: string, message: string, source?: string): ConformanceDiagnostic {
  return { severity: "error", code, message, source };
}

function warning(code: string, message: string, source?: string): ConformanceDiagnostic {
  return { severity: "warning", code, message, source };
}

/** Deterministic verification shared by the CLI and downstream CI. */
export async function verifyMcpApps(
  options: VerifyMcpAppsOptions = {},
): Promise<McpAppConformanceReport> {
  const diagnostics: ConformanceDiagnostic[] = [];
  const artifacts: McpAppArtifact[] = [];
  const manifestPath = options.manifestPath ?? `dist/${MCP_APP_MANIFEST_FILE}`;
  try {
    const loaded = await readMcpAppManifest(manifestPath);
    artifacts.push(...loaded.artifacts);
  } catch (caught) {
    if (caught instanceof McpAppConformanceError) diagnostics.push(...caught.diagnostics);
    else
      diagnostics.push(
        error("verify/load", caught instanceof Error ? caught.message : String(caught)),
      );
  }

  for (const artifact of artifacts) {
    try {
      const html = await readFile(artifact.htmlPath, "utf8");
      try {
        parseMcpAppSource({ ...artifact, html });
      } catch (caught) {
        if (!(caught instanceof McpAppConformanceError)) throw caught;
        diagnostics.push(...caught.diagnostics);
      }
      if (!html.includes("ui/initialize") || !html.includes("ui/notifications/initialized")) {
        diagnostics.push(
          error(
            "artifact/bridge",
            "View HTML does not contain the MCP Apps initialization handshake",
            artifact.htmlPath,
          ),
        );
      }
      if (options.render) diagnostics.push(...(await renderMcpAppArtifact(artifact)));
      if (!artifact.declaration.description) {
        diagnostics.push(
          warning(
            "artifact/description",
            `View '${artifact.name}' has no description`,
            manifestPath,
          ),
        );
      }
    } catch (caught) {
      diagnostics.push(
        error(
          "artifact/files",
          caught instanceof Error ? caught.message : String(caught),
          artifact.htmlPath,
        ),
      );
    }
  }

  return {
    ok: !diagnostics.some((diagnostic) => diagnostic.severity === "error"),
    mode: options.render === true ? "browser" : "static",
    artifacts,
    diagnostics,
  };
}

export function formatConformanceReport(report: McpAppConformanceReport): string {
  const lines = report.diagnostics.map((diagnostic) => {
    const marker = diagnostic.severity === "error" ? "ERROR" : "WARN";
    const source = diagnostic.source ? ` (${diagnostic.source})` : "";
    return `${marker} ${diagnostic.code}: ${diagnostic.message}${source}`;
  });
  lines.push(
    `${report.ok ? "PASS" : "FAIL"} ${report.artifacts.length} app artifact${report.artifacts.length === 1 ? "" : "s"} (${report.mode === "browser" ? "browser checks" : "static checks only; pass --render for runtime coverage"})`,
  );
  return `${lines.join("\n")}\n`;
}
