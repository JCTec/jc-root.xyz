/* The site's two pages, and the CV's sections, as functions returning strings.

   `home` is the shelf of projects, `experience` everything about the person;
   they share the document (`base`), the bar, the contact section and the
   footer. `contentSections` is the CV's form of the same facts, laid out for
   paper; lib/cv-template.mjs puts a print stylesheet over it.

   Every interpolation of a catalog or config value goes through `esc`: a
   template literal escapes nothing, and the test suite enforces the rule. */

import { esc } from "./html.mjs";
import { COFFEE_SVG, COFFEE_URL } from "./coffee-button.mjs";
import { CSP_META, REFERRER_POLICY } from "./headers.mjs";
import { EMAIL, sentences, shortDate } from "./cv-content.mjs";
import { projectLinks } from "./projects.mjs";

export function base(ctx, page, body) {
    const v = esc(ctx.assetVersion);
    return `<!DOCTYPE html>
<html lang="${esc(ctx.locale)}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <!-- The origin serves no headers of its own: GitHub Pages cannot set them.
         What can travel in the markup travels here, so the policy holds even on
         a direct hit that bypasses the edge. The rest (nosniff, X-Frame-Options,
         Permissions-Policy, HSTS, and frame-ancestors, which is ignored in a
         meta CSP) is delivered by the Cloudflare rule documented in README.md.
         Both are generated from lib/headers.mjs so they cannot drift apart. -->
    <meta http-equiv="Content-Security-Policy" content="${esc(CSP_META)}">
    <meta name="referrer" content="${esc(REFERRER_POLICY)}">
    <title>${esc(page.title)}</title>
    <meta name="description" content="${esc(page.description)}">
    <link rel="canonical" href="${esc(page.canonicalURL)}">
${alternateLinks(ctx, page)}
    <meta property="og:title" content="${esc(page.title)}">
    <meta property="og:description" content="${esc(page.description)}">
    <meta property="og:type" content="profile">
    <meta property="og:url" content="${esc(page.canonicalURL)}">
    <meta property="og:locale" content="${esc(ctx.ogLocale)}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${esc(page.title)}">
    <meta name="twitter:description" content="${esc(page.description)}">
    <meta name="twitter:image" content="${esc(ctx.ogImageURL)}">
    <meta property="og:image" content="${esc(ctx.ogImageURL)}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta property="og:image:alt" content="${esc(ctx.t.og_image_alt)}">
    <meta name="theme-color" content="#0a0a0b">
    <link rel="icon" href="${esc("/icons/favicon.svg")}?v=${v}" type="image/svg+xml">
    <link rel="apple-touch-icon" href="${esc("/icons/apple-touch-icon.png")}?v=${v}">
    <!-- Serialized in JS and emitted raw. HTML-escaping its values would
         publish a literal &amp; to crawlers the first time a value contained an
         ampersand, because HTML parsers do not decode entities inside a script
         element. structured-data.mjs re-escapes < > and & as JSON escapes, so
         no value can break out. -->
    <script type="application/ld+json">${ctx.jsonLD}</script>
    <link rel="stylesheet" href="${esc("/vendor/bootstrap/css/bootstrap.min.css")}?v=${v}">
    <link rel="stylesheet" href="${esc("/css/site.css")}?v=${v}">
    <!-- Not deferred, on purpose: it applies the visitor's saved reading
         settings to <html> before the first paint, so a larger size or the
         high-contrast palette never flashes in after the default one. -->
    <script src="${esc("/js/reading.js")}?v=${v}"></script>
</head>
<body>
    <!-- Layout styles are inline, not in site.css, on purpose: HTML and CSS are
         cached apart and under separate policies, so a returning visitor can run
         today's markup against an older stylesheet. A stale stylesheet would
         leave this canvas in normal flow as a viewport-sized block at the top of
         the page. CSP allows style attributes; it does not allow inline
         <script>. -->
    <canvas class="roots-canvas" aria-hidden="true"
            style="position:fixed;inset:0;width:100vw;height:100vh;z-index:-1;pointer-events:none;"></canvas>
${body}
    <script src="${esc("/vendor/bootstrap/js/bootstrap.bundle.min.js")}?v=${v}" defer></script>
    <script src="${esc("/js/app.js")}?v=${v}" defer></script>
    <script src="${esc("/js/roots.js")}?v=${v}" defer></script>
</body>
</html>
`;
}

