/**
 * Letter wording and merge fields. Templates are plain text: paragraphs are
 * separated by a blank line, and {{field_name}} is replaced with a value.
 * Templates can never inject HTML; all text is escaped when rendered.
 */

export const GIFT_TABLE_FIELD = "gift_table";

/** Fields usable in the letter body. */
export const BODY_FIELDS = [
  "salutation",
  "donor_name",
  "org_name",
  "ein",
  "tax_year",
  "letter_date",
  "gift_count",
  "total_amount",
  "total_goods_services",
  "goods_services_statement",
  "signer_name",
  "signer_title",
  GIFT_TABLE_FIELD,
] as const;

/** Fields usable inside the two goods-or-services statements. */
export const STATEMENT_FIELDS = [
  "salutation",
  "donor_name",
  "org_name",
  "tax_year",
  "total_amount",
  "total_goods_services",
] as const;

export interface LetterTemplates {
  body: string;
  /** Used when the donor received nothing in exchange for any listed gift. */
  noGoodsStatement: string;
  /** Used when at least one listed gift has a goods-or-services value. */
  goodsStatement: string;
}

/**
 * Default wording. This is a starting point, NOT legal or tax advice, and the
 * project makes no claim that it satisfies any substantiation requirement.
 * The nonprofit's own advisor must confirm the wording before letters go out.
 */
export const DEFAULT_TEMPLATES: LetterTemplates = {
  body: [
    "Dear {{salutation}},",
    "Thank you for your generous support of {{org_name}} during {{tax_year}}. This letter acknowledges the contributions we received from you, listed below.",
    "{{gift_table}}",
    "{{goods_services_statement}}",
    "{{org_name}} is a tax-exempt organization under Section 501(c)(3) of the Internal Revenue Code. Our Employer Identification Number (EIN) is {{ein}}. Please keep this letter with your tax records.",
    "With gratitude,",
  ].join("\n\n"),
  noGoodsStatement:
    "{{org_name}} did not provide any goods or services in exchange for these contributions.",
  goodsStatement:
    "In exchange for the contributions listed above, {{org_name}} provided goods or services with an estimated total value of {{total_goods_services}}, itemized in the table. The amount of a contribution that is deductible for federal income tax purposes is limited to the amount contributed in excess of the value of goods or services received.",
};

const FIELD_PATTERN = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

/** Field names used in `template` that are not in `allowed`, de-duplicated, in order of appearance. */
export function findUnknownFields(template: string, allowed: readonly string[]): string[] {
  const unknown: string[] = [];
  for (const match of template.matchAll(FIELD_PATTERN)) {
    const name = match[1] ?? "";
    if (!allowed.includes(name) && !unknown.includes(name)) {
      unknown.push(name);
    }
  }
  return unknown;
}

/**
 * Replaces every {{field}} found in `values`. Single pass: text inserted from
 * a value is never scanned again, so a donor named "{{ein}}" stays literal.
 */
export function fillTemplate(template: string, values: ReadonlyMap<string, string>): string {
  return template.replace(FIELD_PATTERN, (whole: string, name: string) => values.get(name) ?? whole);
}

/** Splits a template into paragraphs on blank lines. */
export function splitParagraphs(template: string): string[] {
  return template
    .replace(/\r\n?/g, "\n")
    .split(/\n[ \t]*\n/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph !== "");
}

export function isGiftTableParagraph(paragraph: string): boolean {
  return /^\{\{\s*gift_table\s*\}\}$/.test(paragraph);
}
