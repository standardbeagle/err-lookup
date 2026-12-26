import { defineConfig } from "astro/config";

// ErrScout (errscout.com): a second, fully static site built from this package.
// It has its own source tree, output directory and Pages project, so nothing
// here can change what astro.config.mjs builds for errors.standardbeagle.com.
export default defineConfig({
  site: "https://errscout.com",
  srcDir: "./errscout",
  publicDir: "./errscout/public",
  outDir: process.env.ERRSCOUT_OUT_DIR || "./dist-errscout",
  output: "static",
  trailingSlash: "always",
  build: { format: "directory", inlineStylesheets: "never" },
  // Scripts stay external files so the Content-Security-Policy in
  // public/_headers can forbid inline ones.
  vite: { build: { assetsInlineLimit: 0 } },
  compressHTML: true,
});