/** One hreflang link to this same page per locale, plus x-default on the default locale. */
function alternateLinks(ctx, page) {
    const links = page.alternates.map((alt) =>
        `    <link rel="alternate" hreflang="${esc(alt.locale)}" href="${esc(alt.url)}">`);
    const fallback = page.alternates.find((alt) => alt.locale === ctx.defaultLocale);
    links.push(`    <link rel="alternate" hreflang="x-default" href="${esc(fallback.url)}">`);
    return links.join("\n");
}

/* The CV's header: the name, the role, the platforms, and the citizenship line
   with the address at its end. */
export function heroIdentity(ctx, { email }) {
    const { t } = ctx;
    return `        <h1 class="hero-name">${esc(t.hero_name)}</h1>
        <p class="hero-role">${esc(t.hero_role)}</p>
        <p class="hero-platforms">${esc(t.hero_platforms)}</p>
        <p class="hero-status">${esc(t.hero_status)} · <a href="mailto:${esc(email)}">${esc(email)}</a></p>`;
}

/* The reading settings the page offers, as [group, values], defaults first.
   Each value is a data-<group> attribute reading.js sets on <html>, and the
   CSS in site.css styles; the catalog labels it `reading_<group>_<value>`. */
export const READING_SETTINGS = [
    ["font", ["default", "opendyslexic", "atkinson"]],
    ["size", ["100", "115", "130", "150"]],
    ["contrast", ["standard", "high"]],
    ["spacing", ["standard", "wide"]],
];

/* The order the CV prints its sections in. Skills come right after About, so
   a reader meets the stack before the history. A section missing from this
   list still prints, after these. */
export const PRINT_SECTION_ORDER = [
    "about", "skills", "experience", "projects", "education", "credentials", "events", "languages",
];

/* The CV's sections: every fact the site states about the person, for paper.
   The site's pages lay the same render context out for the screen (see
   `experience` and `home`), so a role, a degree or a skill added to the
   catalogs is on both with no second step; a new kind of section is added to
   both by hand, and cv.test.mjs fails when a page has one the CV lacks.

   On paper a role's description is one bullet per sentence, a credential is
   one line without its note, every date is in the short form, and each entry
   is written in the order it reads, which is what a tagged PDF follows.
   `linkLabel` words a link, as a bare URL, and returns escaped markup. */
