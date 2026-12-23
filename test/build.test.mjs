/* Invariants about the markup the build actually emits, and about the
   directory it hands to the server.
 *
 * A port of Tests/AppTests/RenderedPageTests.swift plus the page-level
 * assertions from AppTests.swift. Every failure these describe has already
 * happened once: an asset that is referenced but not deployed, an inline
 * script the CSP forbids, and an element whose layout lived only in a
 * stylesheet cached separately from the markup that needs it.
 *
 * The header and redirect suites have no counterpart here: there is no
 * server left to assert them against. What replaced them is the CSP meta tag
 * test below, and the Cloudflare rules recorded in README.md.
 */

import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";

import { build } from "../build.mjs";
import { cachePolicyForPath } from "../lib/cache-policy.mjs";
import { loadConfig } from "../lib/content.mjs";
import { cvPathFor, EMAIL, sentences } from "../lib/cv-content.mjs";
import { CREDENTIAL_URLS, credentials, DEGREE_URLS, degrees, EVENT_URLS, events, languages } from "../lib/education.mjs";
import { esc } from "../lib/html.mjs";
import { CSP_META, REFERRER_POLICY } from "../lib/headers.mjs";
import { projectCards } from "../lib/projects.mjs";
import { homePath, loadCatalog, LOCALES } from "../lib/strings.mjs";
import { READING_SETTINGS } from "../lib/templates.mjs";
import { STRINGS_DIR } from "../build.mjs";

let outDir;
/** Rendered markup by locale, in LOCALES order. */
let pages;
/** The default locale's page: the one the locale-agnostic checks read. */
let en;

before(() => {
    outDir = mkdtempSync(join(tmpdir(), "jc-root-build-"));
    // An explicit environment, so the suite asserts the defaults rather than
    // whatever the shell that ran it happened to export.
    build(outDir, { env: {} });
    pages = Object.fromEntries(LOCALES.map((locale) => [
        locale,
        readFileSync(join(outDir, homePath(locale), "index.html"), "utf8"),
    ]));
    en = pages.en;
});

after(() => rmSync(outDir, { recursive: true, force: true }));

/** Markup with HTML comments removed.

    Tests that scan for tags must not read commented-out markup: a comment is a
    legitimate place to *mention* a tag (a note explaining that inline
    <script> is forbidden, say) without the page containing one. */
function strippingComments(html) {
    return html.replace(/<!--[\s\S]*?-->/g, "");
}

/** Same-origin asset URLs the page tells the browser to fetch. Routes and
    in-page anchors are excluded: only paths with a file extension are assets. */
function assetReferences(rawHTML) {
    const html = strippingComments(rawHTML);
    return [...html.matchAll(/(?:href|src)="(\/[^"]+)"/g)]
        .map((m) => m[1])
        .filter((ref) => /\.[a-z0-9]+$/i.test(ref.split("?")[0]));
}

test("Every locale is published, each with its own lang and copy", () => {
    assert.ok(LOCALES.length > 2, "expected at least three locales");
    const catalog = loadCatalog(STRINGS_DIR);
    for (const [locale, html] of Object.entries(pages)) {
        assert.ok(html.includes(`<html lang="${locale}">`), `${locale} page lang`);
        // Every page points at every locale, itself included, plus x-default.
        for (const other of LOCALES) {
            assert.ok(html.includes(`hreflang="${other}"`), `${locale} page lacks hreflang=${other}`);
        }
        assert.ok(html.includes('hreflang="x-default" href="https://jc-root.xyz/"'));
        // The toggle names the current locale as text and the others as links.
        assert.ok(html.includes(`<span class="lang-current" lang="${locale}" aria-current="true">${catalog[locale][`lang_${locale}`]}<span class="visually-hidden">`));
        for (const other of LOCALES.filter((code) => code !== locale)) {
            assert.ok(
                html.includes(`href="${homePath(other)}" hreflang="${other}" lang="${other}"`),
                `${locale} page has no toggle link to ${other}`,
            );
        }
        // No other locale's copy leaking into this page.
        assert.ok(html.includes(catalog[locale].work_heading));
        for (const other of LOCALES.filter((code) => code !== locale)) {
            assert.ok(!html.includes(catalog[other].work_heading), `${other} copy on the ${locale} page`);
        }
    }
});

