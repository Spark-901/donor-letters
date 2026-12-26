/** Groups gifts into one letter per donor. */
import type { Gift } from "./gifts";
import type { Options } from "./schema";

export interface DonorLetter {
  donorName: string;
  /** How the letter greets the donor; falls back to donorName. */
  salutation: string;
  addressLines: string[];
  /** Sorted by gift date, then by spreadsheet row. */
  gifts: Gift[];
  totalCents: number;
  totalGoodsCents: number;
}

function normalize(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, " ");
}

function compareText(a: string, b: string): number {
  // Plain code-unit comparison: identical in every browser and locale.
  return a < b ? -1 : a > b ? 1 : 0;
}

function addressKey(gift: Gift): string {
  return normalize(gift.addressLines.join("\n"));
}

/**
 * "name-and-address" (default): rows are one donor when name AND address
 * match, ignoring letter case and extra spaces. Matching on name alone can
 * merge two different people who share a name, which is the worse mistake.
 *
 * "name": rows are one donor when the name matches. For files where
 * addresses are typed inconsistently and names are known to be unique.
 */
export function donorKey(gift: Gift, match: Options["donorMatch"]): string {
  const name = normalize(gift.donorName);
  return match === "name" ? name : `${name}\u0000${addressKey(gift)}`;
}

export function groupByDonor(gifts: readonly Gift[], match: Options["donorMatch"]): DonorLetter[] {
  const groups = new Map<string, Gift[]>();
  for (const gift of gifts) {
    const key = donorKey(gift, match);
    const existing = groups.get(key);
    if (existing === undefined) {
      groups.set(key, [gift]);
    } else {
      existing.push(gift);
    }
  }

  const keys = [...groups.keys()].sort(compareText);
  const letters: DonorLetter[] = [];
  for (const key of keys) {
    const donorGifts = [...(groups.get(key) ?? [])].sort(
      (a, b) => compareText(a.date.iso, b.date.iso) || a.row - b.row,
    );
    const byRow = [...donorGifts].sort((a, b) => a.row - b.row);
    const first = byRow[0];
    if (first === undefined) {
      continue;
    }
    // Spelling, capitalization and address come from the donor's first row in
    // the file; the greeting from the first row that has one.
    const salutation = byRow.find((gift) => gift.salutation !== "")?.salutation ?? first.donorName;
    letters.push({
      donorName: first.donorName,
      salutation,
      addressLines: first.addressLines,
      gifts: donorGifts,
      totalCents: donorGifts.reduce((sum, gift) => sum + gift.amountCents, 0),
      totalGoodsCents: donorGifts.reduce((sum, gift) => sum + gift.goodsCents, 0),
    });
  }
  return letters;
}

/** Donor names that appear with more than one address, in order of first appearance. */
export function namesWithSeveralAddresses(gifts: readonly Gift[]): string[] {
  const seen = new Map<string, { display: string; addresses: Set<string> }>();
  for (const gift of [...gifts].sort((a, b) => a.row - b.row)) {
    const key = normalize(gift.donorName);
    const entry = seen.get(key);
    if (entry === undefined) {
      seen.set(key, { display: gift.donorName, addresses: new Set([addressKey(gift)]) });
    } else {
      entry.addresses.add(addressKey(gift));
    }
  }
  return [...seen.values()].filter((entry) => entry.addresses.size > 1).map((e) => e.display);
}
