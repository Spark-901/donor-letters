/** Groups gifts into one letter per donor. */
import type { Gift } from "./gifts";

export interface DonorLetter {
  donorName: string;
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

/**
 * Two rows belong to the same donor when name AND address match, ignoring
 * letter case and extra spaces. Matching on name alone would merge two
 * different people who share a name, which is the worse mistake.
 */
export function donorKey(gift: Gift): string {
  return `${normalize(gift.donorName)}\u0000${normalize(gift.addressLines.join("\n"))}`;
}

export function groupByDonor(gifts: readonly Gift[]): DonorLetter[] {
  const groups = new Map<string, Gift[]>();
  for (const gift of gifts) {
    const key = donorKey(gift);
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
    const first = donorGifts.reduce((lowest, gift) => (gift.row < lowest.row ? gift : lowest));
    letters.push({
      // Spelling and capitalization come from the donor's first row in the file.
      donorName: first.donorName,
      addressLines: first.addressLines,
      gifts: donorGifts,
      totalCents: donorGifts.reduce((sum, gift) => sum + gift.amountCents, 0),
      totalGoodsCents: donorGifts.reduce((sum, gift) => sum + gift.goodsCents, 0),
    });
  }
  return letters;
}

/** Donor names that appear with more than one address (so they get more than one letter). */
export function namesWithSeveralAddresses(letters: readonly DonorLetter[]): string[] {
  const counts = new Map<string, { display: string; count: number }>();
  for (const letter of letters) {
    const key = normalize(letter.donorName);
    const entry = counts.get(key);
    if (entry === undefined) {
      counts.set(key, { display: letter.donorName, count: 1 });
    } else {
      entry.count += 1;
    }
  }
  return [...counts.values()].filter((entry) => entry.count > 1).map((entry) => entry.display);
}