export function contentSections(ctx, { linkLabel }) {
    const { t } = ctx;
    const date = (text) => shortDate(text, ctx.locale);

    /* One bullet per sentence (or per sentences a no-break space joins; see
       sentences()), the words unchanged. */
    const bullets = (text) => sentences(text)
        .map((sentence) => `\n                        <li>${esc(sentence)}</li>`)
        .join("");

    const experience = ctx.experience.map((job) => `                <article class="exp-item">
                    <div class="d-flex justify-content-between align-items-baseline flex-wrap gap-1">
                        <h3 class="exp-role">${esc(job.role)}</h3>
                        <p class="exp-meta">${esc(date(job.meta))}</p>
                    </div>
                    <p class="exp-company">${esc(job.company)}</p>
                    <ul class="exp-bullets">${bullets(job.description)}
                    </ul>
                </article>`).join("\n");

    const cardLink = (link, project) => {
        const label = linkLabel(link, project);
        return `\n                    <a class="card-link" href="${esc(link.url)}" rel="noopener">${label}</a>`;
    };

    /* Laid out like the work history. The lines a degree may not have (a
       school, how it is taken, a note, an in-progress marker, a link to the
       school) are left out when empty; how it is taken follows the school on
       its line, "School · Online · City, Country", then the link's address,
       and the in-progress marker comes after that line. */
    const degrees = ctx.degrees.map((degree) => {
        const link = degree.url && degree.school
            ? cardLink({ kind: "site", url: degree.url }, { name: degree.school })
            : "";
        const schoolLine = [degree.school, degree.mode].filter(Boolean).map(esc).join(" · ");
        const details = [
            degree.school && `<p class="exp-company">${schoolLine}${link}</p>`,
            degree.status && `<p class="degree-status">${esc(degree.status)}</p>`,
            degree.note && `<p class="exp-desc">${esc(degree.note)}</p>`,
        ].filter(Boolean).map((line) => "\n                    " + line).join("");
        return `                <article class="exp-item">
                    <div class="d-flex justify-content-between align-items-baseline flex-wrap gap-1">
                        <h3 class="exp-role">${esc(degree.title)}</h3>
                        <p class="exp-meta">${esc(date(degree.dates))}</p>
                    </div>${details}
                </article>`;
    }).join("\n");

    /* One line, "Title (Type): Issuer · Date · link", written in that order and
       without the note. Conferences and workshops are laid out the same way,
       in a section of their own. */
    const credentialCards = (rows) => rows.map((credential) => {
        const sourceLink = credential.url
            ? cardLink({ kind: "site", url: credential.url }, { name: credential.title })
            : "";
        return `                <article class="cred-card">
                    <p class="cred-line"><span class="cred-title">${esc(credential.title)}</span> (${esc(credential.type)}): ${esc(credential.issuer)} · ${esc(date(credential.dates))}${sourceLink}</p>
                </article>`;
    }).join("\n");
    const credentials = credentialCards(ctx.credentials);
    const events = credentialCards(ctx.events);

    /* Name over level, read and shown in that order: "English, C2". */
    const languages = ctx.languages.map((language) => `                <div class="language-tile">
                    <dt class="language-name">${esc(language.name)}</dt>
                    <dd class="language-level">${esc(language.level)}</dd>
                </div>`).join("\n");

    /* Selected projects, the full entries: the name, then "tags · link ·
       link", then the description as bullets, like a role's. */
    const selectedProjects = ctx.selectedProjects.map((project) => {
        const links = projectLinks(project).map((link) => cardLink(link, project)).join("");
        return `                <article class="card-project">
                    <h3 class="card-title">${esc(project.name)}</h3>
                    <p class="card-meta"><span class="card-tags">${esc(project.tags)}</span>${links}</p>
                    <ul class="exp-bullets">${bullets(project.description)}
                    </ul>
                </article>`;
    }).join("\n");

    /* Other projects, the compact list: one row each, the name, its one-line
       description, then every link. */
    const otherProjects = ctx.otherProjects.map((project) => {
        const links = projectLinks(project).map((link) => cardLink(link, project)).join("");
        return `                <li class="other-project">
                    <span class="other-name">${esc(project.name)}</span>
                    <span class="other-line">${esc(project.line)}</span>${links}
                </li>`;
    }).join("\n");

    /* Each skill group is a line of text. */
    const chip = ({ text, href }) => href
        ? `<a class="chip" href="${esc(href)}" rel="noopener">${esc(text)}</a>`
        : `<span class="chip">${esc(text)}</span>`;
    const chips = (items) => items.map((item) => `                ${chip(item)}`).join("\n");
    const skillGroups = ctx.stackGroups.map((group) => `            <p class="stack-group-label">${esc(group.label)}</p>
            <div class="d-flex flex-wrap gap-2">
${chips(group.items)}
            </div>`).join("\n");

    /* About closes with the personal sentences; the weekend one is the page's
       alone. The availability line leaves out the citizenship, which is on the
       CV's header already. */
    const sections = {
        about: `    <section class="about" id="about">
        <div class="page-col">
            <h2 class="section-heading">${esc(t.about_heading)}</h2>
            <p class="about-body">${esc(t.about_body)} ${esc(t.about_personal)}</p>
            <p class="about-availability">${esc(t.about_availability)}</p>
        </div>
    </section>`,

        experience: `    <section class="experience" id="experience">
        <div class="page-col">
            <h2 class="section-heading">${esc(t.exp_heading)}</h2>
            <div class="vstack exp-list">
${experience}
            </div>
        </div>
    </section>`,

        projects: `    <section class="work" id="projects">
        <div class="page-col">
            <h2 class="ghost-heading">${esc(t.work_heading)}</h2>
            <div class="vstack gap-3 work-list">
${selectedProjects}
            </div>
            <h2 class="other-heading">${esc(t.other_heading)}</h2>
            <ul class="other-projects">
${otherProjects}
            </ul>
        </div>
    </section>`,

        education: `    <section class="edu-section" id="education">
        <div class="page-col">
            <h2 class="section-heading">${esc(t.edu_heading)}</h2>
            <div class="vstack">
${degrees}
            </div>
        </div>
    </section>`,

        credentials: `    <section class="cred-section" id="credentials">
        <div class="page-col">
            <h2 class="section-heading">${esc(t.cred_heading)}</h2>
            <div class="cred-grid">
${credentials}
            </div>
        </div>
    </section>`,

        events: `    <section class="cred-section events-section" id="events">
        <div class="page-col">
            <h2 class="section-heading">${esc(t.events_heading)}</h2>
            <div class="cred-grid">
${events}
            </div>
        </div>
    </section>`,

        languages: `    <section class="langs-section" id="languages">
        <div class="page-col">
            <h2 class="section-heading">${esc(t.langs_heading)}</h2>
            <dl class="language-tiles">
${languages}
            </dl>
        </div>
    </section>`,

        skills: `    <section class="stack-section" id="skills">
        <div class="page-col">
            <h2 class="section-heading">${esc(t.stack_heading)}</h2>
${skillGroups}
        </div>
    </section>`,
    };

    const order = [...PRINT_SECTION_ORDER, ...Object.keys(sections).filter((id) => !PRINT_SECTION_ORDER.includes(id))];
    return order.map((id) => sections[id]).join("\n\n");
}

