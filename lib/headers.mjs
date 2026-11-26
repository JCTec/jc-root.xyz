/* The security policy the Vapor middleware used to apply on every response.

   GitHub Pages sends none of these and offers no way to add them, so the
   policy is reapplied in two places, and this file is the single source both
   read from:

     - `<meta>` tags in the markup (see templates.mjs), which travel with the
       page and hold even on a direct origin hit; and
     - a Cloudflare Response Header Transform Rule, documented in README.md,
       which is the only way to deliver the ones that have no meta equivalent.

   A port of SiteHeadersMiddleware. */

const CSP_DIRECTIVES = [
    "default-src 'self'",
    "script-src 'self'",
    // 'unsafe-inline' for styles only: small inline style attributes in
    // templates. Scripts have no such exemption.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    // The site has no form, so nothing may be submitted anywhere.
    "form-action 'none'",
];

/** `frame-ancestors` is silently ignored when a CSP arrives in a `<meta>`
    element; browsers log it and move on. It is therefore delivered only as a
    header, which is the honest reason the meta tag is not sufficient on its
    own and Cloudflare is not optional. */
const FRAME_ANCESTORS = "frame-ancestors 'none'";

export const CSP_META = CSP_DIRECTIVES.join("; ");
export const CSP_HEADER = [...CSP_DIRECTIVES, FRAME_ANCESTORS].join("; ");

/** HSTS is the one header the origin sends itself, and the edge does not.
 *
 * scripts/serve.mjs, the origin on Heroku, sends it on every response. It is
 * the value GitHub Pages sent while it was the origin (it set it on a custom
 * domain with Enforce HTTPS, unconfigurable): a year, which is where the old
 * 300 → 86400 → 31536000 ladder was headed anyway. Moving off Pages must not
 * quietly drop it.
 *
 * It carries no `includeSubDomains` and no `preload`. Either is a promise about
 * every name under the domain, made for a year and slow to take back, and this
 * site has no need to make it.
 *
 * The edge deliberately does *not* send it too: two sources for one header
 * is how they end up disagreeing. Named here, because "we chose not to send it
 * at the edge" and "we forgot" look identical in a header dump six months from
 * now.
 */
export const HSTS_FROM_ORIGIN = "max-age=31556952";

export const REFERRER_POLICY = "strict-origin-when-cross-origin";
export const PERMISSIONS_POLICY = "camera=(), microphone=(), geolocation=()";

/** Everything the edge has to add, as it should appear in the Cloudflare rule.
    No HSTS: the origin sends it (see HSTS_FROM_ORIGIN). */
export const EDGE_HEADERS = {
    "Content-Security-Policy": CSP_HEADER,
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": REFERRER_POLICY,
    "Permissions-Policy": PERMISSIONS_POLICY,
};
