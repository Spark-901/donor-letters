/** A single thing the user must fix before letters can be generated. */
export interface Problem {
  source: "csv" | "organization" | "template";
  /** Spreadsheet row number (header is row 1). Null when not about a CSV row. */
  row: number | null;
  field: string;
  message: string;
}

const SOURCE_LABELS: Record<Problem["source"], string> = {
  csv: "CSV file",
  organization: "Organization details",
  template: "Letter wording",
};

export function formatProblem(problem: Problem): string {
  const where = problem.row === null ? SOURCE_LABELS[problem.source] : `Row ${problem.row}`;
  return `${where}, ${problem.field}: ${problem.message}`;
}
