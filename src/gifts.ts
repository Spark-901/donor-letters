/** CSV text -> validated gifts, or a list of problems naming row and field. */
import { parseCsv } from "./csv";
import type { Problem } from "./problems";
import {
  ALL_COLUMNS,
  ALWAYS_REQUIRED_COLUMNS,
  SINGLE_ADDRESS_COLUMN,
  SPLIT_ADDRESS_COLUMNS,
  normalizeHeader,
  singleAddressRowSchema,
  splitAddressRowSchema,
} from "./schema";
import type { CalendarDate } from "./values";

export interface Gift {
  /** Spreadsheet row the gift came from (header is row 1). */
  row: number;
  donorName: string;
  /** Blank when the file gives none; the letter then greets by donor name. */
  salutation: string;
  addressLines: string[];
  date: CalendarDate;
  amountCents: number;
  goodsCents: number;
  goodsDescription: string;
}

export interface ReadGiftsResult {
  gifts: Gift[];
  /** The file as a whole cannot be used (bad header, empty, too big). Always blocks. */
  fileProblems: Problem[];
  /** One gift row is wrong. Blocks by default; can be skipped by option. */
  rowProblems: Problem[];
}

/** Keeps the page responsive; one letter is rendered per donor. */
export const MAX_DATA_ROWS = 5000;

function csvProblem(row: number | null, field: string, message: string): Problem {
  return { source: "csv", row, field, message };
}

function fileFailure(problems: Problem[]): ReadGiftsResult {
  return { gifts: [], fileProblems: problems, rowProblems: [] };
}

function splitLines(text: string): string[] {
  return text
    .split(/\r\n?|\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "");
}

export function readGifts(csvText: string): ReadGiftsResult {
  const parsed = parseCsv(csvText);
  if (parsed.unterminatedQuoteAtRow !== null) {
    return fileFailure([
      csvProblem(
        parsed.unterminatedQuoteAtRow,
        "file",
        'a quoted value is opened with " but never closed, so the rest of the file cannot be read',
      ),
    ]);
  }

  const [headerRecord, ...dataRecords] = parsed.records;
  if (headerRecord === undefined) {
    return fileFailure([csvProblem(null, "file", "the file is empty")]);
  }

  const headers = headerRecord.cells.map(normalizeHeader);
  const hasSingleAddress = headers.includes(SINGLE_ADDRESS_COLUMN);
  const headerProblems: Problem[] = [];

  for (const column of ALWAYS_REQUIRED_COLUMNS) {
    if (!headers.includes(column)) {
      headerProblems.push(
        csvProblem(headerRecord.row, column, "this required column is missing from the header row"),
      );
    }
  }
  if (!hasSingleAddress) {
    for (const column of SPLIT_ADDRESS_COLUMNS) {
      if (!headers.includes(column)) {
        headerProblems.push(
          csvProblem(
            headerRecord.row,
            column,
            "this column is missing from the header row (or use a single `address` column instead of the separate address columns)",
          ),
        );
      }
    }
  }
  for (const column of ALL_COLUMNS) {
    if (headers.filter((header) => header === column).length > 1) {
      headerProblems.push(
        csvProblem(headerRecord.row, column, "this column appears more than once in the header row"),
      );
    }
  }
  if (headerProblems.length > 0) {
    return fileFailure(headerProblems);
  }

  if (dataRecords.length === 0) {
    return fileFailure([csvProblem(null, "file", "the file has a header row but no gifts")]);
  }
  if (dataRecords.length > MAX_DATA_ROWS) {
    return fileFailure([
      csvProblem(
        null,
        "file",
        `the file has ${dataRecords.length} gift rows; the limit is ${MAX_DATA_ROWS}. Split it into smaller files.`,
      ),
    ]);
  }

  const gifts: Gift[] = [];
  const rowProblems: Problem[] = [];

  for (const record of dataRecords) {
    if (record.cells.length > headers.length) {
      // The values no longer line up with the columns, so checking each one
      // would only produce misleading messages. Report the cause and move on.
      rowProblems.push(
        csvProblem(
          record.row,
          "whole row",
          `has ${record.cells.length} values but the header row has ${headers.length} columns. A value that contains a comma must be wrapped in double quotes.`,
        ),
      );
      continue;
    }

    // Unknown columns are ignored; known columns absent from the file read as blank.
    const raw: Record<string, string> = {};
    for (const column of ALL_COLUMNS) {
      const index = headers.indexOf(column);
      raw[column] = index === -1 ? "" : (record.cells[index] ?? "");
    }

    const problemsBefore = rowProblems.length;
    let addressLines: string[];
    let shared: {
      donor_name: string;
      salutation: string;
      gift_date: CalendarDate;
      amount: number;
      goods_services_value: number;
      goods_services_description: string;
    } | null = null;

    if (hasSingleAddress) {
      const result = singleAddressRowSchema.safeParse(raw);
      if (result.success) {
        shared = result.data;
        addressLines = splitLines(result.data.address);
      } else {
        addressLines = [];
        for (const issue of result.error.issues) {
          rowProblems.push(csvProblem(record.row, String(issue.path[0] ?? "row"), issue.message));
        }
      }
    } else {
      const result = splitAddressRowSchema.safeParse(raw);
      if (result.success) {
        shared = result.data;
        addressLines = [result.data.address_line1];
        if (result.data.address_line2 !== "") {
          addressLines.push(result.data.address_line2);
        }
        addressLines.push(
          `${result.data.city}, ${result.data.state} ${result.data.postal_code}`,
        );
      } else {
        addressLines = [];
        for (const issue of result.error.issues) {
          rowProblems.push(csvProblem(record.row, String(issue.path[0] ?? "row"), issue.message));
        }
      }
    }

    const hasDescription = (raw["goods_services_description"] ?? "").trim() !== "";
    const hasValue = (raw["goods_services_value"] ?? "").trim() !== "";
    if (hasDescription && !hasValue) {
      rowProblems.push(
        csvProblem(
          record.row,
          "goods_services_value",
          "is empty but goods_services_description is filled in. Enter the estimated value (0 if it had none).",
        ),
      );
    }

    if (shared === null || rowProblems.length > problemsBefore) {
      continue;
    }

    gifts.push({
      row: record.row,
      donorName: shared.donor_name,
      salutation: shared.salutation,
      addressLines,
      date: shared.gift_date,
      amountCents: shared.amount,
      goodsCents: shared.goods_services_value,
      goodsDescription: shared.goods_services_description,
    });
  }

  return { gifts, fileProblems: [], rowProblems };
}
