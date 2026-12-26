import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { GenerateInput } from "../src/generate";
import type { OrganizationInput } from "../src/schema";
import { DEFAULT_TEMPLATES } from "../src/template";

/** Invented organization. EIN prefix 00 is never issued. */
export const TEST_ORGANIZATION: OrganizationInput = {
  legalName: "Riverbend Neighborhood Pantry, Inc.",
  ein: "001234567",
  address: "410 Example Avenue\nMemphis, TN 38100",
  signerName: "Jordan Ellery",
  signerTitle: "Executive Director",
  taxYear: "2026",
  letterDate: "2027-01-15",
  logoDataUrl: "",
};

/** A 1x1 transparent PNG. */
export const TINY_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

export function readFixture(name: string): string {
  // fileURLToPath, not URL.pathname: the checkout path may contain spaces.
  return readFileSync(fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url)), "utf8");
}

export function inputFor(
  fixture: string,
  organization: Partial<OrganizationInput> = {},
): GenerateInput {
  return {
    csvText: readFixture(fixture),
    organization: { ...TEST_ORGANIZATION, ...organization },
    templates: DEFAULT_TEMPLATES,
  };
}
