/**
 * Guardrail for the privacy promise: the app source must not contain any API
 * that sends data somewhere or keeps it after the tab closes. If a future
 * change needs one of these, this test fails and the change gets discussed.
 *
 * The built app also ships a Content-Security-Policy (see vite.config.ts)
 * with `connect-src 'none'`, so the browser blocks requests independently.
 */
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const FORBIDDEN: readonly string[] = [
  "fetch(",
  "XMLHttpRequest",
  "WebSocket",
  "EventSource",
  "sendBeacon",
  "localStorage",
  "sessionStorage",
  "indexedDB",
  "document.cookie",
  "serviceWorker",
  "http://",
  "https://",
];

const srcDir = fileURLToPath(new URL("../src/", import.meta.url));
const indexHtml = fileURLToPath(new URL("../index.html", import.meta.url));

describe("no network, no storage", () => {
  const files = [
    ...readdirSync(srcDir).map((name) => ({ name: `src/${name}`, path: `${srcDir}${name}` })),
    { name: "index.html", path: indexHtml },
  ];

  it("finds source files to check", () => {
    expect(files.length).toBeGreaterThan(5);
  });

  for (const file of files) {
    it(`${file.name} uses no network or storage API and no external URL`, () => {
      const text = readFileSync(file.path, "utf8");
      const found = FORBIDDEN.filter((needle) => text.includes(needle));
      expect(found).toEqual([]);
    });
  }
});
