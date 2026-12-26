/** CSV text -> validated gifts, or a list of problems naming row and field. */
import { parseCsv } from "./csv";
import type { Problem } from "./problems";
import { ALL_COLUMNS, REQUIRED_COLUMNS, giftRowSchema, normalizeHeader } from "./schema";
import type { CalendarDate } from "./values";

export interface Gift {
  /** Spreadsheet row the gift came from (header is row 1). */
  row: number;
  donorName: string;
  addressLines: string[];
  date: CalendarDate;
  amountCents: number;
  goodsCents: number;
  goodsDescription: string;
}

export interface ReadGiftsResult {
  gifts: Gift[];
  problems: Problem[];
}

/** Keeps the page responsive; one letter is rendered per donor. */
export const MAX_DATA_ROWS = 5000;

function csvProblem(row: number | null, field: string, message: string): Problem {
  return { source: "csv", row, field, message };
}

export function readGifts(csvText: string): ReadGiftsResult {
  const parsed = parseCsv(csvText);
  if (parsed.unterminatedQuoteAtRow !== null) {
    return {
      gifts: [],
      problems: [
        csvProblem(
          parsed.unterminatedQuoteAtRow,
          "file",
          'a quoted value is opened with " but never closed, so the rest of the file cannot be read',
        ),
      ],
    };
  }

  const [headerRecord, ...dataRecords] = parsed.records;
  if (headerRecord === undefined) {
    return { gifts: [], problems: [csvProblem(null, "file", "the file is empty")] };
  }

  const headers = headerRecord.cells.map(normalizeHeader);
  const headerProblems: Problem[] = [];
  for (const column of REQUIRED_COLUMNS) {
    if (!headers.includes(column)) {
      headerProblems.push(
        csvProblem(headerRecord.row, column, "this required column is missing from the header row"),
      );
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
    return { gifts: [], problems: headerProblems };
  }

  if (dataRecords.length === 0) {
    return {
      gifts: [],
      problems: [csvProblem(null, "file", "the file has a header row but no gifts")],
    };
  }
  if (dataRecords.length > MAX_DATA_ROWS) {
    return {
      gifts: [],
      problems: [
        csvProblem(
          null,
          "file",
          `the file has ${dataRecords.length} gift rows; the limit is ${MAX_DATA_ROWS}. Split it into smaller files.`,
        ),
      ],
    };
  }

  const gifts: Gift[] = [];
  const problems: Problem[] = [];

  for (const record of dataRecords) {
    const rowProblems: Problem[] = [];

    if (record.cells.length > headers.length) {
      // The values no longer line up with the columns, so checking each one
      // would only produce misleading messages. Report the cause and move on.
      problems.push(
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

    const result = giftRowSchema.safeParse(raw);
    if (!result.success) {
      for (const issue of result.error.issues) {
        rowProblems.push(csvProblem(record.row, String(issue.path[0] ?? "row"), issue.message));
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

    if (rowProblems.length > 0 || !result.success) {
      problems.push(...rowProblems);
      continue;
    }

    const row = result.data;
    const addressLines = [row.address_line1];
    if (row.address_line2 !== "") {
      addressLines.push(row.address_line2);
    }
    addressLines.push(`${row.city}, ${row.state} ${row.postal_code}`);

    gifts.push({
      row: record.row,
      donorName: row.donor_name,
      addressLines,
      date: row.gift_date,
      amountCents: row.amount,
      goodsCents: row.goods_services_value,
      goodsDescription: row.goods_services_description,
    });
  }

  return { gifts, problems };
}
