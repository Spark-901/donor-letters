/**
 * The whole pipeline in one pure function: inputs in, letters HTML (or a list
 * of problems) out. The browser UI and the tests both call exactly this.
 *
 * Rule: if anything is wrong with any row, no letters are produced. A letter
 * with a silently missing gift is worse than no letter.
 */
import { groupByDonor, namesWithSeveralAddresses } from "./donors";
import { readGifts } from "./gifts";
import type { Problem } from "./problems";
import { renderLetters } from "./render";
import { organizationSchema, type OrganizationInput } from "./schema";
import {
  BODY_FIELDS,
  GIFT_TABLE_FIELD,
  STATEMENT_FIELDS,
  findUnknownFields,
  isGiftTableParagraph,
  splitParagraphs,
  type LetterTemplates,
} from "./template";

export interface GenerateInput {
  csvText: string;
  organization: OrganizationInput;
  templates: LetterTemplates;
}

export type GenerateResult =
  | {
      ok: true;
      lettersHtml: string;
      letterCount: number;
      giftCount: number;
      totalCents: number;
      /** Things worth a second look that do not block the letters. */
      notices: string[];
    }
  | { ok: false; problems: Problem[] };

const ORGANIZATION_FIELD_LABELS: Record<keyof OrganizationInput, string> = {
  legalName: "legal name",
  ein: "EIN",
  address: "mailing address",
  signerName: "signer name",
  signerTitle: "signer title",
  taxYear: "tax year",
  letterDate: "letter date",
  logoDataUrl: "logo",
};

function isOrganizationField(key: PropertyKey | undefined): key is keyof OrganizationInput {
  return typeof key === "string" && key in ORGANIZATION_FIELD_LABELS;
}

function templateProblem(field: string, message: string): Problem {
  return { source: "template", row: null, field, message };
}

function checkTemplates(templates: LetterTemplates): Problem[] {
  const problems: Problem[] = [];

  if (templates.body.trim() === "") {
    problems.push(templateProblem("letter body", "is empty"));
  }
  for (const name of findUnknownFields(templates.body, BODY_FIELDS)) {
    problems.push(templateProblem("letter body", `{{${name}}} is not a merge field`));
  }

  const paragraphs = splitParagraphs(templates.body);
  const tableParagraphs = paragraphs.filter(isGiftTableParagraph).length;
  const tableMentions = [...templates.body.matchAll(/\{\{\s*gift_table\s*\}\}/g)].length;
  if (tableParagraphs !== 1 || tableMentions !== 1) {
    problems.push(
      templateProblem(
        "letter body",
        `{{${GIFT_TABLE_FIELD}}} must appear exactly once, on a line of its own with a blank line above and below`,
      ),
    );
  }

  const statements: [string, string][] = [
    ["statement when nothing was provided", templates.noGoodsStatement],
    ["statement when goods or services were provided", templates.goodsStatement],
  ];
  for (const [label, text] of statements) {
    if (text.trim() === "") {
      problems.push(templateProblem(label, "is empty"));
    }
    for (const name of findUnknownFields(text, STATEMENT_FIELDS)) {
      problems.push(templateProblem(label, `{{${name}}} is not a merge field that can be used here`));
    }
  }

  return problems;
}

function listRows(rows: readonly number[]): string {
  const shown = rows.slice(0, 20).join(", ");
  return rows.length > 20 ? `${shown}, and ${rows.length - 20} more` : shown;
}

export function generate(input: GenerateInput): GenerateResult {
  const problems: Problem[] = [];

  const organization = organizationSchema.safeParse(input.organization);
  if (!organization.success) {
    for (const issue of organization.error.issues) {
      const key = issue.path[0];
      problems.push({
        source: "organization",
        row: null,
        field: isOrganizationField(key) ? ORGANIZATION_FIELD_LABELS[key] : "details",
        message: issue.message,
      });
    }
  }

  problems.push(...checkTemplates(input.templates));

  const { gifts, problems: csvProblems } = readGifts(input.csvText);
  problems.push(...csvProblems);

  if (!organization.success || problems.length > 0) {
    return { ok: false, problems };
  }

  const taxYear = organization.data.taxYear;
  const inYear = gifts.filter((gift) => gift.date.year === taxYear);
  const outsideYear = gifts.filter((gift) => gift.date.year !== taxYear);

  if (inYear.length === 0) {
    return {
      ok: false,
      problems: [
        {
          source: "csv",
          row: null,
          field: "gift_date",
          message: `no gifts are dated in ${taxYear}, the tax year entered above`,
        },
      ],
    };
  }

  const notices: string[] = [];
  if (outsideYear.length > 0) {
    const one = outsideYear.length === 1;
    notices.push(
      `${outsideYear.length} ${one ? "gift was" : "gifts were"} left out because the gift date is not in ${taxYear} (${one ? "row" : "rows"} ${listRows(
        outsideYear.map((gift) => gift.row),
      )}).`,
    );
  }

  const letters = groupByDonor(inYear);
  for (const name of namesWithSeveralAddresses(letters)) {
    notices.push(
      `"${name}" appears with more than one address and gets a separate letter for each. If this is one donor, make the address identical on every row.`,
    );
  }

  return {
    ok: true,
    lettersHtml: renderLetters(letters, organization.data, input.templates),
    letterCount: letters.length,
    giftCount: inYear.length,
    totalCents: inYear.reduce((sum, gift) => sum + gift.amountCents, 0),
    notices,
  };
}
