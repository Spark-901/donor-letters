/**
 * Settings file: lets a nonprofit keep its organization details, wording and
 * options between sessions WITHOUT the app storing anything. The user saves a
 * small JSON file to their own computer and loads it next time. File in, file
 * out; the app still remembers nothing.
 *
 * The file holds no donor data.
 */
import { z } from "zod";
import { optionsSchema, type Options, type OrganizationInput } from "./schema";
import type { LetterTemplates } from "./template";

const text = (max: number) => z.string().max(max);

export const settingsFileSchema = z.object({
  format: z.literal("donor-letters-settings"),
  version: z.literal(1),
  organization: z.object({
    legalName: text(500),
    ein: text(50),
    address: text(1000),
    signerName: text(500),
    signerTitle: text(500),
    taxYear: text(10),
    letterDate: text(20),
    logoDataUrl: text(1_500_000),
  }),
  templates: z.object({
    body: text(20_000),
    noGoodsStatement: text(5000),
    goodsStatement: text(5000),
  }),
  options: optionsSchema,
});

export interface Settings {
  organization: OrganizationInput;
  templates: LetterTemplates;
  options: Options;
}

export function serializeSettings(settings: Settings): string {
  const file: z.input<typeof settingsFileSchema> = {
    format: "donor-letters-settings",
    version: 1,
    organization: settings.organization,
    templates: settings.templates,
    options: settings.options,
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}

export type ParsedSettings = { ok: true; settings: Settings } | { ok: false; message: string };

export function parseSettings(fileText: string): ParsedSettings {
  let json: unknown;
  try {
    json = JSON.parse(fileText);
  } catch {
    return { ok: false, message: "This is not a Donor Letters settings file (it is not JSON)." };
  }
  const result = settingsFileSchema.safeParse(json);
  if (!result.success) {
    const first = result.error.issues[0];
    const where = first === undefined ? "" : ` (${first.path.join(".")}: ${first.message})`;
    return { ok: false, message: `This is not a usable Donor Letters settings file${where}.` };
  }
  const { organization, templates, options } = result.data;
  return { ok: true, settings: { organization, templates, options } };
}
