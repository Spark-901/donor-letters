# Donor Letters

A small web page that turns a spreadsheet of gifts into year-end acknowledgment letters, one per donor, ready to print or save as a PDF.

File in, letters out. There is no login, no server, no database and nothing to install for the people who use it.

> **Have your own advisor confirm the wording.**
> The default letter text is a starting point only. This project does not give legal or tax advice and makes no claim that its letters satisfy IRS or state requirements for any organization. Each nonprofit must have its own accountant or attorney review the wording before sending letters. The same notice is shown in the app.

**Self-funded by Spark901.** No grant, client or sponsor paid for this tool. Spark901 built it on its own time and money so Memphis nonprofits can use it for free.

## Deploy your own copy

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FSpark-901%2Fdonor-letters&project-name=donor-letters&repository-name=donor-letters)

One click gives your organization its own private copy, on your own Vercel account and your own domain:

1. Click the button and sign in to Vercel (the free plan is enough).
2. Vercel copies this code into a GitHub repository that you own, builds it, and gives you a web address.
3. Optional: add your own domain (for example `letters.yourorg.org`) under Project, Settings, Domains.

There is nothing to configure: no database, no passwords, no environment variables. `vercel.json` in this repository already sets the security headers, including the rule that stops the page from sending data anywhere.

**Would rather not do this yourself?** Spark901 can set it up, put it on your domain and keep it updated as a paid managed setup. The tool itself stays free either way. Contact hello@spark901.com.

## What it does

1. You type in your organization's details (legal name, EIN, signer, optional logo and mailing address).
2. You choose a CSV file with one row per gift.
3. It checks every row. If anything is wrong it tells you the spreadsheet row and the column, and makes **no** letters until the file is fixed. A letter with a silently missing gift is worse than no letter.
4. It combines each donor's gifts into one letter with an itemized table and a total.
5. You read the letters on screen, then use the browser's print dialog to print them or "Save as PDF". Each donor starts on a new page.

The letter wording is editable in the page, with merge fields such as `{{donor_name}}` and `{{org_name}}`.

## Privacy

**Donor data never leaves the browser.**

- All reading, checking and letter-building happens in the browser tab, in JavaScript.
- The page makes no network requests after it loads. No analytics, no fonts or scripts from other sites, no error reporting.
- Nothing is saved: no cookies, no local storage, no database. Closing or reloading the tab erases everything.

This is enforced in two places, so it does not depend on anyone remembering it:

- The built page carries a Content-Security-Policy with `connect-src 'none'` (see `vite.config.ts`). The browser itself refuses any request the page might try to make.
- `tests/no-network.test.ts` fails if the source contains a network or storage API (`fetch`, `XMLHttpRequest`, `localStorage`, and so on) or any external URL.

The `.gitignore` blocks every `*.csv` outside `fixtures/` so a real donor file cannot be committed by accident. Everything in `fixtures/` is invented.

## CSV column spec

One row per gift. The first row must be a header row. Column order does not matter. Header names are matched ignoring capitals, spaces and punctuation, so `Donor Name` and `donor_name` are the same. Extra columns are ignored.

| Column | Required | What goes in it |
|---|---|---|
| `donor_name` | yes | Name as it should appear on the letter. |
| `gift_date` | yes | `YYYY-MM-DD` (2026-03-05) or `M/D/YYYY` (3/5/2026). Must be a real date. |
| `amount` | yes | Dollars, greater than zero. `250`, `250.00`, `$1,250.00` all work. At most two decimal places. No negative numbers. |
| `address` | one of the two address forms | The whole mailing address in one cell. Line breaks inside the cell become lines on the letter. |
| `address_line1`, `city`, `state`, `postal_code` | one of the two address forms | The address in separate columns. Used when there is no `address` column. |
| `address_line2` | no | Apartment, suite, etc. (separate-column form only). |
| `salutation` | no | How to greet the donor: `Marisol`, `Mr. and Mrs. Reyes`. Blank means the donor name is used. |
| `goods_services_value` | no | Estimated value of anything the donor received in exchange (a dinner, a ticket). Leave blank if nothing. |
| `goods_services_description` | no | Short description of what was received. If you fill this in, `goods_services_value` must also be filled in (use `0` if it had no value). |

Common header names from other systems are understood: `Name`, `Full Name`, `Mailing Address`, `Street`, `Address 1`, `Address 2`, `Zip`, `Zip Code`, `Date`, `Donation Date`, `Gift Amount`, `Donation Amount`, `Greeting`. The full list is `HEADER_ALIASES` in `src/schema.ts`.

Rules worth knowing:

- A value that contains a comma must be wrapped in double quotes (`"1,500.00"`, `"12 Example St, Apt 4"`). Spreadsheet programs do this for you when you export to CSV.
- Limit: 5,000 gift rows per file.

## Options

Each has a safest default. Change them on the page under "Options".

| Option | Default | Other choice |
|---|---|---|
| If a gift row has a problem | Stop and make no letters until it is fixed | Leave that row out, list it on screen, and make the other letters |
| Rows are the same donor when | Name and address both match (capitals and extra spaces ignored) | The name matches, even if the address differs. One letter, sent to the address on the donor's first row |
| If a gift is dated outside the tax year | Leave it out and list the rows | Stop and make no letters until it is fixed |

