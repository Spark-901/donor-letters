/**
 * Golden-file tests. Each case runs a synthetic CSV from fixtures/ through
 * the same generate() the browser calls and compares the HTML byte-for-byte
 * with the approved file in tests/golden/.
 *
 * A wording or layout change shows up as a diff in tests/golden/*.html, so it
 * can be reviewed by reading the letter rather than the code.
 * After an intended change: `npm run test:update-golden`, then review the diff.
 */
import { describe, expect, it } from "vitest";
import { generate, type GenerateResult } from "../src/generate";
import { renderProblems } from "../src/render";
import { TINY_PNG, inputFor } from "./helpers";

function lettersOf(result: GenerateResult): string {
  if (!result.ok) {
    throw new Error(`Expected letters, got problems:\n${renderProblems(result.problems)}`);
  }
  return result.lettersHtml;
}

describe("golden letters", () => {
  it("single gift", async () => {
    const result = generate(inputFor("single-gift.csv"));
    await expect(lettersOf(result)).toMatchFileSnapshot("./golden/single-gift.html");
    expect(result).toMatchObject({ letterCount: 1, giftCount: 1, totalCents: 25000, notices: [] });
  });

  it("multiple gifts for one donor become one itemized letter", async () => {
    const result = generate(inputFor("multiple-gifts.csv", { logoDataUrl: TINY_PNG }));
    await expect(lettersOf(result)).toMatchFileSnapshot("./golden/multiple-gifts.html");
    // 4 rows, 2 donors: 1,500.00 + 100 + 25.50 for one, 75 for the other.
    expect(result).toMatchObject({ letterCount: 2, giftCount: 4, totalCents: 170050 });
  });

  it("gift with a goods-or-services value", async () => {
    const result = generate(inputFor("goods-services.csv"));
    await expect(lettersOf(result)).toMatchFileSnapshot("./golden/goods-services.html");
    expect(result).toMatchObject({ letterCount: 1, giftCount: 4, totalCents: 42500 });
  });

  it("malformed rows produce a problem list and no letters", async () => {
    const result = generate(inputFor("malformed-rows.csv"));
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    await expect(renderProblems(result.problems)).toMatchFileSnapshot(
      "./golden/malformed-rows.html",
    );
    // Every problem names a spreadsheet row and a column.
    for (const problem of result.problems) {
      expect(problem.row).toBeGreaterThan(1);
      expect(problem.field).not.toBe("");
    }
  });

  it("sample file shipped with the app", async () => {
    const result = generate(inputFor("sample-gifts.csv"));
    await expect(lettersOf(result)).toMatchFileSnapshot("./golden/sample-gifts.html");
    expect(result).toMatchObject({ letterCount: 6, giftCount: 9, totalCents: 436050 });
    if (result.ok) {
      expect(result.notices).toHaveLength(2);
      expect(result.notices[0]).toContain("(row 10)");
      expect(result.notices[1]).toContain("Priya Venkataraghavan");
    }
  });

  it("is deterministic: the same input gives identical output", () => {
    const first = generate(inputFor("sample-gifts.csv"));
    const second = generate(inputFor("sample-gifts.csv"));
    expect(second).toEqual(first);
  });
});
