import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import config from "./site.config.json" with { type: "json" };

export default defineConfig({
  site: config.siteUrl,
  trailingSlash: "always",
  // Astro 7's default drops the spaces between inline elements.
  compressHTML: true,
  integrations: [sitemap()],
  build: { inlineStylesheets: "always" },
  // Keeps small scripts as cached files instead of inlining them.
  vite: { build: { assetsInlineLimit: 0 } },
  // Astro's default, 4321, belongs to another app on Sam's Mac.
  server: { port: 4330 },
});
