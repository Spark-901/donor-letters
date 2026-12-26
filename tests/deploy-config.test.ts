/**
 * Guardrail: the one-click Vercel deploy must ship the same lock-down as the
 * built page. vercel.json is plain JSON and cannot import csp.ts, so this
 * test is what keeps the two in step.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { CSP_HEADER } from "../csp.ts";

const vercelConfigSchema = z.object({
  outputDirectory: z.literal("dist"),
  buildCommand: z.string(),
  headers: z.array(
    z.object({
      source: z.string(),
      headers: z.array(z.object({ key: z.string(), value: z.string() })),
    }),
  ),
});

const config = vercelConfigSchema.parse(
  JSON.parse(readFileSync(fileURLToPath(new URL("../vercel.json", import.meta.url)), "utf8")),
);

describe("vercel.json", () => {
  const everyPath = config.headers.find((rule) => rule.source === "/(.*)");
  const header = (key: string): string | undefined =>
    everyPath?.headers.find((entry) => entry.key === key)?.value;

  it("sends the same Content-Security-Policy as csp.ts on every path", () => {
    expect(header("Content-Security-Policy")).toBe(CSP_HEADER);
  });

  it("blocks all network requests from the page", () => {
    expect(header("Content-Security-Policy")).toContain("connect-src 'none'");
  });

  it("sends the other hardening headers", () => {
    expect(header("X-Content-Type-Options")).toBe("nosniff");
    expect(header("X-Frame-Options")).toBe("DENY");
    expect(header("Referrer-Policy")).toBe("no-referrer");
  });

  it("runs the full build (type-check included)", () => {
    expect(config.buildCommand).toBe("npm run build");
  });
});
