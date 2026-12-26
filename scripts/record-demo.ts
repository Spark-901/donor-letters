/**
 * Records the demo video: docs/demo/donor-letters-demo.webm
 *
 *   npm run build && npm run demo:record
 *
 * Drives the BUILT app (dist/) in a real browser, exactly as a person would,
 * using only the invented data in fixtures/. Re-run it after any change to
 * the page so the video never shows something the app no longer does.
 *
 * Uses the Chrome or Edge already installed on this computer. One-time setup
 * for the recorder: `npx playwright-core install ffmpeg`.
 *
 * If a full `ffmpeg` is on the PATH, the recording is also converted to a
 * much smaller MP4 plus a poster image, and the large WebM is removed.
 *
 * The captions are added by this script for the recording only; they are not
 * part of the app. That is the one reason the recording turns off the page's
 * Content-Security-Policy (`bypassCSP`), which would otherwise block them.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium, type Page } from "playwright-core";
import { preview } from "vite";

// fileURLToPath, not URL.pathname: the checkout path may contain spaces.
const root = fileURLToPath(new URL("../", import.meta.url));
const fixture = (name: string): string =>
  fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));
const outputDir = fileURLToPath(new URL("../docs/demo/", import.meta.url));
const outputFile = `${outputDir}donor-letters-demo.webm`;
const mp4File = `${outputDir}donor-letters-demo.mp4`;
const posterFile = `${outputDir}donor-letters-demo-poster.jpg`;
const scratchDir = `${outputDir}.recording/`;

const SIZE = { width: 1280, height: 720 };
const PORT = 4318;

const CAPTION_CSS = `
  #demo-caption {
    position: fixed; left: 50%; bottom: 28px; transform: translateX(-50%);
    max-width: 1000px; padding: 14px 26px; border-radius: 12px;
    background: rgba(28, 25, 23, 0.94); color: #fff;
    font: 600 24px/1.35 system-ui, "Segoe UI", sans-serif; text-align: center;
    box-shadow: 0 6px 24px rgba(0, 0, 0, 0.35); z-index: 9999;
    transition: opacity 250ms; opacity: 0;
  }
  #demo-caption.on { opacity: 1; }
  @media print { #demo-caption { display: none; } }
`;

const pause = (page: Page, ms: number): Promise<void> => page.waitForTimeout(ms);

async function caption(page: Page, text: string, holdMs: number): Promise<void> {
  await page.evaluate((value) => {
    let box = document.getElementById("demo-caption");
    if (box === null) {
      box = document.createElement("div");
      box.id = "demo-caption";
      document.body.append(box);
    }
    box.textContent = value;
    box.classList.add("on");
  }, text);
  await pause(page, holdMs);
}

async function scrollTo(page: Page, selector: string, offset = 90): Promise<void> {
  await page.evaluate(
    ({ target, gap }) => {
      const element = document.querySelector(target);
      if (element !== null) {
        const top = element.getBoundingClientRect().top + window.scrollY - gap;
        window.scrollTo({ top, behavior: "smooth" });
      }
    },
    { target: selector, gap: offset },
  );
  await pause(page, 1100);
}

async function typeInto(page: Page, selector: string, text: string): Promise<void> {
  await page.click(selector);
  await page.keyboard.type(text, { delay: 28 });
}

function ffmpeg(args: string[]): boolean {
  return spawnSync("ffmpeg", ["-y", "-v", "error", ...args], { stdio: "inherit" }).status === 0;
}

function convertToMp4(): void {
  const encoded = ffmpeg([
    "-i", outputFile,
    "-c:v", "libx264", "-preset", "slow", "-crf", "26", "-pix_fmt", "yuv420p",
    "-movflags", "+faststart", "-an", mp4File,
  ]);
  if (!encoded) {
    console.log("ffmpeg not found or failed: kept the WebM, no MP4 made.");
    return;
  }
  ffmpeg(["-ss", "3", "-i", mp4File, "-frames:v", "1", "-update", "1", posterFile]);
  rmSync(outputFile, { force: true });
  console.log(`Saved ${mp4File} and ${posterFile}`);
}

async function run(): Promise<void> {
  rmSync(scratchDir, { recursive: true, force: true });
  mkdirSync(scratchDir, { recursive: true });

  const server = await preview({
    root,
    preview: { port: PORT, strictPort: true, host: "127.0.0.1" },
  });
  const browser = await chromium.launch({
    channel: process.env["DEMO_BROWSER_CHANNEL"] ?? (process.platform === "win32" ? "msedge" : "chrome"),
  });

  try {
    const context = await browser.newContext({
      viewport: SIZE,
      recordVideo: { dir: scratchDir, size: SIZE },
      bypassCSP: true,
    });
    const page = await context.newPage();
    await page.goto(`http://127.0.0.1:${PORT}/`);
    await page.addStyleTag({ content: CAPTION_CSS });

    await caption(page, "Donor Letters: year-end thank-you letters from a spreadsheet", 3200);
    await caption(page, "Free. Runs in your browser. Your donor data never leaves this computer.", 3800);

    await scrollTo(page, "#letter-form");
    await caption(page, "1. Type in your organization's details", 900);
    await typeInto(page, "#org-legal-name", "Riverbend Neighborhood Pantry, Inc.");
    await typeInto(page, "#org-ein", "00-1234567");
    await typeInto(page, "#org-address", "410 Example Avenue\nMemphis, TN 38100");
    await typeInto(page, "#org-signer-name", "Jordan Ellery");
    await typeInto(page, "#org-signer-title", "Executive Director");
    await page.fill("#org-tax-year", "2026");
    await page.fill("#org-letter-date", "2027-01-15");
    await pause(page, 900);

    await scrollTo(page, "#gifts-csv", 160);
    await caption(page, "2. Choose your spreadsheet of gifts (one row per gift)", 1200);
    await page.setInputFiles("#gifts-csv", fixture("malformed-rows.csv"));
    await pause(page, 1500);

    await scrollTo(page, "#template-body", 120);
    await caption(page, "3. Edit the wording if you like. Have your own advisor confirm it.", 3600);

    await scrollTo(page, "#option-row-problems", 140);
    await caption(page, "4. Options let you decide how strict to be", 2800);

    await scrollTo(page, "#generate", 420);
    await caption(page, "Every row is checked before any letter is made", 1300);
    await page.click("#generate");
    await scrollTo(page, "#status", 60);
    await caption(page, "Mistakes are listed by spreadsheet row and column. No letters until it is right.", 5200);

    await scrollTo(page, "#gifts-csv", 160);
    await caption(page, "Fix the file, choose it again", 1200);
    await page.setInputFiles("#gifts-csv", fixture("sample-gifts.csv"));
    await pause(page, 1200);
    await scrollTo(page, "#generate", 420);
    await caption(page, "Generate again", 700);
    await page.click("#generate");
    await caption(page, "6 letters, 9 gifts. Check the total against your own records.", 100);
    await scrollTo(page, "#status", 60);
    await caption(page, "6 letters, 9 gifts. Check the total against your own records.", 4200);

    await scrollTo(page, "#letters .letter:nth-child(1)", 20);
    await caption(page, "One letter per donor, with every gift itemized and totaled", 3200);
    await scrollTo(page, "#letters .letter:nth-child(1) .gift-table", 120);
    await caption(page, "Dinners, tickets and other benefits are listed with their value", 4200);
    await scrollTo(page, "#letters .letter:nth-child(6)", 20);
    await caption(page, "Several gifts from one donor become one letter", 2200);
    await scrollTo(page, "#letters .letter:nth-child(6) .gift-table", 160);
    await pause(page, 2600);

    await scrollTo(page, "#print", 420);
    await caption(page, "Print them, or save as a PDF. One donor per page.", 3600);
    await caption(page, "Built and self-funded by Spark901. Free to use. One click to host your own copy.", 5000);

    const video = page.video();
    await context.close();
    if (video === null) {
      throw new Error("The browser did not record a video.");
    }
    await video.saveAs(outputFile);
    console.log(`Saved ${outputFile}`);
    convertToMp4();
  } finally {
    await browser.close();
    await server.close();
    rmSync(scratchDir, { recursive: true, force: true });
  }
}

await run();
