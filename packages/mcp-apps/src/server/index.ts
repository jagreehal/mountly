/**
 * The Node entry: Views may be paths on disk. Runtimes without a filesystem
 * (Cloudflare Workers) resolve `mountly-mcp/server` to `./workers.js` instead,
 * through the `workerd` and `worker` export conditions.
 */
import { readFile } from "node:fs/promises";
import { parseMcpAppSource } from "../artifact/index.js";
import {
  createMcpAppServer,
  installDiskViewLoader,
  type CreateMcpAppServerOptions,
  type RunningMcpAppServer,
} from "./core.js";

installDiskViewLoader(async (artifact) => {
  const html = await readFile(artifact.htmlPath, "utf8");
  parseMcpAppSource({ ...artifact, html });
  return { artifact, html };
});

export {
  EXTENSION_ID,
  RESOURCE_MIME_TYPE,
  createMcpAppServer,
  registerMcpApps,
  type CreateMcpAppServerOptions,
  type McpAppToolConfig,
  type McpAppToolRegistration,
  type McpAppToolResult,
  type McpAppViewRegistration,
  type RegisterMcpAppsOptions,
  type RegisteredMcpApps,
  type RunningMcpAppServer,
} from "./core.js";

export async function serveStdio(options: CreateMcpAppServerOptions): Promise<RunningMcpAppServer> {
  const { StdioServerTransport } = await import("@modelcontextprotocol/server/stdio");
  const server = createMcpAppServer(options);
  await server.listen(new StdioServerTransport());
  return server;
}
