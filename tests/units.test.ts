import { describe, expect, it } from "vitest";
import { parseCsv } from "../src/csv";
import { generate } from "../src/generate";
import { formatProblem } from "../src/problems";
import { DEFAULT_TEMPLATES } from "../src/template";
import { formatCents, parseCalendarDate, parseMoneyToCents } from "../src/values";
import { TEST_ORGANIZATION, inputFor } from "./helpers";

const HEADER = "donor_name,address_line1,city,state,postal_code,gift_date,amount";

describe("parseCsv", () => {
  it("handles quotes, embedded commas, doubled quotes, line breaks, CRLF and a BOM", () => {
    const text = '\uFEFFa,b\r\n"x, y","he said ""hi"""\r\n\r\n"line1\nline2",z';
    expect(parseCsv(text)).toEqual({
      records: [
        { row: 1, cells: ["a", "b"] },
        { row: 2, cells: ["x, y", 'he said "hi"'] },
        { row: 4, cells: ["line1\nline2", "z"] },
      ],
      unterminatedQuoteAtRow: null,
    });
  });

  it("reports an unclosed quote", () => {
    expect(parseCsv('a,b\n"oops,1').unterminatedQuoteAtRow).toBe(2);
  });
});

describe("money", () => {
  it("parses to integer cents", () => {
    expect(parseMoneyToCents("$1,234.5")).toEqual({ ok: true, value: 123450 });
    expect(parseMoneyToCents("0.07")).toEqual({ ok: true, value: 7 });
    expect(parseMoneyToCents("19")).toEqual({ ok: true, value: 1900 });
  });

  it("rejects negatives, three decimals, bad grouping and words", () => {
    for (const bad of ["-5", "1.005", "1,23", "ten", "1e3", ""]) {
      expect(parseMoneyToCents(bad).ok).toBe(false);
    }
  });

  it("formats with grouping and no float drift", () => {
    expect(formatCents(123456789)).toBe("$1,234,567.89");
    expect(formatCents(5)).toBe("$0.05");
    // 0.1 + 0.2 style sums stay exact because cents are integers.
    expect(formatCents(10 + 20)).toBe("$0.30");
  });
});

describe("dates", () => {
  it("accepts ISO and US formats", () => {
    expect(parseCalendarDate("2026-3-5")).toMatchObject({ ok: true, value: { iso: "2026-03-05" } });
    expect(parseCalendarDate("12/31/2026")).toMatchObject({
      ok: true,
      value: { iso: "2026-12-31" },
    });
  });

  it("rejects impossible dates, respecting leap years", () => {
    expect(parseCalendarDate("2026-02-29").ok).toBe(false);
    expect(parseCalendarDate("2028-02-29").ok).toBe(true);
    expect(parseCalendarDate("13/01/2026").ok).toBe(false);
  });
});

describe("generate: input problems", () => {
  it("names a missing required column", () => {
    const result = generate({
      ...inputFor("single-gift.csv"),
      csvText: "donor_name,amount\nSample Person,5",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.problems.map(formatProblem)).toContain(
        "Row 1, gift_date: this required column is missing from the header row",
      );
    }
  });

  it("reports organization problems by field", () => {
    const result = generate(inputFor("single-gift.csv", { ein: "12345", signerName: " " }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.problems.map(formatProblem)).toEqual([
        "Organization details, EIN: must be 9 digits, like 12-3456789",
        "Organization details, signer name: is required but empty",
      ]);
    }
  });

  it("rejects a logo that is not a plain image data URL", () => {
    const result = generate(
      inputFor("single-gift.csv", { logoDataUrl: "data:image/svg+xml;base64,PHN2Zz4=" }),
    );
    expect(result.ok).toBe(false);
  });

  it("rejects unknown merge fields and a missing gift table", () => {
    const result = generate({
      ...inputFor("single-gift.csv"),
      templates: { ...DEFAULT_TEMPLATES, body: "Dear {{donor_nmae}}," },
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.problems.map((problem) => problem.message)).toEqual([
        "{{donor_nmae}} is not a merge field",
        "{{gift_table}} must appear exactly once, on a line of its own with a blank line above and below",
      ]);
    }
  });

  it("fails when no gift falls in the tax year", () => {
    const result = generate(inputFor("single-gift.csv", { taxYear: "2024" }));
    expect(result.ok).toBe(false);
  });
});

describe("generate: safety of the output", () => {
  it("escapes HTML in donor data and never re-reads merged values as fields", () => {
    const csvText = `${HEADER}\n"<script>alert(1)</script> {{ein}}","1 ""Quoted"" St",Memphis,TN,38100,2026-01-02,10`;
    const result = generate({
      csvText,
      organization: { ...TEST_ORGANIZATION, legalName: "Test & <b>Org</b>" },
      templates: DEFAULT_TEMPLATES,
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.lettersHtml).not.toContain("<script>");
      expect(result.lettersHtml).not.toContain("<b>");
      expect(result.lettersHtml).toContain("&lt;script&gt;alert(1)&lt;/script&gt; {{ein}}");
      expect(result.lettersHtml).toContain("1 &quot;Quoted&quot; St");
      expect(result.lettersHtml).toContain("Test &amp; &lt;b&gt;Org&lt;/b&gt;");
    }
  });
});