/* The CV PDFs ship from site/cv/ like any other file, so every asset a page
   references, its Download CV link included, must be in the output. */
const { cvPath } = loadConfig({ publicDirectory: null, env: {} });

test("A skill that links out does so in every locale, as a chip", () => {
    for (const [locale, html] of Object.entries(pages)) {
        const chips = [...html.matchAll(/<a class="chip" href="([^"]+)" rel="noopener">([^<]*)<\/a>/g)];
        assert.deepEqual(chips.map((m) => m[1]), ["https://vapor.codes"], `${locale}: linked chips`);
        assert.match(chips[0][2], /^Vapor\b/, `${locale}: the linked chip is the Vapor one`);
    }
});

/* The page folds the work history behind a closed <details>; every role is
   still in the markup, so crawlers read it all. The CV prints it unfolded. */
test("The work history starts folded on the page, with every role inside the fold", () => {
    for (const [locale, html] of Object.entries(pages)) {
        const section = html.match(/<section[^>]* id="experience">([\s\S]*?)<\/section>/)?.[1] ?? "";
        const fold = section.match(/<details class="exp-fold">([\s\S]*?)<\/details>/)?.[1];
        assert.ok(fold, `${locale}: no closed .exp-fold`);
        const roles = (section.match(/<article class="exp-item">/g) ?? []).length;
        assert.ok(roles > 0, `${locale}: no roles`);
        assert.equal((fold.match(/<article class="exp-item">/g) ?? []).length, roles, `${locale}: a role outside the fold`);
    }
});

/* Education, diplomas and languages were one block of sentences. Each is its
   own section now, its rows counted from the catalog, so a fourth language
   is a strings edit and nothing else. Conferences and workshops have their
   own section too, apart from the diplomas, laid out like them. */
test("Education, credentials, events and languages are four sections in every locale", () => {
    const catalog = loadCatalog(STRINGS_DIR);
    for (const [locale, html] of Object.entries(pages)) {
        const t = catalog[locale];
        const section = (id) => html.match(new RegExp(`<section[^>]* id="${id}">([\\s\\S]*?)</section>`))?.[1] ?? "";

        const education = section("education");
        const rows = degrees(t);
        assert.ok(rows.length >= 1, `${locale}: expected a degree`);
        assert.equal((education.match(/<article class="exp-item">/g) ?? []).length, rows.length);
        for (const degree of rows) {
            assert.ok(education.includes(`<h3 class="exp-role">${esc(degree.title)}</h3>`), `${locale}: ${degree.title}`);
        }
        // A degree under way says so; the finished ones do not.
        const underway = rows.filter((degree) => degree.status);
        assert.equal((education.match(/class="degree-status"/g) ?? []).length, underway.length);

        for (const [id, entries] of [["credentials", credentials(t)], ["events", events(t)]]) {
            const cards = section(id);
            assert.ok(entries.length > 0, `${locale}: no ${id}`);
            for (const credential of entries) {
                assert.ok(cards.includes(`<h3 class="cred-title">${esc(credential.title)}</h3>`), `${locale}: ${credential.title}`);
            }
            assert.equal((cards.match(/<article class="cred-card">/g) ?? []).length, entries.length);
            // A card's note prints when it has one, and only then.
            const noted = entries.filter((credential) => credential.note);
            for (const credential of noted) {
                assert.ok(cards.includes(`<p class="cred-note">${esc(credential.note)}</p>`), `${locale}: ${credential.title} note`);
            }
            assert.equal((cards.match(/class="cred-note"/g) ?? []).length, noted.length);
            // Likewise its link: the card points where the entry can be checked.
            const linked = entries.filter((credential) => credential.url);
            for (const credential of linked) {
                assert.ok(cards.includes(`<a class="card-link" href="${esc(credential.url)}" rel="noopener">`), `${locale}: ${credential.title} link`);
            }
            assert.equal((cards.match(/class="card-link"/g) ?? []).length, linked.length);
        }

        const tiles = section("languages");
        for (const language of languages(t)) {
            assert.ok(tiles.includes(`<dt class="language-name">${esc(language.name)}</dt>
                    <dd class="language-level">${esc(language.level)}</dd>`), `${locale}: ${language.name} tile`);
        }

        // Nothing left over from the single block, and the order is the CV's.
        assert.ok(!html.includes("edu-line") && !html.includes("langs-line"), `${locale}: old markup`);
        const order = ["education", "credentials", "events", "languages", "skills"].map((id) => html.indexOf(`id="${id}"`));
        assert.deepEqual(order, [...order].sort((a, b) => a - b), `${locale}: sections out of order`);
    }
});

