/* Discovery surfaces are generated, not hand-maintained files, so they always
   agree with the configured base URL and the pages the build actually emits.

   A port of Controllers/SEOController.swift. */

import { DEFAULT_LOCALE, LOCALES, PAGE_PATHS } from "./strings.mjs";

export function robotsTxt(base) {
    return `User-agent: *
Allow: /

Sitemap: ${base}/sitemap.xml
`;
}

/** One <url> per page and locale, each listing the same page in every locale
    as an alternate (itself included, as the protocol asks) and x-default on
    the default locale. */
export function sitemapXML(base) {
    const urls = Object.values(PAGE_PATHS).flatMap((pathFor) => {
        const alternates = [
            ...LOCALES.map((locale) =>
                `    <xhtml:link rel="alternate" hreflang="${locale}" href="${base + pathFor(locale)}"/>`),
            `    <xhtml:link rel="alternate" hreflang="x-default" href="${base + pathFor(DEFAULT_LOCALE)}"/>`,
        ].join("\n");
        return LOCALES.map((locale) => `  <url>
    <loc>${base + pathFor(locale)}</loc>
${alternates}
  </url>`);
    }).join("\n");
    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls}
</urlset>
`;
}
