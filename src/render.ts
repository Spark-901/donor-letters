/**
 * Letter data -> HTML string. Pure and deterministic: the same input always
 * yields byte-identical output (no clock, no locale, no randomness), which is
 * what the golden-file tests in tests/ rely on.
 *
 * Every user-supplied value goes through escapeHtml. No inline styles are
 * emitted, so the app's Content-Security-Policy can forbid them.
 */
import type { DonorLetter } from "./donors";
import { formatProblem, type Problem } from "./problems";
import type { Organization } from "./schema";
import {
  fillTemplate,
  isGiftTableParagraph,
  splitParagraphs,
  type LetterTemplates,
} from "./template";
import { formatCents, formatLongDate } from "./values";

export function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function escapedLines(lines: readonly string[]): string {
  return lines.map(escapeHtml).join("<br>");
}

function renderGiftTable(letter: DonorLetter): string {
  const showGoods = letter.gifts.some(
    (gift) => gift.goodsCents > 0 || gift.goodsDescription !== "",
  );
  const lines: string[] = [];

  lines.push('    <table class="gift-table">');
  lines.push("      <thead>");
  lines.push("        <tr>");
  lines.push('          <th scope="col">Date received</th>');
  lines.push('          <th scope="col" class="num">Amount</th>');
  if (showGoods) {
    lines.push('          <th scope="col">Goods or services provided</th>');
    lines.push('          <th scope="col" class="num">Estimated value</th>');
  }
  lines.push("        </tr>");
  lines.push("      </thead>");
  lines.push("      <tbody>");
  for (const gift of letter.gifts) {
    lines.push("        <tr>");
    lines.push(`          <td>${escapeHtml(formatLongDate(gift.date))}</td>`);
    lines.push(`          <td class="num">${formatCents(gift.amountCents)}</td>`);
    if (showGoods) {
      const fallback = gift.goodsCents > 0 ? "Goods or services" : "None";
      const description = gift.goodsDescription === "" ? fallback : gift.goodsDescription;
      lines.push(`          <td>${escapeHtml(description)}</td>`);
      lines.push(`          <td class="num">${formatCents(gift.goodsCents)}</td>`);
    }
    lines.push("        </tr>");
  }
  lines.push("      </tbody>");
  lines.push("      <tfoot>");
  lines.push("        <tr>");
  lines.push('          <th scope="row">Total</th>');
  lines.push(`          <td class="num">${formatCents(letter.totalCents)}</td>`);
  if (showGoods) {
    lines.push("          <td></td>");
    lines.push(`          <td class="num">${formatCents(letter.totalGoodsCents)}</td>`);
  }
  lines.push("        </tr>");
  lines.push("      </tfoot>");
  lines.push("    </table>");

  return lines.join("\n");
}

function mergeValues(
  letter: DonorLetter,
  organization: Organization,
  templates: LetterTemplates,
): Map<string, string> {
  const values = new Map<string, string>([
    ["salutation", letter.salutation],
    ["donor_name", letter.donorName],
    ["org_name", organization.legalName],
    ["ein", organization.ein],
    ["tax_year", String(organization.taxYear)],
    ["letter_date", formatLongDate(organization.letterDate)],
    ["gift_count", String(letter.gifts.length)],
    ["total_amount", formatCents(letter.totalCents)],
    ["total_goods_services", formatCents(letter.totalGoodsCents)],
    ["signer_name", organization.signerName],
    ["signer_title", organization.signerTitle],
  ]);
  const statement =
    letter.totalGoodsCents > 0 ? templates.goodsStatement : templates.noGoodsStatement;
  values.set("goods_services_statement", fillTemplate(statement, values).trim());
  return values;
}

export function renderLetter(
  letter: DonorLetter,
  organization: Organization,
  templates: LetterTemplates,
): string {
  const values = mergeValues(letter, organization, templates);
  const lines: string[] = [];

  lines.push('<article class="letter">');

  lines.push('  <header class="letterhead">');
  if (organization.logoDataUrl !== "") {
    lines.push(
      `    <img class="letterhead-logo" src="${escapeHtml(organization.logoDataUrl)}" alt="">`,
    );
  }
  lines.push('    <div class="letterhead-text">');
  lines.push(`      <p class="letterhead-name">${escapeHtml(organization.legalName)}</p>`);
  const orgAddressLines = organization.address
    .split(/\r\n?|\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "");
  if (orgAddressLines.length > 0) {
    lines.push(`      <p class="letterhead-address">${escapedLines(orgAddressLines)}</p>`);
  }
  lines.push("    </div>");
  lines.push("  </header>");

  lines.push(`  <p class="letter-date">${escapeHtml(formatLongDate(organization.letterDate))}</p>`);
  lines.push(
    `  <p class="recipient">${escapedLines([letter.donorName, ...letter.addressLines])}</p>`,
  );

  lines.push('  <div class="letter-body">');
  for (const paragraph of splitParagraphs(templates.body)) {
    if (isGiftTableParagraph(paragraph)) {
      lines.push(renderGiftTable(letter));
    } else {
      const filled = fillTemplate(paragraph, values);
      lines.push(`    <p>${escapedLines(filled.split("\n"))}</p>`);
    }
  }
  lines.push("  </div>");

  lines.push(
    `  <p class="signature">${escapedLines([
      organization.signerName,
      organization.signerTitle,
      organization.legalName,
    ])}</p>`,
  );

  lines.push("</article>");
  return lines.join("\n");
}

export function renderLetters(
  letters: readonly DonorLetter[],
  organization: Organization,
  templates: LetterTemplates,
): string {
  return `${letters.map((letter) => renderLetter(letter, organization, templates)).join("\n")}\n`;
}

export function renderProblems(problems: readonly Problem[]): string {
  const lines: string[] = [];
  lines.push('<ul class="problem-list">');
  for (const problem of problems) {
    lines.push(`  <li>${escapeHtml(formatProblem(problem))}</li>`);
  }
  lines.push("</ul>");
  return `${lines.join("\n")}\n`;
}
