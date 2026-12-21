import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { createReleaseServer } from "./server.mjs";

const server = await createReleaseServer();
await server.connect(new StdioServerTransport());
