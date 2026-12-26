/**
 * Content-Security-Policy for the app, in one place.
 *
 * `connect-src 'none'` makes the browser itself refuse any network request the
 * page might try to make, so "data never leaves the browser" is enforced, not
 * just promised.
 *
 * Used twice:
 *  - vite.config.ts writes it into the built index.html as a <meta> tag, so it
 *    holds on ANY static host.
 *  - vercel.json sends it as a response header too (plus frame-ancestors,
 *    which only works as a header). tests/deploy-config.test.ts fails if the
 *    two drift apart.
 */
export const CSP_DIRECTIVES: readonly string[] = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "connect-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
];

export const CSP_META = CSP_DIRECTIVES.join("; ");

/** Header form: the same policy plus the header-only clickjacking guard. */
export const CSP_HEADER = [...CSP_DIRECTIVES, "frame-ancestors 'none'"].join("; ");