/* Credential links are keyed by row number in education.mjs, the catalogs by
   the same number. A row renumbered in the catalogs and not there would link
   the wrong entry and still pass the test above; this pins each link to the
   entry it was written for. */
test("Each credential and event link points at the entry it was written for", () => {
    const en = loadCatalog(STRINGS_DIR).en;
    const pinned = [
        ["cred", CREDENTIAL_URLS, credentials(en), {}],
        ["event", EVENT_URLS, events(en), { 1: "Do iOS 2026", 2: "Intro to Foundation Models" }],
    ];
    for (const [prefix, urls, entries, expected] of pinned) {
        const titles = Object.fromEntries(entries.map((c, i) => [i + 1, c.title]));
        assert.deepEqual(Object.keys(urls).map(Number), Object.keys(expected).map(Number),
            `a ${prefix} link was added or removed: list its row and title here`);
        for (const [row, title] of Object.entries(expected)) {
            assert.equal(titles[row], title, `${prefix}${row} is linked to ${urls[row]}`);
        }
        for (const url of Object.values(urls)) {
            assert.match(url, /^https:\/\//, `${url}: not an https address`);
        }
    }
});

/* The same pin for degrees, whose links go to the school's own site. */
test("Each degree link points at the entry it was written for", () => {
    const titles = Object.fromEntries(degrees(loadCatalog(STRINGS_DIR).en).map((d, i) => [i + 1, d.title]));
    const expected = {};
    assert.deepEqual(Object.keys(DEGREE_URLS).map(Number), Object.keys(expected).map(Number),
        "a degree link was added or removed: list its row and title here");
    for (const [row, title] of Object.entries(expected)) {
        assert.equal(titles[row], title, `deg${row} is linked to ${DEGREE_URLS[row]}`);
    }
    for (const url of Object.values(DEGREE_URLS)) {
        assert.match(url, /^https:\/\//, `${url}: not an https address`);
    }
});

/* Long text reads as its sentences, one bullet each (or a few a no-break
   space joins), the words unchanged: every role and every selected project. The other projects are one line
   each, never a description. (About is held to the same in cv.test.mjs.) */
test("Roles and selected projects are bullets on the page, one per sentence", () => {
    const list = (cls, text) => `<ul class="${cls}">`
        + sentences(text).map((b) => `\n                        <li>${esc(b)}</li>`).join("");
    const catalog = loadCatalog(STRINGS_DIR);
    for (const [locale, html] of Object.entries(pages)) {
        const t = catalog[locale];
        for (let n = 1; t[`exp${n}_desc`]; n++) {
            assert.ok(html.includes(list("exp-bullets", t[`exp${n}_desc`])), `${locale}: role ${n} is not bullets`);
        }
        const { selected, other } = projectCards((code) => t[code]);
        for (const card of selected) {
            assert.ok(html.includes(list("card-bullets", card.description)), `${locale}: ${card.name} is not bullets`);
            const count = sentences(card.description).length;
            assert.ok(count >= 3 && count <= 5, `${locale}: ${card.name} has ${count} bullets, not 3 to 5`);
        }
        const rows = html.split('<ul class="other-projects" role="list">')[1]?.split("</ul>")[0] ?? "";
        assert.equal((rows.match(/<li class="other-project">/g) ?? []).length, other.length, `${locale}: other projects`);
        assert.ok(!/card-bullets|card-desc|card-image/.test(rows), `${locale}: an other project shows a full entry`);
        for (const card of other) {
            assert.ok(rows.includes(`<span class="other-line">${esc(card.line)}</span>`), `${locale}: ${card.name}'s line`);
        }
    }
});

test("Every asset each page references is actually in the output", () => {
    for (const [locale, html] of Object.entries(pages)) {
        const refs = assetReferences(html);
        // Guard the regex itself: a page that suddenly references nothing would
        // make every assertion below vacuous.
        assert.ok(refs.length >= 5, `expected several asset references, found ${refs.length}`);

        for (const ref of refs) {
            const path = ref.split("?")[0];
            assert.ok(
                existsSync(join(outDir, path)),
                `${locale} page references ${ref} but ${path} is not in the output`,
            );
        }
    }
});

/* Google shows about 60 characters of a title and 155 of a description and
   cuts the rest; the titles were once over 110. Keyword first, and short
   enough to be read whole. Descriptions may run to 200 by choice: the
   wording is worth more than the tail a search result cuts. The JSON-LD
   names the role both ways. */
test("Titles and descriptions fit a search result, and the JSON-LD carries both role wordings", () => {
    const catalog = loadCatalog(STRINGS_DIR);
    for (const [locale, html] of Object.entries(pages)) {
        const t = catalog[locale];
        assert.ok([...t.meta_title].length <= 70, `${locale}: meta_title is ${[...t.meta_title].length} characters`);
        assert.ok([...t.meta_description].length <= 200, `${locale}: meta_description is ${[...t.meta_description].length} characters`);
        const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
        assert.deepEqual(ld.jobTitle, [t.hero_role, t.job_title_alt], `${locale}: jobTitle`);
        assert.equal(ld.description, t.meta_description, `${locale}: description`);
    }
});

/* A tap on a phone should save the PDF, not open a viewer: the button carries
   `download`, named after the file itself, without the ?v= stamp. */
test("The download button saves the CV under its own filename", () => {
    for (const [locale, html] of Object.entries(pages)) {
        const file = cvPathFor(locale, cvPath).split("/").pop();
        assert.match(html, new RegExp(`\\?v=[0-9a-f]{12}" download="${file.replace(/\./g, "\\.")}" type="application/pdf">`),
            `${locale}: the CV link does not download ${file}`);
    }
});

/* The bar keeps to a phone's width by folding the section links into a
   <details> menu below the md breakpoint. Both copies must stay in step: the
   same targets, the same words, in the same order. */
test("The phone menu and the inline nav link the same sections", () => {
    for (const [locale, html] of Object.entries(pages)) {
        const block = (cls) => html.match(new RegExp(`<div class="${cls}[^"]*">([\\s\\S]*?)</div>`))?.[1] ?? "";
        const links = (markup) => [...markup.matchAll(/<a class="nav-link-mono" href="([^"]+)">([^<]+)<\/a>/g)]
            .map((m) => `${m[1]} ${m[2]}`);
        const inline = links(block("nav-links"));
        assert.deepEqual(inline.map((l) => l.split(" ")[0]), ["#about", "#experience", "#projects", "#contact"],
            `${locale}: inline nav`);
        assert.deepEqual(links(block("nav-menu-panel")), inline, `${locale}: the phone menu differs from the inline nav`);
        assert.match(html, /<details class="nav-menu d-md-none">\s*<summary class="nav-menu-toggle">[^<]+<\/summary>/,
            `${locale}: no phone menu`);
        assert.match(html, /<div class="nav-links d-none d-md-flex">/, `${locale}: inline nav not hidden on phones`);
    }
});

/* The reading settings ship hidden and reading.js reveals them, so a page
   without JavaScript never shows controls that do nothing. Every option is a
   radio labelled from the catalog, in READING_SETTINGS order. */
test("Each page offers the reading settings, hidden until reading.js runs", () => {
    const catalog = loadCatalog(STRINGS_DIR);
    for (const [locale, html] of Object.entries(pages)) {
        const t = catalog[locale];
        assert.match(html, new RegExp(`<button class="reading-toggle" type="button" aria-expanded="false" aria-controls="reading-panel" hidden>Aa<span class="visually-hidden"> ${esc(t.reading_title)}</span></button>`),
            `${locale}: reading toggle`);
        const panel = html.match(/<div class="reading-panel" id="reading-panel" role="region" aria-labelledby="reading-title" hidden>([\s\S]*?)\n    <\/div>\n<\/nav>/)?.[1];
        assert.ok(panel, `${locale}: no hidden reading panel inside the nav`);
        for (const [group, values] of READING_SETTINGS) {
            assert.ok(panel.includes(`<legend class="reading-legend">${esc(t["reading_" + group])}</legend>`), `${locale}: ${group} legend`);
            const radios = [...panel.matchAll(new RegExp(`<input type="radio" name="reading-${group}" value="([^"]+)"><span>([^<]+)</span>`, "g"))];
            assert.deepEqual(radios.map((m) => m[1]), values, `${locale}: ${group} options`);
            assert.deepEqual(radios.map((m) => m[2]), values.map((value) => esc(t["reading_" + group + "_" + value])),
                `${locale}: ${group} labels`);
        }
        // Applied before the first paint: in <head>, and neither deferred nor async.
        const head = html.split("</head>")[0];
        assert.match(head, /<script src="\/js\/reading\.js\?v=[^"]+"><\/script>/, `${locale}: reading.js is not a blocking <head> script`);
    }
});

/* What VoiceOver, NVDA and JAWS are given beyond the visible page. None of it
   shows on screen, so nothing else would notice it going missing. */
test("Each page keeps its screen reader semantics", () => {
    const catalog = loadCatalog(STRINGS_DIR);
    for (const [locale, html] of Object.entries(pages)) {
        const t = catalog[locale];
        const main = html.match(/<main id="main" tabindex="-1">([\s\S]*)<\/main>/)?.[1];
        assert.ok(main, `${locale}: the skip link's target cannot take focus`);
        assert.ok(html.includes('<a class="skip-link" href="#main">'), `${locale}: no skip link`);

        // Heading levels never skip one.
        const levels = [...html.matchAll(/<h([1-6])\b/g)].map((m) => Number(m[1]));
        assert.equal(levels.filter((level) => level === 1).length, 1, `${locale}: one h1`);
        levels.forEach((level, i) => assert.ok(i === 0 || level <= levels[i - 1] + 1, `${locale}: h${levels[i - 1]} then h${level}`));

        // Lists drawn without markers name their role, for Safari and VoiceOver.
        const skills = html.split('id="skills"')[1].split("</section>")[0];
        const groups = [...skills.matchAll(/<h3 class="stack-group-label">[^<]+<\/h3>\s*<ul class="list-unstyled[^"]*" role="list">/g)];
        assert.equal(groups.length, (skills.match(/<h3/g) ?? []).length, `${locale}: a skill group is not a list`);
        assert.ok(groups.length > 0, `${locale}: no skill groups`);
        assert.ok(html.includes('<ul class="other-projects" role="list">'), `${locale}: other projects list role`);

        // No link is read out as "right arrow".
        const spoken = html.replace(/<span aria-hidden="true">→<\/span>/g, "");
        assert.doesNotMatch(spoken.split("<body>")[1], /→/, `${locale}: an arrow is read aloud`);

        assert.ok(html.includes(`role="group" aria-label="${esc(t.lang_label)}"`), `${locale}: language group`);
        assert.ok(html.includes(`role="status" data-reading-done="${esc(t.reading_reset_done)}"`), `${locale}: reset is silent`);
    }
});

/* Each setting is a data-<group> attribute that site.css must style: a value
   offered in the panel with no rule behind it would do nothing. */
test("site.css styles every non-default reading setting", () => {
    const css = readFileSync(join(outDir, "css/site.css"), "utf8");
    for (const [group, values] of READING_SETTINGS) {
        for (const value of values.slice(1)) {
            assert.ok(css.includes(`[data-${group}="${value}"]`), `no rule for data-${group}="${value}"`);
        }
    }
});

/* Fonts are referenced from the stylesheet, not the page, so the page-asset
   test above cannot see them. Each url() resolves against /css/ and must be
   in the output, under /vendor/ (immutable, so the filename carries the
   version), beside its licence. */
test("Every url() in site.css is in the output", () => {
    const css = readFileSync(join(outDir, "css/site.css"), "utf8");
    const urls = [...css.matchAll(/url\("([^"]+)"\)/g)].map((m) => m[1]);
    assert.ok(urls.length >= 4, `expected the reading fonts, found ${urls.length} url()s`);
    for (const url of urls) {
        const path = join(outDir, "css", url);
        assert.ok(existsSync(path), `site.css references ${url}, which is not in the output`);
        assert.match(url, /^\.\.\/vendor\/fonts\/[a-z0-9-]+\.[0-9a-f.]+\.woff2$/, `${url}: not a versioned vendored font`);
    }
    for (const licence of ["OpenDyslexic-OFL.txt", "AtkinsonHyperlegible-OFL.txt"]) {
        assert.ok(existsSync(join(outDir, "vendor/fonts", licence)), `vendor/fonts/${licence} missing`);
    }
});

test("Each page's download button points at its own locale's CV", () => {
    for (const [locale, html] of Object.entries(pages)) {
        const own = cvPathFor(locale, cvPath);
        // Stamped with ?v=; cv.test.mjs checks the stamp is the CV's own.
        assert.match(html, new RegExp(`href="${own.replace(/\./g, "\\.")}\\?v=[0-9a-f]{12}"`),
            `${locale} page does not link ${own}?v=…`);
        for (const other of LOCALES.filter((code) => code !== locale)) {
            const theirs = cvPathFor(other, cvPath);
            assert.ok(!html.includes(`href="${theirs}`), `${locale} page links the ${other} CV`);
        }
    }
});

test("Long-cached assets are always referenced with a ?v= buster", () => {
    for (const ref of assetReferences(en)) {
        const path = ref.split("?")[0];
        const policy = cachePolicyForPath(path);
        if (!policy.includes("max-age=86400") && !policy.includes("immutable")) continue;
        assert.ok(
            ref.includes("?v="),
            `${path} is served ${policy} but referenced without a cache buster`,
        );
    }
});

test("No inline executable <script>: the CSP is script-src 'self'", () => {
    const html = strippingComments(en);
    const matches = [...html.matchAll(/<script([^>]*)>/g)];
    assert.ok(matches.length > 0, "expected the page to carry <script> tags");

    for (const [, attributes] of matches) {
        // A src'd script is fetched from 'self'. A ld+json block is a data
        // block, never executed. Anything else is inline JS and the browser
        // will refuse to run it.
        const allowed = attributes.includes("src=") || attributes.includes("application/ld+json");
        assert.ok(allowed, `inline <script${attributes}> would be blocked by the CSP`);
    }
});

test("Decorative canvases carry their layout inline, not in a cached stylesheet", () => {
    const html = strippingComments(en);
    const matches = [...html.matchAll(/<canvas([^>]*)>/g)];
    assert.ok(matches.length > 0, "expected the background canvas in the markup");

    for (const [, attributes] of matches) {
        const style = attributes.replace(/\s/g, "");
        assert.ok(
            style.includes("position:fixed") || style.includes("position:absolute"),
            "the canvas must declare position inline; a stale stylesheet would leave it in flow",
        );
        assert.ok(
            style.includes("pointer-events:none"),
            "the canvas must be inert inline; a stale stylesheet would let it swallow clicks",
        );
        assert.ok(
            attributes.includes('aria-hidden="true"'),
            "the canvas is decoration and must be hidden from assistive tech",
        );
    }
});

test("The policy the origin cannot send travels in the markup instead", () => {
    for (const html of Object.values(pages)) {
        const csp = html.match(
            /<meta http-equiv="Content-Security-Policy" content="([^"]*)">/,
        );
        assert.ok(csp, "no CSP meta tag");
        // Entity-decoded, it is exactly the policy lib/headers.mjs defines.
        assert.equal(csp[1].replaceAll("&#39;", "'"), CSP_META);
        assert.ok(html.includes(`<meta name="referrer" content="${REFERRER_POLICY}">`));
    }
});

test("Contact is the address, linked, and nothing on the page posts anywhere", () => {
    for (const [locale, html] of Object.entries(pages)) {
        const contact = html.split('id="contact"')[1]?.split("</section>")[0];
        assert.ok(contact, `${locale}: no contact section`);
        assert.ok(contact.includes(`<a class="btn-jc btn-jc-accent cta-email" href="mailto:${EMAIL}">${EMAIL}</a>`),
            `${locale}: the contact section does not link the address`);
        assert.ok(!/<form\b/.test(html), `${locale}: the page still has a form`);
        assert.ok(!/formsubmit/i.test(html), `${locale}: FormSubmit is still referenced`);
    }
});

test("JSON-LD parses, in every locale, with nothing HTML-escaped into it", () => {
    for (const [locale, html] of Object.entries(pages)) {
        const block = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s);
        assert.ok(block, `no JSON-LD block on ${locale}`);
        const body = block[1];
        assert.ok(!body.includes("&amp;"));
        assert.ok(!body.includes("&#39;"));
        assert.ok(!body.includes("&quot;"));

        const json = JSON.parse(body);
        assert.equal(json["@type"], "Person");
        assert.ok(json.name.length > 0);
        assert.equal(json.sameAs.length, 3);
        // The site names no location for the person, the JSON-LD included.
        assert.equal(json.homeLocation, undefined);
    }
});

test("Discovery surfaces agree with the pages that were emitted", () => {
    const robots = readFileSync(join(outDir, "robots.txt"), "utf8");
    assert.ok(robots.includes("Sitemap: https://jc-root.xyz/sitemap.xml"));

    const sitemap = readFileSync(join(outDir, "sitemap.xml"), "utf8");
    for (const locale of LOCALES) {
        assert.ok(sitemap.includes(`<loc>https://jc-root.xyz${homePath(locale)}</loc>`));
        // Each <url> lists every locale as an alternate, so N urls × N links.
        assert.equal(sitemap.split(`hreflang="${locale}"`).length - 1, LOCALES.length);
    }
    assert.equal(sitemap.split('hreflang="x-default"').length - 1, LOCALES.length);
    // Every URL the sitemap lists is a page the build actually wrote.
    for (const [, loc] of sitemap.matchAll(/<loc>https:\/\/jc-root\.xyz(\/[^<]*)<\/loc>/g)) {
        assert.ok(existsSync(join(outDir, loc, "index.html")), `sitemap lists ${loc}, not built`);
    }

    assert.ok(existsSync(join(outDir, "llms.txt")));
});

