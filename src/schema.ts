/**
 * Input boundaries. Everything the user supplies (CSV rows, organization
 * details) passes through a Zod schema here before any other code sees it.
 */
import { z } from "zod";
import { parseCalendarDate, parseMoneyToCents, type CalendarDate } from "./values";

export const REQUIRED_COLUMNS = [
  "donor_name",
  "address_line1",
  "city",
  "state",
  "postal_code",
  "gift_date",
  "amount",
] as const;

export const OPTIONAL_COLUMNS = [
  "address_line2",
  "goods_services_value",
  "goods_services_description",
] as const;

export const ALL_COLUMNS: readonly string[] = [...REQUIRED_COLUMNS, ...OPTIONAL_COLUMNS];

/** "Donor Name " -> "donor_name" so headers survive spreadsheet exports. */
export function normalizeHeader(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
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

export const giftRowSchema = z.object({
  donor_name: requiredText(200),
  address_line1: requiredText(200),
  address_line2: optionalText(200),
  city: requiredText(100),
  state: requiredText(100),
  postal_code: requiredText(20),
  gift_date: dateField,
  amount: amountField,
  goods_services_value: goodsValueField,
  goods_services_description: optionalText(200),
});

export type GiftRow = z.infer<typeof giftRowSchema>;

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
