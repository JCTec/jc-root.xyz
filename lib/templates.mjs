/* The two Leaf templates, as functions returning strings.

   A port of Resources/Views/base.leaf and home.leaf. `#extend`/`#export`
   becomes `base({ ctx, body })`; `#if` and `#for` become ordinary JavaScript.
   The markup is otherwise unchanged, down to the comments: they record why
   the canvas carries its layout inline and why the JSON-LD is emitted raw.

   Every interpolation of a catalog or config value goes through `esc`. Leaf
   did that automatically; here it is a rule the test suite enforces. */

import { esc } from "./html.mjs";
import { COFFEE_SVG, COFFEE_URL } from "./coffee-button.mjs";
import { CSP_META, REFERRER_POLICY } from "./headers.mjs";
import { EMAIL, sentences, shortDate } from "./cv-content.mjs";
import { projectLinks } from "./projects.mjs";

export function base(ctx, body) {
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
    <title>${esc(ctx.t.meta_title)}</title>
    <meta name="description" content="${esc(ctx.t.meta_description)}">
    <link rel="canonical" href="${esc(ctx.canonicalURL)}">
${alternateLinks(ctx)}
    <meta property="og:title" content="${esc(ctx.t.meta_title)}">
    <meta property="og:description" content="${esc(ctx.t.meta_description)}">
    <meta property="og:type" content="profile">
    <meta property="og:url" content="${esc(ctx.canonicalURL)}">
    <meta property="og:locale" content="${esc(ctx.ogLocale)}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${esc(ctx.t.meta_title)}">
    <meta name="twitter:description" content="${esc(ctx.t.meta_description)}">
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

/** One hreflang link per locale, plus x-default on the default locale. */
function alternateLinks(ctx) {
    const links = ctx.alternates.map((alt) =>
        `    <link rel="alternate" hreflang="${esc(alt.locale)}" href="${esc(alt.url)}">`);
    const fallback = ctx.alternates.find((alt) => alt.locale === ctx.defaultLocale);
    links.push(`    <link rel="alternate" hreflang="x-default" href="${esc(fallback.url)}">`);
    return links.join("\n");
}

/* The facts at the top of the page, without the hero's furniture around them.
   The CV prints this too, with its address added to the citizenship line; the
   page passes none, its address being in the contact section. */
export function heroIdentity(ctx, { email = null } = {}) {
    const { t } = ctx;
    const mailto = email ? ` · <a href="mailto:${esc(email)}">${esc(email)}</a>` : "";
    return `        <h1 class="hero-name">${esc(t.hero_name)}</h1>
        <p class="hero-role">${esc(t.hero_role)}</p>
        <p class="hero-platforms">${esc(t.hero_platforms)}</p>
        <p class="hero-status">${esc(t.hero_status)}${mailto}</p>`;
}

/* A trailing arrow is drawn for the eye: hidden from the accessibility tree,
   or screen readers end the link's name with "right arrow". */
function withArrow(text) {
    const [, words, arrow] = text.match(/^(.*?)\s*(→?)$/s);
    return arrow ? `${esc(words)} <span aria-hidden="true">→</span>` : esc(text);
}

/** A card's link as the page words it: "Visit X →", "X on the App Store →",
    "<repo> on GitHub →". Returns escaped markup. */
function wordedLink(t) {
    return (link, project) => ({
        site: withArrow([t.link_site_prefix, project.name, t.link_site_suffix].join(" ")),
        appStore: withArrow([link.name, t.link_appstore_suffix].join(" ")),
        repo: withArrow([link.name, t.link_github_suffix].join(" ")),
    }[link.kind]);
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
   list still prints, after these: a section added to the page reaches the CV
   without anyone remembering to list it here. */
export const PRINT_SECTION_ORDER = [
    "about", "skills", "experience", "projects", "education", "credentials", "events", "languages",
];

/* Every section of the page that states a fact. This is the one place those
   sections are laid out: the page and the CV both render this function, so a
   section or a field added here is on both with no second step. Only the
   contact section is left to home(); the CV header carries the address.

   `print` is the CV's form of the same sections, and the only place the two
   differ: the CV's section order, availability without the citizenship, a
   role's description as one bullet per sentence, no project screenshot,
   one line per credential
   without its note,  every date in the short form, and each card written in
   the order it reads, which is what a tagged PDF follows. `linkLabel` words a
   card's link: a "Visit X →" button on screen, a bare URL on paper. Both
   return escaped markup. */
export function contentSections(ctx, { linkLabel = wordedLink(ctx.t), print = false } = {}) {
    const { t } = ctx;
    const date = (text) => (print ? shortDate(text, ctx.locale) : text);

    /* One bullet per sentence (or per sentences a no-break space joins; see
       sentences()), the words unchanged. */
    const bullets = (text) => sentences(text)
        .map((sentence) => `\n                        <li>${esc(sentence)}</li>`)
        .join("");

    /* A role's and a selected project's description are bullets on the page
       and the CV alike. On the page, About longer than LONG_TEXT is bullets
       too: a block that size reads easier as its sentences. The CV keeps it a
       paragraph, as it has always printed it. */
    const LONG_TEXT = 400;

    const experience = ctx.experience.map((job) => {
        const description = `<ul class="exp-bullets">${bullets(job.description)}\n                    </ul>`;
        return `                <article class="exp-item">
                    <div class="d-flex justify-content-between align-items-baseline flex-wrap gap-1">
                        <h3 class="exp-role">${esc(job.role)}</h3>
                        <p class="exp-meta">${esc(date(job.meta))}</p>
                    </div>
                    <p class="exp-company">${esc(job.company)}</p>
                    ${description}
                </article>`;
    }).join("\n");

    const cardLink = (link, project) => {
        const label = linkLabel(link, project);
        return `\n                    <a class="card-link" href="${esc(link.url)}" rel="noopener">${label}</a>`;
    };

    /* Laid out like the work history. The lines a degree may not have (a
       school, how it is taken, a note, an in-progress marker, a link to the
       school) are left out when empty; how it is taken follows the school on
       its line, "School · Online · City, Country". The page shows the
       in-progress marker as a badge under the title and the link last, worded
       like a credential's; on paper the school comes first, under the title
       like any other degree's, with the link's address at the end of its
       line, and the marker after it. */
    const degrees = ctx.degrees.map((degree) => {
        const link = degree.url && degree.school
            ? cardLink({ kind: "site", url: degree.url }, { name: degree.school })
            : "";
        const [printedLink, pageLink] = print ? [link, ""] : ["", link];
        const status = degree.status && `<p class="degree-status">${esc(degree.status)}</p>`;
        const schoolLine = [degree.school, degree.mode].filter(Boolean).map(esc).join(" · ");
        const school = degree.school
            && `<p class="exp-company">${schoolLine}${printedLink}</p>`;
        const note = degree.note && `<p class="exp-desc">${esc(degree.note)}</p>`;
        const details = (print ? [school, status, note] : [status, school, note])
            .filter(Boolean).map((line) => "\n                    " + line).join("");
        return `                <article class="exp-item">
                    <div class="d-flex justify-content-between align-items-baseline flex-wrap gap-1">
                        <h3 class="exp-role">${esc(degree.title)}</h3>
                        <p class="exp-meta">${esc(date(degree.dates))}</p>
                    </div>${details}${pageLink}
                </article>`;
    }).join("\n");

    /* A credential's note, what it covered, and its link, where to check it,
       are each left out when it has none. The link is worded like a project's
       site link, "Visit <title> →", and prints as its address on the CV.

       On paper a credential is one line, "Title (Type): Issuer · Date · link",
       written in that order and without its note. Conferences and workshops
       are laid out the same way, in a section of their own. */
    const credentialCards = (rows) => rows.map((credential) => {
        const sourceLink = credential.url
            ? cardLink({ kind: "site", url: credential.url }, { name: credential.title })
            : "";
        if (print) {
            return `                <article class="cred-card">
                    <p class="cred-line"><span class="cred-title">${esc(credential.title)}</span> (${esc(credential.type)}): ${esc(credential.issuer)} · ${esc(date(credential.dates))}${sourceLink}</p>
                </article>`;
        }
        const noteLine = credential.note
            ? `\n                    <p class="cred-note">${esc(credential.note)}</p>`
            : "";
        return `                <article class="cred-card">
                    <p class="cred-type">${esc(credential.type)}</p>
                    <h3 class="cred-title">${esc(credential.title)}</h3>
                    <p class="cred-issuer">${esc(credential.issuer)}</p>
                    <p class="cred-dates">${esc(credential.dates)}</p>${noteLine}${sourceLink}
                </article>`;
    }).join("\n");
    const credentials = credentialCards(ctx.credentials);
    const events = credentialCards(ctx.events);

    /* Name over level, read and shown in that order: "English, C2". */
    const languages = ctx.languages.map((language) => `                <div class="language-tile">
                    <dt class="language-name">${esc(language.name)}</dt>
                    <dd class="language-level">${esc(language.level)}</dd>
                </div>`).join("\n");

    /* Selected projects, the full entries. On paper: the name, then
       "tags · link · link", then the description as bullets, like a role's.
       On the page: tags, name, bullets, the worded links, then the banner. */
    const selectedProjects = ctx.selectedProjects.map((project) => {
        const links = projectLinks(project).map((link) => cardLink(link, project)).join("");
        if (print) {
            return `                <article class="card-project">
                    <h3 class="card-title">${esc(project.name)}</h3>
                    <p class="card-meta"><span class="card-tags">${esc(project.tags)}</span>${links}</p>
                    <ul class="exp-bullets">${bullets(project.description)}
                    </ul>
                </article>`;
        }
        /* The banner closes the card, below the text and the links, at the
           card's full width; sized in the markup so the page does not shift
           while it loads. */
        const image = project.image
            ? `\n                    <img class="card-image" src="${esc(project.image)}?v=${esc(ctx.assetVersion)}" width="1280" height="533" alt="${esc(project.imageAlt)}" loading="lazy" decoding="async">`
            : "";
        return `                <article class="card-project">
                    <p class="card-tags">${esc(project.tags)}</p>
                    <h3 class="card-title">${esc(project.name)}</h3>
                    <ul class="card-bullets">${bullets(project.description)}
                    </ul>${links}${image}
                </article>`;
    }).join("\n");

    /* Other projects, the compact list: one row each, the name, its one-line
       description, then every link. On paper the links are their addresses,
       as everywhere on the CV. On the page they are short ("App Store",
       "GitHub") to keep the row dense; each link's accessible name adds the
       project's, so a screen reader listing links still knows which is which,
       and still contains the visible words. */
    const shortLabel = { site: t.link_short_site, appStore: t.link_short_appstore, repo: t.link_short_github };
    // A card with one repository per platform names the platform, so its
    // links do not all read "GitHub".
    const otherLink = (link, project) => {
        const text = shortLabel[link.kind] + (link.platform ? " (" + link.platform + ")" : "");
        return `\n                    <a class="other-link" href="${esc(link.url)}" rel="noopener" aria-label="${esc(project.name)}: ${esc(text)}">${esc(text)}</a>`;
    };
    const otherProjects = ctx.otherProjects.map((project) => {
        const links = projectLinks(project).map((link) => print
            ? cardLink(link, project)
            : otherLink(link, project)).join("");
        return `                <li class="other-project">
                    <span class="other-name">${esc(project.name)}</span>
                    <span class="other-line">${esc(project.line)}</span>${links}
                </li>`;
    }).join("\n");

    /* On the page a skill group is a heading over a list, so a screen reader
       can jump to it and hear how many skills it holds. role="list" is not
       redundant here or on the other projects: Safari drops the list role
       from a list with no markers, and VoiceOver with it. The CV keeps each
       group a line of text. */
    const listRole = print ? "" : ` role="list"`;
    const chip = ({ text, href }) => href
        ? `<a class="chip" href="${esc(href)}" rel="noopener">${esc(text)}</a>`
        : `<span class="chip">${esc(text)}</span>`;
    const chips = (items) => items
        .map((item) => print
            ? `                ${chip(item)}`
            : `                <li class="d-flex mw-100">${chip(item)}</li>`)
        .join("\n");
    const skillGroups = ctx.stackGroups.map((group) => print
        ? `            <p class="stack-group-label">${esc(group.label)}</p>
            <div class="d-flex flex-wrap gap-2">
${chips(group.items)}
            </div>`
        : `            <h3 class="stack-group-label">${esc(group.label)}</h3>
            <ul class="list-unstyled d-flex flex-wrap gap-2 mb-0" role="list">
${chips(group.items)}
            </ul>`).join("\n");

    /* About closes with the personal sentences, on the page and the CV alike;
       the weekend one follows them on the page only. The availability line
       closes with the citizenship on the page only; the CV leaves it out, the
       citizenship being on its header already. */
    const aboutText = t.about_body + " " + t.about_personal + " " + t.about_weekend;
    const aboutBody = print
        ? `<p class="about-body">${esc(t.about_body)} ${esc(t.about_personal)}</p>`
        : `<ul class="about-bullets">${bullets(aboutText)}\n            </ul>`;
    const availability = print
        ? esc(t.about_availability)
        : `${esc(t.about_availability)} ${esc(t.about_citizenship)}`;

    /* On the page the work history starts folded: a <details>, so it opens
       with no JavaScript, stays in the markup for crawlers, and opens itself
       on a find-in-page match. The summary carries both labels and site.css
       shows the one that fits. The CV prints the list as it is, unfolded. */
    const experienceList = `            <div class="vstack exp-list">
${experience}
            </div>`;
    const experienceBody = print
        ? experienceList
        : `            <details class="exp-fold">
                <summary class="btn-jc btn-jc-outline exp-toggle"><span class="exp-toggle-show">${esc(t.exp_show)}</span><span class="exp-toggle-hide">${esc(t.exp_hide)}</span></summary>
${experienceList}
            </details>`;

    const sections = {
        about: `    <section class="about" id="about">
        <div class="page-col">
            <h2 class="section-heading">${esc(t.about_heading)}</h2>
            ${aboutBody}
            <p class="about-availability">${availability}</p>
        </div>
    </section>`,

        experience: `    <section class="experience" id="experience">
        <div class="page-col">
            <h2 class="section-heading">${esc(t.exp_heading)}</h2>
${experienceBody}
        </div>
    </section>`,

        projects: `    <section class="work" id="projects">
        <div class="page-col">
            <h2 class="ghost-heading">${esc(t.work_heading)}</h2>
            <div class="vstack gap-3 work-list">
${selectedProjects}
            </div>
            <h2 class="other-heading">${esc(t.other_heading)}</h2>
            <ul class="other-projects"${listRole}>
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

    const order = print
        ? [...PRINT_SECTION_ORDER, ...Object.keys(sections).filter((id) => !PRINT_SECTION_ORDER.includes(id))]
        : Object.keys(sections);
    return order.map((id) => sections[id]).join("\n\n");
}

export function home(ctx) {
    const { t, links } = ctx;

    // The catalog labels each locale under `lang_<locale>`; see
    // DYNAMIC_KEY_PATTERNS in strings.test.mjs, which knows these are built.
    // `lang_name_<locale>` follows it for screen readers, each language in its
    // own words; the current one is marked as such, not only drawn bold.
    const langToggle = ctx.alternates.map((alt) => {
        const label = `${esc(t["lang_" + alt.locale])}<span class="visually-hidden"> ${esc(t["lang_name_" + alt.locale])}</span>`;
        return alt.locale === ctx.locale
            ? `<span class="lang-current" lang="${esc(alt.locale)}" aria-current="true">${label}</span>`
            : `<a class="lang-link" href="${esc(alt.path)}" hreflang="${esc(alt.locale)}" lang="${esc(alt.locale)}">${label}</a>`;
    }).join(`<span class="lang-sep" aria-hidden="true">/</span>`);

    /* The section links, rendered twice: inline from the md breakpoint up, and
       inside the phone menu below it. Each copy is display:none at the other
       width, which also takes it out of the accessibility tree, so a screen
       reader only ever meets one. */
    const navLinks = [
        ["#about", t.nav_about],
        ["#experience", t.nav_experience],
        ["#projects", t.nav_projects],
        ["#contact", t.nav_contact],
    ].map(([href, label]) => `<a class="nav-link-mono" href="${esc(href)}">${esc(label)}</a>`);
    const navInline = navLinks.join("\n            ");
    const navMenu = navLinks.join("\n                    ");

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

    const body = `<a class="skip-link" href="#main">${esc(t.skip_to_content)}</a>

<!-- Below the md breakpoint the four section links fold into a <details>
     menu: it opens and closes with no JavaScript, and the bar keeps to the
     width of a phone. app.js only closes it after a link is followed. -->
<nav class="site-nav sticky-top" aria-label="${esc(t.nav_label)}">
    <div class="page-col nav-bar">
        <a class="nav-brand" href="#top">${esc(t.brand_short)}</a>
        <div class="nav-links d-none d-md-flex">
            ${navInline}
        </div>
        <div class="nav-tools">
            <button class="reading-toggle" type="button" aria-expanded="false" aria-controls="reading-panel" hidden>Aa<span class="visually-hidden"> ${esc(t.reading_title)}</span></button>
            <details class="nav-menu d-md-none">
                <summary class="nav-menu-toggle">${esc(t.nav_menu)}</summary>
                <div class="nav-menu-panel">
                    ${navMenu}
                </div>
            </details>
            <div class="lang-toggle" role="group" aria-label="${esc(t.lang_label)}">
                ${langToggle}
            </div>
        </div>
    </div>
    <div class="reading-panel" id="reading-panel" role="region" aria-labelledby="reading-title" hidden>
        <div class="page-col">
            <p class="reading-title" id="reading-title">${esc(t.reading_title)}</p>
${readingGroups}
            <div class="reading-actions">
                <button class="btn-jc btn-jc-outline" type="button" data-reading="reset">${esc(t.reading_reset)}</button>
                <button class="btn-jc btn-jc-light" type="button" data-reading="close">${esc(t.reading_close)}</button>
            </div>
            <p class="reading-note">${esc(t.reading_note)}</p>
            <p class="visually-hidden" role="status" data-reading-done="${esc(t.reading_reset_done)}"></p>
        </div>
    </div>
</nav>

<header class="hero" id="top">
    <div class="page-col position-relative">
        <div class="hero-ghost" aria-hidden="true">${esc(t.brand_short)}</div>
        <p class="site-label">${esc(t.site_label)}</p>
        <p class="hero-logo" aria-hidden="true">${esc(t.brand_short)}</p>
${heroIdentity(ctx)}
        <div class="d-flex flex-wrap gap-2 hero-actions">
            <a class="btn-jc btn-jc-light" href="#projects">${withArrow(t.hero_cta_projects)}</a>
            <a class="btn-jc btn-jc-outline" href="${esc(links.github)}" rel="me noopener">${esc(t.hero_cta_github)}</a>
            <a class="btn-jc btn-jc-outline" href="${esc(ctx.cvHref)}" download="${esc(ctx.cvFilename)}" type="application/pdf">${esc(t.hero_cta_cv)}</a>
        </div>
    </div>
</header>

<main id="main" tabindex="-1">
${contentSections(ctx)}

    <section class="cta" id="contact">
        <div class="page-col">
            <h2 class="cta-heading">${esc(t.cta_heading)}</h2>
            <div class="d-flex flex-wrap gap-2 align-items-center">
                <a class="btn-jc btn-jc-accent cta-email" href="mailto:${esc(EMAIL)}">${esc(EMAIL)}</a>
                <button class="btn-jc btn-jc-outline" type="button" data-bs-toggle="collapse" data-bs-target="#contact-links" aria-expanded="false" aria-controls="contact-links">${esc(t.cta_all_links)}</button>
            </div>
            <div class="collapse" id="contact-links">
                <div class="d-flex flex-wrap gap-3 contact-links">
                    <a class="nav-link-mono" href="${esc(links.github)}" rel="me noopener">${esc(t.footer_github)}</a>
                    <a class="nav-link-mono" href="${esc(links.linkedin)}" rel="me noopener">${esc(t.footer_linkedin)}</a>
                    <a class="nav-link-mono" href="${esc(links.appStore)}" rel="me noopener">${esc(t.footer_appstore)}</a>
                </div>
            </div>
        </div>
    </section>
</main>

<footer class="site-footer">
    <div class="page-col d-flex align-items-center justify-content-between flex-wrap gap-2">
        <p class="footer-text">© ${esc(ctx.year)} ${esc(t.footer_name)}</p>
        <div class="d-flex flex-wrap align-items-center gap-3">
            <a class="nav-link-mono" href="${esc(links.github)}" rel="me noopener">${esc(t.footer_github)}</a>
            <a class="nav-link-mono" href="${esc(links.linkedin)}" rel="me noopener">${esc(t.footer_linkedin)}</a>
            <a class="nav-link-mono" href="${esc(links.appStore)}" rel="me noopener">${esc(t.footer_appstore)}</a>
            <a class="bmc-quiet" href="${esc(COFFEE_URL)}" target="_blank" rel="noopener" aria-label="${esc(t.footer_coffee)}">${COFFEE_SVG}</a>
        </div>
    </div>
</footer>`;

    return base(ctx, body);
}
