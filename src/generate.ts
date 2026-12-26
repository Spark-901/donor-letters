/**
 * The whole pipeline in one pure function: inputs in, letters HTML (or a list
 * of problems) out. The browser UI and the tests both call exactly this.
 *
 * Default rule: if anything is wrong with any row, no letters are produced,
 * because a letter with a silently missing gift is worse than no letter.
 * `options` can relax this (see optionsSchema in schema.ts); when it does,
 * every row that was left out is returned in `skipped` so the UI can show it.
 */
import { groupByDonor, namesWithSeveralAddresses } from "./donors";
import { readGifts } from "./gifts";
import type { Problem } from "./problems";
import { renderLetters } from "./render";
import {
  DEFAULT_OPTIONS,
  organizationSchema,
  type Options,
  type OrganizationInput,
} from "./schema";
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
  /** Omitted = DEFAULT_OPTIONS (the strictest choices). */
  options?: Options;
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
      /** Rows left out because of a problem (only when options.rowProblems is "skip"). */
      skipped: Problem[];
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
  const options = input.options ?? DEFAULT_OPTIONS;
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

  const { gifts, fileProblems, rowProblems } = readGifts(input.csvText);
  problems.push(...fileProblems);

  const skipped: Problem[] = [];
  if (options.rowProblems === "skip") {
    skipped.push(...rowProblems);
  } else {
    problems.push(...rowProblems);
  }

  if (!organization.success) {
    return { ok: false, problems };
  }

  const taxYear = organization.data.taxYear;
  const inYear = gifts.filter((gift) => gift.date.year === taxYear);
  const outsideYear = gifts.filter((gift) => gift.date.year !== taxYear);

  if (options.outsideYear === "block") {
    for (const gift of outsideYear) {
      problems.push({
        source: "csv",
        row: gift.row,
        field: "gift_date",
        message: `is in ${gift.date.year}, not ${taxYear}, the tax year entered above`,
      });
    }
  }

  if (problems.length > 0) {
    return { ok: false, problems };
  }

  if (inYear.length === 0) {
    return {
      ok: false,
      problems: [
        ...skipped,
        {
          source: "csv",
          row: null,
          field: "gift_date",
          message: `no usable gifts are dated in ${taxYear}, the tax year entered above`,
        },
      ],
    };
  }

  const notices: string[] = [];
  if (skipped.length > 0) {
    const rows = [...new Set(skipped.map((problem) => problem.row ?? 0))];
    notices.push(
      `${rows.length} ${rows.length === 1 ? "row was" : "rows were"} left out because of the problems listed below. Letters for those donors may be missing gifts and show a total that is too low. Fix the file and generate again before sending.`,
    );
  }
  if (outsideYear.length > 0) {
    const one = outsideYear.length === 1;
    notices.push(
      `${outsideYear.length} ${one ? "gift was" : "gifts were"} left out because the gift date is not in ${taxYear} (${one ? "row" : "rows"} ${listRows(
        outsideYear.map((gift) => gift.row),
      )}).`,
    );
  }

  const letters = groupByDonor(inYear, options.donorMatch);
  for (const name of namesWithSeveralAddresses(inYear)) {
    notices.push(
      options.donorMatch === "name"
        ? `"${name}" appears with more than one address. All of those gifts are on one letter, sent to the address on that donor's first row.`
        : `"${name}" appears with more than one address and gets a separate letter for each. If this is one donor, make the address identical on every row, or choose "same name" under Options.`,
    );
  }

  return {
    ok: true,
    lettersHtml: renderLetters(letters, organization.data, input.templates),
    letterCount: letters.length,
    giftCount: inYear.length,
    totalCents: inYear.reduce((sum, gift) => sum + gift.amountCents, 0),
    notices,
    skipped,
  };
}
