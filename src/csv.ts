/**
 * Minimal RFC 4180 CSV reader. Written in-repo (about 80 lines) instead of
 * pulling in a dependency, so the whole input path can be read in one sitting.
 *
 * Supports: quoted fields, doubled quotes ("") inside quoted fields, commas
 * and line breaks inside quoted fields, CRLF or LF line endings, a UTF-8 BOM.
 */

export interface CsvRecord {
  /** 1-based record number. The header is row 1, matching a spreadsheet. */
  row: number;
  cells: string[];
}

export interface CsvParseResult {
  records: CsvRecord[];
  /** Set when the file ends inside an open quoted field. */
  unterminatedQuoteAtRow: number | null;
}

export function parseCsv(input: string): CsvParseResult {
  const text = input.startsWith("\uFEFF") ? input.slice(1) : input;
  const records: CsvRecord[] = [];

  let cells: string[] = [];
  let field = "";
  let inQuotes = false;
  let fieldWasQuoted = false;
  let row = 1;

  const endField = (): void => {
    cells.push(fieldWasQuoted ? field : field.trim());
    field = "";
    fieldWasQuoted = false;
  };

  const endRecord = (): void => {
    endField();
    const isBlank = cells.every((cell) => cell === "");
    if (!isBlank) {
      records.push({ row, cells });
    }
    cells = [];
    row += 1;
  };

  let i = 0;
  while (i < text.length) {
    const char = text.charAt(i);

    if (inQuotes) {
      if (char === '"') {
        if (text.charAt(i + 1) === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      field += char;
      i += 1;
      continue;
    }

    if (char === '"' && field.trim() === "") {
      inQuotes = true;
      fieldWasQuoted = true;
      field = "";
    } else if (char === ",") {
      endField();
    } else if (char === "\n") {
      endRecord();
    } else if (char === "\r") {
      if (text.charAt(i + 1) === "\n") {
        i += 1;
      }
      endRecord();
    } else {
      field += char;
    }
    i += 1;
  }

  if (inQuotes) {
    return { records, unterminatedQuoteAtRow: row };
  }

  // Last record when the file does not end with a line break.
  if (field !== "" || cells.length > 0) {
    endRecord();
  }

  return { records, unterminatedQuoteAtRow: null };
}