Why the defaults are strict: a letter with a silently missing gift, or one that merges two different people who share a name, is worse than no letter. The other choices exist for files where you know that risk does not apply, and the page always says what was left out or merged.

## Settings file

The page remembers nothing between visits. To avoid retyping, "Save settings file" downloads a small JSON file with your organization details, logo, wording and options. "Load settings file" reads it back next time. The file stays on your computer and never contains donor data.

See `fixtures/sample-gifts.csv` for a working example. The "Try it with made-up sample data" button in the app loads that same file.

## Merge fields

Letter body: `{{salutation}}` `{{donor_name}}` `{{org_name}}` `{{ein}}` `{{tax_year}}` `{{letter_date}}` `{{gift_count}}` `{{total_amount}}` `{{total_goods_services}}` `{{goods_services_statement}}` `{{signer_name}}` `{{signer_title}}` `{{gift_table}}`

- `{{gift_table}}` must appear exactly once, on its own line with a blank line above and below.
- `{{goods_services_statement}}` becomes one of two editable statements, depending on whether the donor received anything in exchange.
- A misspelled field is reported as a problem instead of being printed in a letter.
- Wording is plain text. Anything typed there, and anything in the CSV, is shown as text and can never run as code.

## Run it locally

Needs Node.js 20.11 or newer.

```sh
npm ci
npm run dev        # development server with live reload
```

To try the real built version:

```sh
npm run build      # type-check, then build into dist/
npm run preview    # serve dist/ on a local address
```

`dist/` is a plain static folder and can be hosted anywhere that serves files. It must be opened through a web server (`npm run preview` or any static host); browsers do not run it from a double-clicked `file://` path.

## Checks

```sh
npm run lint        # ESLint, strict type-aware rules
npm run type-check  # TypeScript, strict
npm test            # unit tests + golden-file tests
npm run build
```

`.github/workflows/ci.yml` runs the same four commands.

A short demo video is in `docs/demo/donor-letters-demo.mp4`. `npm run demo:record` re-records it from the built app using only the made-up sample data.

### Golden-file tests

`tests/golden/*.html` holds the approved output for each synthetic CSV in `fixtures/`. The tests run the same `generate()` function the browser calls and compare the result byte for byte.

| Fixture | Golden file | Covers |
|---|---|---|
| `single-gift.csv` | `single-gift.html` | One donor, one gift |
| `multiple-gifts.csv` | `multiple-gifts.html` | Several gifts combined, date order, name/address matching, logo |
| `goods-services.csv` | `goods-services.html` | Goods-or-services columns and statement |
| `malformed-rows.csv` | `malformed-rows.html` | The problem list; asserts no letters are made |
| `sample-gifts.csv` | `sample-gifts.html` | The sample shipped in the app, including HTML-escaping |
| `single-address-aliases.csv` | `single-address-aliases.html` | One `address` column, common header names, salutation |
| `malformed-rows.csv` (skip option) | `malformed-rows-skipped.html` | Letters made when bad rows are left out by choice |

Output is deterministic: same input, same bytes, in any browser or Node version (no clock, locale or randomness in the letter code). Money is handled as whole cents.

To review a change to wording or layout, read the diff of the golden files; they are the letters. After an intended change run `npm run test:update-golden` and commit the updated files.

## How the code is laid out

| File | Job |
|---|---|
| `src/csv.ts` | Reads CSV text into rows. |
| `src/schema.ts` | Zod schemas: the only place input is validated. |
| `src/values.ts` | Money (integer cents) and date parsing and formatting. |
| `src/gifts.ts` | Rows to validated gifts, or problems naming row and column. |
| `src/donors.ts` | Groups gifts by donor and totals them. |
| `src/template.ts` | Default wording and merge fields. |
| `src/render.ts` | Builds the letter HTML. Escapes every value. |
| `src/generate.ts` | The whole pipeline as one pure function. |
| `src/settings.ts` | The settings file: save and load, validated on load. |
| `src/main.ts` | Browser glue: reads the form, calls `generate()`, shows the result. |
| `csp.ts`, `vercel.json` | The lock-down policy and the Vercel deploy settings. `tests/deploy-config.test.ts` keeps them in step. |
| `scripts/record-demo.ts` | Records the demo video (`npm run demo:record`). |

One runtime dependency: [Zod](https://zod.dev).

## Not included

- No e-mailing or mailing of letters.
- Nothing is stored by the app. Use the settings file to carry your setup between sessions.
- No PDF file generation; the browser's own "Save as PDF" is used.
- No handling of non-cash gifts (stock, vehicles, in-kind) beyond what you write yourself in the wording.

## License

Apache-2.0. Free to use, copy, modify and distribute. See [LICENSE](LICENSE) and [NOTICE](NOTICE).

---

Built and self-funded by Spark901, a Tennessee LLC that builds open-source software for Memphis nonprofits. Spark901 is not a 501(c)(3); payments to Spark901 are generally not tax-deductible.