/* The bar: JC, the four links, the reading settings and the language toggle.
   `page` is one of ctx.pages; its own link is marked current. On a phone
   site.css moves the links to a second row, so nothing folds into a menu. */
function siteNav(ctx, page) {
    const { t } = ctx;

    // The catalog labels each locale under `lang_<locale>`; see
    // DYNAMIC_KEY_PATTERNS in strings.test.mjs, which knows these are built.
    // `lang_name_<locale>` follows it for screen readers, each language in its
    // own words; the current one is marked as such, not only drawn bold.
    const langToggle = page.alternates.map((alt) => {
        const label = `${esc(t["lang_" + alt.locale])}<span class="visually-hidden"> ${esc(t["lang_name_" + alt.locale])}</span>`;
        return alt.locale === ctx.locale
            ? `<span class="lang-current" lang="${esc(alt.locale)}" aria-current="true">${label}</span>`
            : `<a class="lang-link" href="${esc(alt.path)}" hreflang="${esc(alt.locale)}" lang="${esc(alt.locale)}">${label}</a>`;
    }).join(`<span class="lang-sep" aria-hidden="true">/</span>`);

    const pageLinks = [
        [ctx.pages.home, t.nav_projects],
        [ctx.pages.experience, t.nav_experience],
    ].map(([target, label]) => target.name === page.name
        ? `<a class="bar-link" href="${esc(target.path)}" aria-current="page">${esc(label)}</a>`
        : `<a class="bar-link" href="${esc(target.path)}">${esc(label)}</a>`).join("\n            ");

    /* Reading settings: font, text size, contrast and spacing, each a native
       radio group, so keyboard and screen reader behaviour come from the
       browser. Labels are `reading_<group>_<value>` in the catalog (see
       DYNAMIC_KEY_PATTERNS in strings.test.mjs); the values are what
       reading.js sets as data-<group> on <html>. The toggle and the panel ship
       hidden and reading.js reveals them: without it they would do nothing. */
    const readingGroups = READING_SETTINGS.map(([group, values]) => {
        const options = values.map((value) => `
                    <label class="reading-option" data-value="${esc(value)}"><input type="radio" name="reading-${esc(group)}" value="${esc(value)}"><span>${esc(t["reading_" + group + "_" + value])}</span></label>`).join("");
        return `            <fieldset class="reading-group">
                <legend class="reading-legend">${esc(t["reading_" + group])}</legend>
                <div class="reading-options">${options}
                </div>
            </fieldset>`;
    }).join("\n");

    return `<nav class="site-nav" aria-label="${esc(t.nav_label)}">
    <div class="wrap nav-bar">
        <a class="nav-brand" href="${esc(ctx.pages.home.path)}">${esc(t.brand_short)}</a>
        <div class="nav-links">
            ${pageLinks}
            <a class="bar-link" href="#contact">${esc(t.nav_contact)}</a>
            <a class="bar-link" href="${esc(ctx.cvHref)}" download="${esc(ctx.cvFilename)}" type="application/pdf">${esc(t.nav_cv)}</a>
        </div>
        <div class="nav-tools">
            <button class="reading-toggle" type="button" aria-expanded="false" aria-controls="reading-panel" hidden>Aa<span class="visually-hidden"> ${esc(t.reading_title)}</span></button>
            <div class="lang-toggle" role="group" aria-label="${esc(t.lang_label)}">
                ${langToggle}
            </div>
        </div>
    </div>
    <div class="reading-panel" id="reading-panel" role="region" aria-labelledby="reading-title" hidden>
        <div class="wrap">
            <p class="reading-title" id="reading-title">${esc(t.reading_title)}</p>
${readingGroups}
            <div class="reading-actions">
                <button class="btn-line" type="button" data-reading="reset">${esc(t.reading_reset)}</button>
                <button class="btn-solid" type="button" data-reading="close">${esc(t.reading_close)}</button>
            </div>
            <p class="reading-note">${esc(t.reading_note)}</p>
            <p class="visually-hidden" role="status" data-reading-done="${esc(t.reading_reset_done)}"></p>
        </div>
    </div>
</nav>`;
}

