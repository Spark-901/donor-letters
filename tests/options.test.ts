/** The optional, more flexible behaviours. Defaults are covered in golden.test.ts. */
import { describe, expect, it } from "vitest";
import { generate } from "../src/generate";
import { formatProblem } from "../src/problems";
import { DEFAULT_OPTIONS } from "../src/schema";
import { parseSettings, serializeSettings, type Settings } from "../src/settings";
import { DEFAULT_TEMPLATES } from "../src/template";
import { TEST_ORGANIZATION, TINY_PNG, inputFor } from "./helpers";

describe("flexible columns", () => {
  it("accepts one address column, common header names and a salutation", async () => {
    const result = generate(inputFor("single-address-aliases.csv"));
    expect(result).toMatchObject({ ok: true, letterCount: 1, giftCount: 2, totalCents: 34525 });
    if (result.ok) {
      await expect(result.lettersHtml).toMatchFileSnapshot(
        "./golden/single-address-aliases.html",
      );
      expect(result.lettersHtml).toContain("<p>Dear Bea,</p>");
    }
  });

  it("explains the address choice when no address column is present", () => {
    const result = generate({
      ...inputFor("single-gift.csv"),
      csvText: "name,date,amount\nSample Person,2026-01-01,5",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.problems).toHaveLength(4);
      expect(result.problems.map(formatProblem).join("\n")).toContain(
        "Row 1, address_line1: this column is missing from the header row (or use a single `address` column",
      );
    }
  });
});

describe("option: skip rows with problems", () => {
  it("makes letters from the good rows and returns every skipped problem", async () => {
    const result = generate({
      ...inputFor("malformed-rows.csv"),
      options: { ...DEFAULT_OPTIONS, rowProblems: "skip" },
    });
    expect(result).toMatchObject({ ok: true, letterCount: 1, giftCount: 1, totalCents: 5000 });
    if (result.ok) {
      await expect(result.lettersHtml).toMatchFileSnapshot("./golden/malformed-rows-skipped.html");
      expect(result.skipped).toHaveLength(12);
      expect(result.notices[0]).toContain("9 rows were left out");
    }
  });

  it("still blocks on a broken header", () => {
    const result = generate({
      ...inputFor("single-gift.csv"),
      csvText: "donor_name,amount\nSample Person,5",
      options: { ...DEFAULT_OPTIONS, rowProblems: "skip" },
    });
    expect(result.ok).toBe(false);
  });
});

describe("option: match donors by name only", () => {
  it("puts gifts from two addresses on one letter and says so", () => {
    const result = generate({
      ...inputFor("sample-gifts.csv"),
      options: { ...DEFAULT_OPTIONS, donorMatch: "name" },
    });
    // Default matching gives 6 letters; Priya's two addresses now merge.
    expect(result).toMatchObject({ ok: true, letterCount: 5, giftCount: 9, totalCents: 436050 });
    if (result.ok) {
      expect(result.notices.join(" ")).toContain("All of those gifts are on one letter");
      expect(result.lettersHtml).toContain("7 Placeholder Court");
      expect(result.lettersHtml).not.toContain("19 Pretend Boulevard");
    }
  });
});

describe("option: block gifts outside the tax year", () => {
  it("reports the row instead of leaving it out", () => {
    const result = generate({
      ...inputFor("sample-gifts.csv"),
      options: { ...DEFAULT_OPTIONS, outsideYear: "block" },
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.problems.map(formatProblem)).toEqual([
        "Row 10, gift_date: is in 2025, not 2026, the tax year entered above",
      ]);
    }
  });
});

describe("settings file", () => {
  const settings: Settings = {
    organization: { ...TEST_ORGANIZATION, logoDataUrl: TINY_PNG },
    templates: DEFAULT_TEMPLATES,
    options: { rowProblems: "skip", donorMatch: "name", outsideYear: "block" },
  };

  it("round-trips exactly", () => {
    const text = serializeSettings(settings);
    expect(parseSettings(text)).toEqual({ ok: true, settings });
    expect(serializeSettings(settings)).toBe(text);
  });

  it("rejects other files with a plain message", () => {
    expect(parseSettings("donor_name,amount")).toMatchObject({ ok: false });
    expect(parseSettings('{"format":"something-else"}')).toMatchObject({ ok: false });
    const tampered = serializeSettings(settings).replace('"skip"', '"delete-everything"');
    expect(parseSettings(tampered)).toMatchObject({ ok: false });
  });
});
