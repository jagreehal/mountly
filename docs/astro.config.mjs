import { defineConfig } from "astro/config";
import starlight from "@astrojs/starlight";

const BASE_PATH = "/mountly";

export default defineConfig({
  site: "https://jagreehal.github.io",
  base: BASE_PATH,
  integrations: [
    starlight({
      title: "mountly",
      description:
        "Your components, on someone else's page — behind one script tag, or on a runtime you host.",
      logo: {
        src: "./public/logo.svg",
        replacesTitle: false,
      },
      social: [
        {
          icon: "github",
          label: "GitHub",
          href: "https://github.com/jagreehal/mountly",
        },
      ],
      customCss: ["./src/styles/theme.css"],
      head: [
        {
          tag: "meta",
          attrs: { name: "theme-color", content: "#1d1815" },
        },
        {
          tag: "link",
          attrs: { rel: "preconnect", href: "https://fonts.googleapis.com" },
        },
        {
          tag: "link",
          attrs: {
            rel: "preconnect",
            href: "https://fonts.gstatic.com",
            crossorigin: "",
          },
        },
      ],
      sidebar: [
        {
          label: "Start here",
          items: [
            { label: "Introduction", slug: "getting-started/introduction" },
            {
              label: "Embeds or runtime?",
              slug: "getting-started/embeds-or-runtime",
            },
            { label: "Positioning", slug: "getting-started/positioning" },
            {
              label: "When not to use mountly",
              slug: "concepts/when-not-to-use",
            },
          ],
        },
        {
          label: "Embeds",
          items: [
            { label: "Script-tag embeds", slug: "concepts/script-embeds" },
            { label: "Composing pages", slug: "concepts/composing-pages" },
          ],
        },
        {
          label: "Runtime",
          items: [
            { label: "Quick start", slug: "getting-started/quick-start" },
            { label: "How it works", slug: "getting-started/how-it-works" },
            { label: "Installation", slug: "getting-started/installation" },
            {
              label: "Choosing an architecture",
              slug: "getting-started/choosing-an-architecture",
            },
          ],
        },
        {
          label: "MCP Apps",
          items: [
            { label: "Overview", slug: "mcp-apps" },
            { label: "Agent Skills", slug: "mcp-apps/agent-skills" },
            { label: "Quick start", slug: "mcp-apps/quick-start" },
            { label: "Mountly vs ext-apps", slug: "mcp-apps/vs-ext-apps" },
            { label: "Host matrix", slug: "mcp-apps/host-matrix" },
            {
              label: "Build and artifacts",
              slug: "mcp-apps/build-and-artifacts",
            },
            {
              label: "Production integration",
              slug: "mcp-apps/production-integration",
            },
            {
              label: "Development and verification",
              slug: "mcp-apps/development-and-verification",
            },
            { label: "How it works", slug: "mcp-apps/how-it-works" },
            { label: "Canonical examples", slug: "mcp-apps/examples" },
          ],
        },
        {
          label: "Concepts",
          items: [
            {
              label: "Why mountly",
              slug: "concepts/why-mountly",
            },
            {
              label: "Components, widgets, features",
              slug: "concepts/vocabulary",
            },
            { label: "Triggers", slug: "concepts/triggers" },
            { label: "Lifecycle", slug: "concepts/lifecycle" },
            { label: "Cookbook", slug: "concepts/cookbook" },
            { label: "Styling", slug: "concepts/styling" },
            { label: "Multi-widget bundles", slug: "concepts/multi-widget" },
            { label: "Caching", slug: "concepts/caching" },
            { label: "Distribution", slug: "concepts/distribution" },
            { label: "Islands architecture", slug: "concepts/islands" },
            { label: "Microfrontends", slug: "concepts/microfrontends" },
            { label: "When to frame", slug: "concepts/when-to-frame" },
            { label: "Frame protocols", slug: "concepts/frame-protocols" },
            { label: "Same-origin proxy", slug: "concepts/same-origin-proxy" },
            { label: "Manifest & host shells", slug: "concepts/manifest-hosts" },
            { label: "Vertical codebase", slug: "concepts/vertical-codebase" },
            { label: "Custom element", slug: "concepts/custom-element" },
            { label: "Predictive prefetch", slug: "concepts/prefetch" },
            { label: "Devtools panel", slug: "concepts/devtools" },
            {
              label: "When not to use mountly",
              slug: "concepts/when-not-to-use",
            },
            {
              label: "Generative UI (advanced)",
              slug: "concepts/generative-ui",
            },
          ],
        },
        {
          label: "Frameworks",
          items: [
            { label: "React", slug: "frameworks/react" },
            { label: "Vue", slug: "frameworks/vue" },
            { label: "Svelte", slug: "frameworks/svelte" },
            { label: "Plain HTML", slug: "frameworks/plain-html" },
            { label: "Tailwind", slug: "frameworks/tailwind" },
          ],
        },
        {
          label: "API reference",
          items: [
            {
              label: "createOnDemandFeature",
              slug: "api/create-on-demand-feature",
            },
            { label: "createWidget", slug: "api/create-widget" },
            { label: "installRuntime", slug: "api/install-runtime" },
            { label: "Custom element", slug: "api/custom-element" },
            { label: "Custom triggers", slug: "api/trigger-plugins" },
            { label: "Data source", slug: "api/data-source" },
            { label: "URL state", slug: "api/url-state" },
            { label: "Event bus", slug: "api/event-bus" },
            { label: "Test helpers", slug: "api/test-helpers" },
            { label: "Analytics", slug: "api/analytics" },
          ],
        },
        {
          label: "Examples",
          items: [{ label: "Live examples", slug: "examples" }],
        },
      ],
    }),
  ],
});