/* A whole page: the bar, `content` as the main column, then the contact
   section and the footer, which both pages share. */
function sitePage(ctx, page, content) {
    const { t, links } = ctx;
    return base(ctx, page, `<a class="skip-link" href="#main">${esc(t.skip_to_content)}</a>

${siteNav(ctx, page)}

<main id="main" tabindex="-1">
${content}

    <section class="cta" id="contact">
        <div class="wrap cta-row">
            <h2 class="cta-heading">${esc(t.cta_heading)}</h2>
            <div class="cta-links">
                <a class="btn-accent" href="mailto:${esc(EMAIL)}">${esc(EMAIL)}</a>
                <a class="text-link" href="${esc(links.github)}" rel="me noopener">${esc(t.footer_github)}</a>
                <a class="text-link" href="${esc(links.linkedin)}" rel="me noopener">${esc(t.footer_linkedin)}</a>
            </div>
        </div>
    </section>
</main>

<footer class="site-footer">
    <div class="wrap footer-row">
        <p>© ${esc(ctx.year)} ${esc(t.footer_name)}</p>
        <div class="footer-links">
            <a class="text-link" href="${esc(links.appStore)}" rel="me noopener">${esc(t.footer_appstore)}</a>
            <a class="bmc-quiet" href="${esc(COFFEE_URL)}" target="_blank" rel="noopener" aria-label="${esc(t.footer_coffee)}">${COFFEE_SVG}</a>
        </div>
    </div>
</footer>`);
}

/* The home page: the name, the shelf of apps, and the open source list.

   Every icon is a link to its project's panel and all the panels are in the
   markup. app.js swaps them in place; without it, `:target` shows the one in
   the address and the first one otherwise. Only the first picture loads with
   the page: the others are lazy, and app.js fetches them once it has loaded.
   role="list" is not redundant: Safari drops the list role from a list with no
   markers, and VoiceOver with it. */
