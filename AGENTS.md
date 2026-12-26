# AGENTS.md: donor-letters

Canonical instructions for any AI agent or contributor working in this repository. `CLAUDE.md` points here.

## What this is

A Spark901 tool: browser-only year-end donor acknowledgment letters. CSV in, printable letters out. See `README.md`.

## Spark901 commitments (set by the owner, 2026-12-25). Every Spark901 tool follows these.

1. **Self-funded, and say so.** Spark901 builds these tools on its own time and money, without waiting for a client, grant or sponsor. README and the website page for each tool state plainly that it was self-funded. This is how people see steady progress and a long-term commitment.
2. **One-click self-hosting.** Every tool ships a working "Deploy with Vercel" button and a `vercel.json`, so a nonprofit can run its own copy on its own account and domain with nothing to configure. This is the main thing that sets Spark901 apart from other IT providers. Never add a required environment variable, database or login to a tool that does not need one.
3. **Free tool, paid help.** The tool is always free to use and self-deploy. What Spark901 charges for is optional managed setup and consulting for organizations that would rather not deploy it themselves. Never put the tool, its documentation or its demo video behind a paywall.
4. **Flexible, not restrictive.** Safe behaviour is the default, but a limit that only exists to keep the code simple should become an option the user can change. When an option relaxes a safety default, the screen must say exactly what was left out or merged.
5. **Honest claims.** Spark901 is a Tennessee LLC, not a 501(c)(3). Never imply payments to Spark901 are tax-deductible. Never claim a tool gives legal or tax advice or meets any compliance standard.

## Rules for this repository

- **No network, no storage.** The page makes no requests after it loads and stores nothing. `tests/no-network.test.ts` and the Content-Security-Policy in `csp.ts` enforce this. Do not weaken either without the owner's explicit approval.
- **No real donor data, ever.** Fixtures use invented names only. `.gitignore` blocks `*.csv` outside `fixtures/`.
- **Deterministic output.** No clock, locale or randomness in `src/` outside `main.ts`. Changes to letters show up as diffs in `tests/golden/`; update with `npm run test:update-golden` and review the diff.
- **TypeScript strict.** No `any`, no `@ts-ignore`, no `as` assertions (ESLint enforces all three). Validate all outside input with Zod in `src/schema.ts` or `src/settings.ts`.
- **Wording notice stays.** The advisor-review notice in the page and README is not optional.
- **License is Apache-2.0** (owner's choice, 2026-12-26). Keep `LICENSE` and `NOTICE`; do not change the license without the owner.
- Done means `npm run lint`, `npm run type-check`, `npm test` and `npm run build` all pass.
- Nothing is pushed or published without the owner's explicit go.
