/* Everything the page templates need, resolved at build time.

   A port of Controllers/PageController.swift and the AppConfig half of
   Support/AppConfig.swift. `t` is the full string table for the page's locale;
   templates reference codes only. */

import { deriveAssetVersion } from "./asset-version.mjs";
import { cvPathFor, cvVersion } from "./cv-content.mjs";
import { cv } from "./cv-template.mjs";
import { credentials, degrees, events, languages } from "./education.mjs";
import { openSource, projectCards, shelfApps } from "./projects.mjs";
import { skillItems } from "./skills.mjs";
import { DEFAULT_LOCALE, homePath, htmlLang, LOCALES, ogLocale, PAGE_PATHS } from "./strings.mjs";
import { homePerson } from "./structured-data.mjs";

/**
 * Operational values (hosts, versions, destinations) with safe defaults.
 * Nothing here is UI copy; UI copy belongs in `site/strings/`.
 *
 * The environment still wins for every one of them, so a build can pin any
 * value by hand. Unlike the Vapor original, `CANONICAL_HOST` has a default:
 * this repository builds exactly one site, and a CI run that forgot to set it
 * would publish `http://localhost:8080` into every canonical URL, hreflang and
 * sitemap entry with nothing failing. Point a local build somewhere else with
 * `SITE_BASE_URL`, which still overrides it.
 */
export function loadConfig({ publicDirectory, env = process.env } = {}) {
    const canonicalHost = env.CANONICAL_HOST || "jc-root.xyz";
    const siteBaseURL = env.SITE_BASE_URL || `https://${canonicalHost}`;
    // "dev" only survives when the public directory is unreadable.
    const assetVersion =
        env.ASSET_VERSION || (publicDirectory && deriveAssetVersion(publicDirectory)) || "dev";

    return {
        canonicalHost,
        siteBaseURL,
        assetVersion,
        githubURL: env.GITHUB_URL || "https://github.com/JCTec",
        linkedInURL: env.LINKEDIN_URL || "https://www.linkedin.com/in/jctec",
        appStoreURL:
            env.APPSTORE_URL ||
            "https://apps.apple.com/developer/juan-carlos-estevez-rodriguez/id1346871945",
        /* The published CV, served from this site.

           It was a GitHub release asset first, and that was wrong: a release
           asset on a private repository is only served to an authenticated
           browser session, so the download button 404'd for precisely the
           people it exists for. Here it needs no GitHub account, no release
           tag to survive, and it goes public at the same moment the site does.

           Still never committed: CI copies it into dist/ after the render,
           the same way build.mjs writes index.html. Root-absolute so it runs
           through the base path like every other URL the page emits, and named
           for a stranger's Downloads folder rather than "cv.pdf". This is the
           default locale's copy; the others derive from it, see cvPathFor. */
        cvPath: env.CV_PATH || "/juan-carlos-estevez-cv.pdf",
        /* The footer year. A server computed this per request; a static build
           freezes it, so CI rebuilds on a schedule (see .github/workflows). */
        year: Number(env.BUILD_YEAR) || new Date().getFullYear(),
    };
}

/** How many roles the work history holds, counted from the catalog rather than
    written down, so a role added to en.strings needs no other edit. */
function experienceCount(table) {
    const indices = Object.keys(table)
        .map((key) => key.match(/^exp(\d+)_role$/))
        .filter(Boolean)
        .map((match) => Number(match[1]));
    return indices.length === 0 ? 0 : Math.max(...indices);
}

/** Work history, newest first; copy comes from the strings catalog.
    `highlights` are the one to three short points the Experience page opens a
    role with, null for a role that has none: the page then shows its full
    text straight away. The CV prints the full text and never these. */
function experienceCards(s, table, count) {
    return Array.from({ length: count }, (_, i) => {
        const index = i + 1;
        return {
            role: s(`exp${index}_role`),
            company: s(`exp${index}_company`),
            meta: s(`exp${index}_meta`),
            description: s(`exp${index}_desc`),
            highlights: table[`exp${index}_highlights`]?.split("|") ?? null,
        };
    });
}

