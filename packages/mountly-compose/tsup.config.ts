import { defineConfig } from "tsup";

// Declarations come from `tsc` in the build script: TypeScript 7 removed the
// classic compiler API that tsup's dts step (rollup-plugin-dts) needs.

export default defineConfig([
  { entry: ["src/index.ts", "src/react.ts"], format: ["esm"], clean: true },
  // For an import map: json-render and zod inside, React shared with the teams' embeds.
  {
    entry: ["src/browser.ts"],
    format: ["esm"],
    clean: false,
    minify: true,
    platform: "browser",
    noExternal: [/^@json-render\//, /^zod/],
    external: ["react", "react-dom", "react/jsx-runtime"],
    define: { "process.env.NODE_ENV": '"production"' },
  },
]);
