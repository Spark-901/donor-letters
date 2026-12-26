/**
 * Money and date parsing/formatting. Money is held as integer cents so totals
 * never pick up floating-point error. Formatting is hand-rolled (no Intl) so
 * output is identical in every browser and Node version.
 */

export interface CalendarDate {
  year: number;
  month: number;
  day: number;
  /** YYYY-MM-DD, used for sorting. */
  iso: string;
}

type Parsed<T> = { ok: true; value: T } | { ok: false; message: string };

const MONEY_PATTERN = /^\$?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/;
const MAX_WHOLE_DIGITS = 9;

export function parseMoneyToCents(raw: string): Parsed<number> {
  const text = raw.trim();
  const match = MONEY_PATTERN.exec(text);
  if (match === null) {
    return {
      ok: false,
      message: `"${text}" is not a dollar amount. Use digits like 250 or 1,250.00, with at most two decimal places and no minus sign.`,
    };
  }
  const whole = (match[1] ?? "").replaceAll(",", "");
  if (whole.length > MAX_WHOLE_DIGITS) {
    return { ok: false, message: `"${text}" is too large.` };
  }
  const fraction = (match[2] ?? "").padEnd(2, "0");
  return { ok: true, value: Number(whole) * 100 + Number(fraction) };
}

export function formatCents(cents: number): string {
  const whole = Math.trunc(cents / 100);
  const fraction = String(cents % 100).padStart(2, "0");
  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `$${grouped}.${fraction}`;
}

const ISO_DATE = /^(\d{4})-(\d{1,2})-(\d{1,2})$/;
const US_DATE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;

function daysInMonth(year: number, month: number): number {
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const lengths = [31, isLeap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return lengths[month - 1] ?? 0;
}

export function parseCalendarDate(raw: string): Parsed<CalendarDate> {
  const text = raw.trim();
  let year: number;
  let month: number;
  let day: number;

  const iso = ISO_DATE.exec(text);
  const us = US_DATE.exec(text);
  if (iso !== null) {
    year = Number(iso[1]);
    month = Number(iso[2]);
    day = Number(iso[3]);
  } else if (us !== null) {
    month = Number(us[1]);
    day = Number(us[2]);
    year = Number(us[3]);
  } else {
    return {
      ok: false,
      message: `"${text}" is not a date. Use YYYY-MM-DD (2026-03-05) or M/D/YYYY (3/5/2026).`,
    };
  }

  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    return { ok: false, message: `"${text}" is not a real calendar date.` };
  }

  const pad = (n: number): string => String(n).padStart(2, "0");
  return {
    ok: true,
    value: { year, month, day, iso: `${String(year).padStart(4, "0")}-${pad(month)}-${pad(day)}` },
  };
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function formatLongDate(date: CalendarDate): string {
  return `${MONTH_NAMES[date.month - 1] ?? ""} ${date.day}, ${date.year}`;
}