export function absoluteURL(path, base) {
    return base + path;
}

/** The whole render context for one locale: both its pages, and its CV. */
export function buildPageContext({ locale, config, table }) {
    // Fallback to the code itself on a missing key; tests enforce that this
    // never happens for keys referenced by the template or built here.
    const s = (code) => (table[code] === undefined ? code : table[code]);

    const base = config.siteBaseURL;
    const homeURL = absoluteURL(homePath(locale), base);
    const links = {
        github: config.githubURL,
        linkedin: config.linkedInURL,
        appStore: config.appStoreURL,
    };

    /* What differs between the two pages' <head> and bar. `alternates` is the
       same page in every locale, this one included, in LOCALES order: the
       hreflang links and the language toggle are both drawn from it, so
       changing language on Experience stays on Experience. */
    const page = (name, title, description) => {
        const pathFor = PAGE_PATHS[name];
        return {
            name,
            title,
            description,
            path: pathFor(locale),
            canonicalURL: absoluteURL(pathFor(locale), base),
            alternates: LOCALES.map((code) => ({
                locale: code,
                path: pathFor(code),
                url: absoluteURL(pathFor(code), base),
            })),
        };
    };

    const projects = projectCards(s);
    const ctx = {
        locale: htmlLang(locale),
        ogLocale: ogLocale(locale),
        assetVersion: config.assetVersion,
        pages: {
            home: page("home", s("meta_title"), s("meta_description")),
            experience: page("experience", s("page_experience_title"), s("page_experience_description")),
        },
        defaultLocale: DEFAULT_LOCALE,
        t: table,
        s,
        selectedProjects: projects.selected,
        otherProjects: projects.other,
        shelf: shelfApps(s),
        openSource: openSource(s),
        experience: experienceCards(s, table, experienceCount(table)),
        degrees: degrees(table),
        credentials: credentials(table),
        events: events(table),
        languages: languages(table),
        /* The skills, in their groups, in the order the Experience page shows them. */
        stackGroups: [
            { label: s("stack_apple_label"), items: skillItems(s("stack_apple_items")) },
            { label: s("stack_quality_label"), items: skillItems(s("stack_quality_items")) },
            { label: s("stack_a11y_label"), items: skillItems(s("stack_a11y_items")) },
            { label: s("stack_creative_label"), items: skillItems(s("stack_creative_items")) },
            { label: s("stack_also_label"), items: skillItems(s("stack_also_items")) },
        ],
        year: config.year,
        links,
        /* This locale's own CV. Same-origin, so it goes through `u()` in the
           template, not `esc()`. */
        cvPath: cvPathFor(locale, config.cvPath),
        /* Absolute URL of the social preview card (og:image / twitter:image),
           stamped like every other long-cached asset: /icons/ is immutable for
           a year, and LinkedIn, Slack and the rest cache a preview by its URL,
           so an edited card only reaches them under a new one. */
        ogImageURL: `${base}/icons/og-card.png?v=${config.assetVersion}`,
        /* Pre-serialized JSON-LD, emitted raw. Built in JS because escaping it
           as markup would corrupt JSON inside a <script>; see structured-data. */
        jsonLD: homePerson({
            name: s("hero_name"),
            /* The page's own wording first, then the one people also search
               for ("developer" or "engineer"); both name the same role. */
            jobTitle: [s("hero_role"), s("job_title_alt")],
            description: s("meta_description"),
            url: homeURL,
            sameAs: [links.github, links.linkedin, links.appStore],
        }),
    };
    /* What the Download CV button links: this locale's CV, stamped with a hash
       of the CV this same context renders (see cvVersion). The PDF is built
       from exactly that HTML, so the stamp changes when, and only when, the
       file a visitor downloads does. */
    ctx.cvHref = `${ctx.cvPath}?v=${cvVersion(cv(ctx, config))}`;
    /* The name a phone saves it under: the file's own, without the stamp. The
       button carries `download` so a tap saves the PDF instead of opening a
       viewer the visitor then has to find the share sheet in. */
    ctx.cvFilename = ctx.cvPath.split("/").pop();
    return ctx;
}
