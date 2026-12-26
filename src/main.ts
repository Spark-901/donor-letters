/**
 * Browser glue only: read the form, call generate(), show the result.
 * No network requests and no storage APIs are used anywhere in src/
 * (tests/no-network.test.ts fails the build if one is added).
 */
import sampleCsv from "../fixtures/sample-gifts.csv?raw";
import { generate } from "./generate";
import { renderProblems } from "./render";
import type { OrganizationInput } from "./schema";
import { BODY_FIELDS, DEFAULT_TEMPLATES } from "./template";
import { formatCents } from "./values";

function byId<T extends HTMLElement>(id: string, kind: new () => T): T {
  const element = document.getElementById(id);
  if (!(element instanceof kind)) {
    throw new Error(`Missing page element #${id}`);
  }
  return element;
}

const form = byId("letter-form", HTMLFormElement);
const legalName = byId("org-legal-name", HTMLInputElement);
const ein = byId("org-ein", HTMLInputElement);
const address = byId("org-address", HTMLTextAreaElement);
const signerName = byId("org-signer-name", HTMLInputElement);
const signerTitle = byId("org-signer-title", HTMLInputElement);
const taxYear = byId("org-tax-year", HTMLInputElement);
const letterDate = byId("org-letter-date", HTMLInputElement);
const logoInput = byId("org-logo", HTMLInputElement);
const csvInput = byId("gifts-csv", HTMLInputElement);
const templateBody = byId("template-body", HTMLTextAreaElement);
const templateNoGoods = byId("template-no-goods", HTMLTextAreaElement);
const templateGoods = byId("template-goods", HTMLTextAreaElement);
const mergeFieldList = byId("merge-field-list", HTMLSpanElement);
const loadSampleButton = byId("load-sample", HTMLButtonElement);
const resetWordingButton = byId("reset-wording", HTMLButtonElement);
const printButton = byId("print", HTMLButtonElement);
const status = byId("status", HTMLElement);
const letters = byId("letters", HTMLElement);

/** Set by "Try it with made-up sample data"; cleared when a real file is chosen. */
let useSampleCsv = false;

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(typeof reader.result === "string" ? reader.result : "");
    };
    reader.onerror = () => {
      reject(new Error("The logo file could not be read."));
    };
    reader.readAsDataURL(file);
  });
}

function setWording(): void {
  templateBody.value = DEFAULT_TEMPLATES.body;
  templateNoGoods.value = DEFAULT_TEMPLATES.noGoodsStatement;
  templateGoods.value = DEFAULT_TEMPLATES.goodsStatement;
}

function setDateDefaults(): void {
  const now = new Date();
  const pad = (n: number): string => String(n).padStart(2, "0");
  letterDate.value = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  // In the first half of a year, people are writing letters for the year before.
  taxYear.value = String(now.getMonth() < 6 ? now.getFullYear() - 1 : now.getFullYear());
}

function statusBox(kind: "ok" | "notice" | "bad", heading: string): HTMLDivElement {
  const box = document.createElement("div");
  box.className = `status-box status-${kind}`;
  const title = document.createElement("h2");
  title.textContent = heading;
  box.append(title);
  status.append(box);
  return box;
}

function clearOutput(): void {
  status.replaceChildren();
  letters.replaceChildren();
  printButton.disabled = true;
}

function showFailure(heading: string, message: string): void {
  clearOutput();
  const box = statusBox("bad", heading);
  const paragraph = document.createElement("p");
  paragraph.textContent = message;
  box.append(paragraph);
}

async function run(): Promise<void> {
  clearOutput();

  const csvFile = csvInput.files?.item(0) ?? null;
  let csvText: string;
  if (csvFile !== null) {
    csvText = await csvFile.text();
  } else if (useSampleCsv) {
    csvText = sampleCsv;
  } else {
    showFailure("No gifts file yet", "Choose your CSV file of gifts in step 2, then try again.");
    return;
  }

  const logoFile = logoInput.files?.item(0) ?? null;
  const organization: OrganizationInput = {
    legalName: legalName.value,
    ein: ein.value,
    address: address.value,
    signerName: signerName.value,
    signerTitle: signerTitle.value,
    taxYear: taxYear.value,
    letterDate: letterDate.value,
    logoDataUrl: logoFile === null ? "" : await readAsDataUrl(logoFile),
  };

  const result = generate({
    csvText,
    organization,
    templates: {
      body: templateBody.value,
      noGoodsStatement: templateNoGoods.value,
      goodsStatement: templateGoods.value,
    },
  });

  if (!result.ok) {
    const count = result.problems.length;
    const box = statusBox(
      "bad",
      `No letters were made. ${count} ${count === 1 ? "thing needs" : "things need"} fixing first:`,
    );
    // renderProblems escapes every value; see src/render.ts.
    box.insertAdjacentHTML("beforeend", renderProblems(result.problems));
    return;
  }

  const okBox = statusBox(
    "ok",
    `${result.letterCount} ${result.letterCount === 1 ? "letter" : "letters"} ready`,
  );
  const summary = document.createElement("p");
  summary.textContent = `${result.giftCount} ${
    result.giftCount === 1 ? "gift" : "gifts"
  } totaling ${formatCents(result.totalCents)}. Check the total against your own records, read the letters below, then choose "Print or save as PDF".`;
  okBox.append(summary);

  if (result.notices.length > 0) {
    const noticeBox = statusBox("notice", "Worth a second look");
    const list = document.createElement("ul");
    list.className = "notice-list";
    for (const notice of result.notices) {
      const item = document.createElement("li");
      item.textContent = notice;
      list.append(item);
    }
    noticeBox.append(list);
  }

  // renderLetters escapes every value; see src/render.ts.
  letters.innerHTML = result.lettersHtml;
  printButton.disabled = false;
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  run().catch((error: unknown) => {
    showFailure(
      "Something went wrong",
      error instanceof Error ? error.message : "The files could not be read.",
    );
  });
});

csvInput.addEventListener("change", () => {
  useSampleCsv = false;
});

loadSampleButton.addEventListener("click", () => {
  // Invented organization and donors. The EIN prefix 00 is never issued.
  legalName.value = "Riverbend Neighborhood Pantry, Inc.";
  ein.value = "00-1234567";
  address.value = "410 Example Avenue\nMemphis, TN 38100";
  signerName.value = "Jordan Ellery";
  signerTitle.value = "Executive Director";
  taxYear.value = "2026";
  letterDate.value = "2027-01-15";
  csvInput.value = "";
  useSampleCsv = true;
  form.requestSubmit();
});

resetWordingButton.addEventListener("click", setWording);

printButton.addEventListener("click", () => {
  window.print();
});

mergeFieldList.textContent = BODY_FIELDS.map((field) => `{{${field}}}`).join("  ");
setWording();
setDateDefaults();