export function home(ctx) {
    const { t, openSource } = ctx;
    const v = esc(ctx.assetVersion);

    const icons = ctx.shelf.map((app, i) => {
        const current = i === 0 ? ` aria-current="true"` : "";
        const soon = app.links.length ? "" : ` <small class="shelf-tag">${esc(t.soon_short)}</small>`;
        return `                <li><a class="shelf-app" href="#${esc(app.slug)}"${current}><img src="/icons/projects/${esc(app.slug)}-icon.webp?v=${v}" width="512" height="512" alt=""><span>${esc(app.name)}${soon}</span></a></li>`;
    }).join("\n");

    const panels = ctx.shelf.map((app, i) => {
        const lazy = i === 0 ? "" : ` loading="lazy"`;
        /* The accessible name adds the project's, so a screen reader listing
           links knows which is which, and still contains the visible words. */
        const appLinks = app.links.map((link) => `
                            <a class="btn-line" href="${esc(link.url)}" rel="noopener" aria-label="${esc(app.name)}: ${esc(link.label)}">${esc(link.label)}</a>`).join("")
            || `
                            <p class="shelf-soon">${esc(t.soon)}</p>`;
        return `                <article class="shelf-panel" id="${esc(app.slug)}">
                    <img class="shelf-shot" src="/icons/projects/${esc(app.slug)}.webp?v=${v}" width="2400" height="1500" alt="${esc(app.imageAlt)}"${lazy} decoding="async">
                    <div class="shelf-info">
                        <div class="shelf-text">
                            <h2 class="shelf-name">${esc(app.name)}</h2>
                            <p class="shelf-line">${esc(app.line)}</p>
                            <p class="shelf-devices">${esc(app.devices)}</p>
                        </div>
                        <div class="shelf-links">${appLinks}
                        </div>
                    </div>
                </article>`;
    }).join("\n");

    const open = openSource.map((project) => {
        const codeLinks = project.links.map((link) => `
                        <a class="text-link" href="${esc(link.url)}" rel="noopener" aria-label="${esc(project.name)}: ${esc(link.label)}">${esc(link.label)}</a>`).join("");
        return `                <li class="open-item" id="${esc(project.slug)}">
                    <h3 class="open-name">${esc(project.name)}</h3>
                    <div class="open-text">
                        <p>${esc(project.line)}</p>
                        <p class="open-devices">${esc(project.devices)}</p>
                    </div>
                    <div class="open-links">${codeLinks}
                    </div>
                </li>`;
    }).join("\n");

    return sitePage(ctx, ctx.pages.home, `    <div class="wrap home">
        <header class="hero" id="top">
            <h1 class="hero-name">${esc(t.hero_name)}</h1>
            <p class="hero-role">${esc(t.hero_role)}</p>
        </header>

        <section class="shelf" id="projects" aria-label="${esc(t.shelf_label)}">
            <ul class="shelf-icons" role="list">
${icons}
            </ul>
            <div class="shelf-panels" aria-live="polite">
${panels}
            </div>
        </section>

        <section class="open" aria-labelledby="open-source">
            <h2 class="open-heading" id="open-source">${esc(t.open_heading)}</h2>
            <ul class="open-list" role="list">
${open}
            </ul>
        </section>
    </div>`);
}

/* The Experience page: the work history, then everything else about the
   person. Long text waits behind "Show all details", a native <details>, so it
   opens with no JavaScript, stays in the markup for crawlers, and opens itself
   on a find-in-page match. */
