/**
 * Input boundaries. Everything the user supplies (CSV rows, organization
 * details) passes through a Zod schema here before any other code sees it.
 */
import { z } from "zod";
import { parseCalendarDate, parseMoneyToCents, type CalendarDate } from "./values";

/** Needed in every file. */
export const ALWAYS_REQUIRED_COLUMNS = ["donor_name", "gift_date", "amount"] as const;

/**
 * The donor's address comes either as one `address` column, or as these four.
 * A file with an `address` column uses it and ignores the split columns.
 */
export const SPLIT_ADDRESS_COLUMNS = ["address_line1", "city", "state", "postal_code"] as const;
export const SINGLE_ADDRESS_COLUMN = "address";

export const OPTIONAL_COLUMNS = [
  "address_line2",
  "salutation",
  "goods_services_value",
  "goods_services_description",
] as const;

export const ALL_COLUMNS: readonly string[] = [
  ...ALWAYS_REQUIRED_COLUMNS,
  ...SPLIT_ADDRESS_COLUMNS,
  SINGLE_ADDRESS_COLUMN,
  ...OPTIONAL_COLUMNS,
];

/**
 * Other header names people's exports commonly use, mapped to ours.
 * Keys are already normalized (lowercase, underscores).
 */
const HEADER_ALIASES: ReadonlyMap<string, string> = new Map([
  ["name", "donor_name"],
  ["donor", "donor_name"],
  ["full_name", "donor_name"],
  ["mailing_address", "address"],
  ["full_address", "address"],
  ["address1", "address_line1"],
  ["address_1", "address_line1"],
  ["street", "address_line1"],
  ["street_address", "address_line1"],
  ["address2", "address_line2"],
  ["address_2", "address_line2"],
  ["zip", "postal_code"],
  ["zip_code", "postal_code"],
  ["zipcode", "postal_code"],
  ["postal", "postal_code"],
  ["date", "gift_date"],
  ["donation_date", "gift_date"],
  ["date_received", "gift_date"],
  ["gift_amount", "amount"],
  ["donation_amount", "amount"],
  ["greeting", "salutation"],
  ["goods_value", "goods_services_value"],
  ["benefit_value", "goods_services_value"],
  ["goods_description", "goods_services_description"],
  ["benefit_description", "goods_services_description"],
]);

/** "Donor Name " -> "donor_name", "Zip Code" -> "postal_code". */
export function normalizeHeader(header: string): string {
  const normalized = header
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return HEADER_ALIASES.get(normalized) ?? normalized;
}

function requiredText(maxLength: number) {
  return z
    .string()
    .trim()
    .min(1, "is required but empty")
    .max(maxLength, `must be ${maxLength} characters or fewer`);
}

function optionalText(maxLength: number) {
  return z.string().trim().max(maxLength, `must be ${maxLength} characters or fewer`);
}

const dateField = z.string().transform((raw, ctx): CalendarDate => {
  if (raw.trim() === "") {
    ctx.issues.push({ code: "custom", message: "is required but empty", input: raw });
    return z.NEVER;
  }
  const parsed = parseCalendarDate(raw);
  if (!parsed.ok) {
    ctx.issues.push({ code: "custom", message: parsed.message, input: raw });
    return z.NEVER;
  }
  return parsed.value;
});

const amountField = z.string().transform((raw, ctx): number => {
  if (raw.trim() === "") {
    ctx.issues.push({ code: "custom", message: "is required but empty", input: raw });
    return z.NEVER;
  }
  const parsed = parseMoneyToCents(raw);
  if (!parsed.ok) {
    ctx.issues.push({ code: "custom", message: parsed.message, input: raw });
    return z.NEVER;
  }
  if (parsed.value <= 0) {
    ctx.issues.push({ code: "custom", message: "must be greater than zero", input: raw });
    return z.NEVER;
  }
  return parsed.value;
});

/** Blank means "nothing was provided in exchange" and becomes 0 cents. */
const goodsValueField = z.string().transform((raw, ctx): number => {
  if (raw.trim() === "") {
    return 0;
  }
  const parsed = parseMoneyToCents(raw);
  if (!parsed.ok) {
    ctx.issues.push({ code: "custom", message: parsed.message, input: raw });
    return z.NEVER;
  }
  return parsed.value;
});

const sharedRowFields = {
  donor_name: requiredText(200),
  /** How to greet the donor ("Marisol", "Mr. and Mrs. Reyes"). Blank = donor_name. */
  salutation: optionalText(200),
  gift_date: dateField,
  amount: amountField,
  goods_services_value: goodsValueField,
  goods_services_description: optionalText(200),
};

/** Rows of a file that has address_line1 / city / state / postal_code columns. */
export const splitAddressRowSchema = z.object({
  ...sharedRowFields,
  address_line1: requiredText(200),
  address_line2: optionalText(200),
  city: requiredText(100),
  state: requiredText(100),
  postal_code: requiredText(20),
});

/** Rows of a file that has one `address` column (line breaks allowed inside quotes). */
export const singleAddressRowSchema = z.object({
  ...sharedRowFields,
  address: requiredText(500),
});

export const optionsSchema = z.object({
  /** What to do when a gift row has a problem. */
  rowProblems: z.enum(["block", "skip"]),
  /** What makes two rows the same donor. */
  donorMatch: z.enum(["name-and-address", "name"]),
  /** What to do with gifts dated outside the tax year. */
  outsideYear: z.enum(["skip", "block"]),
});

export type Options = z.infer<typeof optionsSchema>;

/** The safest choices; used unless the user picks otherwise. */
export const DEFAULT_OPTIONS: Options = {
  rowProblems: "block",
  donorMatch: "name-and-address",
  outsideYear: "skip",
};

const MAX_LOGO_DATA_URL_LENGTH = 1_500_000;
const LOGO_DATA_URL = /^data:image\/(?:png|jpeg|gif|webp);base64,[A-Za-z0-9+/]+=*$/;

export const organizationSchema = z.object({
  legalName: requiredText(200),
  ein: z
    .string()
    .trim()
    .regex(/^\d{2}-?\d{7}$/, "must be 9 digits, like 12-3456789")
    .transform((value) => {
      const digits = value.replace("-", "");
      return `${digits.slice(0, 2)}-${digits.slice(2)}`;
    }),
  /** Mailing address for the letterhead, one line per line. Optional. */
  address: optionalText(500),
  signerName: requiredText(200),
  signerTitle: requiredText(200),
  taxYear: z
    .string()
    .trim()
    .regex(/^\d{4}$/, "must be a four-digit year")
    .transform((value) => Number(value))
    .refine((year) => year >= 1990 && year <= 2100, "must be between 1990 and 2100"),
  letterDate: dateField,
  /** Empty string means no logo. */
  logoDataUrl: z
    .string()
    .max(MAX_LOGO_DATA_URL_LENGTH, "is too large; use an image under about 1 MB")
    .refine(
      (value) => value === "" || LOGO_DATA_URL.test(value),
      "must be a PNG, JPEG, GIF or WebP image",
    ),
});

export type Organization = z.infer<typeof organizationSchema>;

/** The raw, unvalidated shape the UI collects from the form. */
export interface OrganizationInput {
  legalName: string;
  ein: string;
  address: string;
  signerName: string;
  signerTitle: string;
  taxYear: string;
  letterDate: string;
  logoDataUrl: string;
}
