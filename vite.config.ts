import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { CSP_META } from "./csp.ts";

// The policy is applied at build time only: the Vite dev server needs a
// websocket and injected styles for hot reload.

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
            attrs: { "http-equiv": "Content-Security-Policy", content: CSP_META },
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