export function experience(ctx) {
    const { t } = ctx;

    const bullets = (texts) => {
        const items = texts.map((text) => `\n                            <li>${esc(text)}</li>`).join("");
        return `<ul class="bullets">${items}
                        </ul>`;
    };

    /* `subject` is what the details are about, for a screen reader listing
       buttons that would otherwise all read the same. `content` is markup. */
    const more = (subject, content) => `<details class="more">
                            <summary><span class="more-show">${esc(t.exp_show)}</span><span class="more-hide">${esc(t.exp_hide)}</span><span class="visually-hidden">: ${esc(subject)}</span></summary>
                        ${content}
                        </details>`;

    /* A role opens with its highlights, and its full text replaces them (see
       `.job .bullets` in site.css), so nothing is said twice. A role with no
       highlights shows the full text at once. */
    const jobs = ctx.experience.map((job) => {
        const full = bullets(sentences(job.description));
        const text = job.highlights
            ? bullets(job.highlights) + "\n                        " + more([job.role, job.company].join(", "), full)
            : full;
        return `                <article class="job">
                    <p class="job-dates">${esc(job.meta)}</p>
                    <div>
                        <h3 class="job-role">${esc(job.role)}</h3>
                        <p class="job-company">${esc(job.company)}</p>
                        ${text}
                    </div>
                </article>`;
    }).join("\n");

    /* One ruled row: a title, linked when there is a page to point to, a line
       of facts under it, and what follows. Empty facts are left out. */
    const row = ({ title, url, facts, rest = "" }) => {
        const heading = url ? `<a href="${esc(url)}" rel="noopener">${esc(title)}</a>` : esc(title);
        return `                    <div class="xp-row">
                        <h3 class="xp-row-title">${heading}</h3>
                        <p class="xp-row-sub">${esc(facts.filter(Boolean).join(" · "))}</p>${rest}
                    </div>`;
    };
    const note = (text) => `<p class="xp-row-note">${esc(text)}</p>`;

    const degrees = ctx.degrees.map((degree) => row({
        title: degree.title, url: degree.url,
        facts: [degree.status, degree.school, degree.mode, degree.dates],
        rest: degree.note ? note(degree.note) : "",
    })).join("\n");
    const languages = ctx.languages.map((language) =>
        row({ title: language.name, facts: [language.level] })).join("\n");
    const credentialRows = (entries) => entries.map((entry) => row({
        title: entry.title, url: entry.url,
        facts: [entry.type, entry.issuer, entry.dates],
        rest: entry.note ? more(entry.title, note(entry.note)) : "",
    })).join("\n");
    const credentials = credentialRows(ctx.credentials);
    const events = credentialRows(ctx.events);

    /* A heading over a list, so a screen reader can jump to a group and hear
       how many skills it holds; site.css sets the commas. */
    const skills = ctx.stackGroups.map((group) => {
        const items = group.items.map(({ text, href }) => href
            ? `<li><a href="${esc(href)}" rel="noopener">${esc(text)}</a></li>`
            : `<li>${esc(text)}</li>`).join("");
        return `                <div class="xp-row">
                    <h3 class="xp-row-title">${esc(group.label)}</h3>
                    <ul class="skills" role="list">${items}</ul>
                </div>`;
    }).join("\n");

    const aboutShort = bullets([...sentences(t.about_personal), ...sentences(t.about_weekend)]);
    const aboutFull = more(t.about_heading, bullets(sentences(t.about_body)));

    return sitePage(ctx, ctx.pages.experience, `    <div class="wrap experience">
        <header class="hero xp-head" id="top">
            <div>
                <h1 class="xp-title">${esc(t.exp_heading)}</h1>
                <p class="xp-intro">${esc(t.hero_role)}. ${esc(t.about_availability)} ${esc(t.about_citizenship)}</p>
            </div>
            <a class="btn-solid" href="${esc(ctx.cvHref)}" download="${esc(ctx.cvFilename)}" type="application/pdf">${esc(t.hero_cta_cv)}</a>
        </header>

        <section id="experience">
            <h2 class="visually-hidden">${esc(t.exp_history)}</h2>
${jobs}
        </section>

        <div class="xp-grid">
            <section id="education">
                <h2 class="xp-h2">${esc(t.edu_heading)}</h2>
${degrees}
            </section>
            <section id="languages">
                <h2 class="xp-h2">${esc(t.langs_heading)}</h2>
${languages}
            </section>
            <section id="credentials">
                <h2 class="xp-h2">${esc(t.cred_heading)}</h2>
${credentials}
            </section>
            <section id="events">
                <h2 class="xp-h2">${esc(t.events_heading)}</h2>
${events}
            </section>
        </div>

        <section id="skills">
            <h2 class="xp-h2">${esc(t.stack_heading)}</h2>
${skills}
        </section>

        <section id="about">
            <h2 class="xp-h2">${esc(t.about_heading)}</h2>
            <div class="xp-row">
                ${aboutShort}
                ${aboutFull}
            </div>
        </section>
    </div>`);
}
