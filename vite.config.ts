import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

/**
 * Content-Security-Policy for the built app. `connect-src 'none'` makes the
 * browser itself refuse any network request the page might try to make, so
 * "data never leaves the browser" is enforced, not just promised.
 *
 * Applied at build time only: the Vite dev server needs a websocket and
 * injected styles for hot reload.
 */
const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "connect-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

function cspPlugin(): Plugin {
  return {
    name: "donor-letters-csp",
    apply: "build",
    transformIndexHtml(html) {
      return {
        html,
        tags: [
          {
            tag: "meta",
            attrs: { "http-equiv": "Content-Security-Policy", content: CSP },
            injectTo: "head-prepend",
          },
        ],
      };
    },
  };
}

export default defineConfig({
  // Relative asset paths so the built folder works from any static host path.
  base: "./",
  plugins: [cspPlugin()],
  build: {
    modulePreload: { polyfill: false },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
  },
});
