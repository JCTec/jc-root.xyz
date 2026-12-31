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
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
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
import { openSource, shelfApps } from "../lib/projects.mjs";
import { experiencePath, homePath, loadCatalog, LOCALES, PAGE_PATHS } from "../lib/strings.mjs";
import { READING_SETTINGS } from "../lib/templates.mjs";
import { STRINGS_DIR } from "../build.mjs";

let outDir;
/** The home page's markup by locale, in LOCALES order, and Experience's. */
let homes;
let experiences;
/** All six, for what must hold on every page: { "en home": html, … }. */
let pages;

before(() => {
    outDir = mkdtempSync(join(tmpdir(), "jc-root-build-"));
    // An explicit environment, so the suite asserts the defaults rather than
    // whatever the shell that ran it happened to export.
    build(outDir, { env: {} });
    const read = (pathFor) => Object.fromEntries(LOCALES.map((locale) => [
        locale,
        readFileSync(join(outDir, pathFor(locale), "index.html"), "utf8"),
    ]));
    homes = read(homePath);
    experiences = read(experiencePath);
    pages = Object.fromEntries(LOCALES.flatMap((locale) => [
        [`${locale} home`, homes[locale]],
        [`${locale} experience`, experiences[locale]],
    ]));
});

after(() => rmSync(outDir, { recursive: true, force: true }));

/** Markup with HTML comments removed.

    Tests that scan for tags must not read commented-out markup: a comment is a
    legitimate place to *mention* a tag (a note explaining that inline
    <script> is forbidden, say) without the page containing one. */
function strippingComments(html) {
    return html.replace(/<!--[\s\S]*?-->/g, "");
}

/** The markup of one section, by id. */
const section = (html, id) =>
    html.match(new RegExp(`<section[^>]* id="${id}"[^>]*>([\\s\\S]*?)</section>`))?.[1] ?? "";

/** Copy as the page's bullets. */
const list = (items) => `<ul class="bullets">`
    + items.map((item) => `\n                            <li>${esc(item)}</li>`).join("");

/** Same-origin asset URLs the page tells the browser to fetch. Routes and
    in-page anchors are excluded: only paths with a file extension are assets. */
function assetReferences(rawHTML) {
    const html = strippingComments(rawHTML);
    return [...html.matchAll(/(?:href|src)="(\/[^"]+)"/g)]
        .map((m) => m[1])
        .filter((ref) => /\.[a-z0-9]+$/i.test(ref.split("?")[0]));
}

test("Both pages are published in every locale, each with its own lang and copy", () => {
    assert.ok(LOCALES.length > 2, "expected at least three locales");
    const catalog = loadCatalog(STRINGS_DIR);
    for (const [htmls, pathFor, own] of [[homes, PAGE_PATHS.home, "shelf_label"], [experiences, PAGE_PATHS.experience, "exp_history"]]) {
        for (const [locale, html] of Object.entries(htmls)) {
            const url = (code) => `https://jc-root.xyz${pathFor(code)}`;
            assert.ok(html.includes(`<html lang="${locale}">`), `${locale} page lang`);
            assert.ok(html.includes(`<link rel="canonical" href="${url(locale)}">`), `${url(locale)} canonical`);
            // Every page points at itself in every locale, plus x-default.
            for (const other of LOCALES) {
                assert.ok(html.includes(`hreflang="${other}" href="${url(other)}"`), `${url(locale)} lacks hreflang=${other}`);
            }
            assert.ok(html.includes(`hreflang="x-default" href="${url("en")}"`), `${url(locale)} x-default`);
            // The toggle names the current locale as text and the others as
            // links to this same page.
            assert.ok(html.includes(`<span class="lang-current" lang="${locale}" aria-current="true">${catalog[locale][`lang_${locale}`]}<span class="visually-hidden">`));
            for (const other of LOCALES.filter((code) => code !== locale)) {
                assert.ok(
                    html.includes(`href="${pathFor(other)}" hreflang="${other}" lang="${other}"`),
                    `${url(locale)} has no toggle link to ${other}`,
                );
            }
            // No other locale's copy leaking into this page.
            assert.ok(html.includes(esc(catalog[locale][own])));
            for (const other of LOCALES.filter((code) => code !== locale)) {
                assert.ok(!html.includes(esc(catalog[other][own])), `${other} copy on ${url(locale)}`);
            }
        }
    }
});

/* The CV PDFs ship from site/cv/ like any other file, so every asset a page
   references, its Download CV link included, must be in the output. */
const { cvPath } = loadConfig({ publicDirectory: null, env: {} });

test("A skill that links out does so in every locale", () => {
    for (const [locale, html] of Object.entries(experiences)) {
        const links = [...section(html, "skills").matchAll(/<li><a href="([^"]+)" rel="noopener">([^<]*)<\/a><\/li>/g)];
        assert.deepEqual(links.map((m) => m[1]), ["https://vapor.codes"], `${locale}: linked skills`);
        assert.match(links[0][2], /^Vapor\b/, `${locale}: the linked skill is the Vapor one`);
    }
});

/* A role opens with its short points and holds its full text, one bullet per
   sentence, in a closed <details> right after them: in the markup, so crawlers
   read it all, and where site.css can swap one list for the other. */
test("Every role shows its highlights, with its full text folded behind them", () => {
    const catalog = loadCatalog(STRINGS_DIR);
    for (const [locale, html] of Object.entries(experiences)) {
        const t = catalog[locale];
        const jobs = [...section(html, "experience").matchAll(/<article class="job">([\s\S]*?)<\/article>/g)].map((m) => m[1]);
        let n = 1;
        for (; t[`exp${n}_role`]; n++) {
            const job = jobs[n - 1] ?? "";
            assert.ok(job.includes(`<h3 class="job-role">${esc(t[`exp${n}_role`])}</h3>`), `${locale}: role ${n}`);
            const highlights = t[`exp${n}_highlights`].split("|");
            assert.ok(highlights.length >= 1 && highlights.length <= 3, `${locale}: role ${n} has ${highlights.length} highlights`);
            const [open, folded] = job.split('<details class="more">');
            assert.ok(open.includes(list(highlights)) && open.trimEnd().endsWith("</ul>"), `${locale}: role ${n}'s highlights`);
            assert.ok(folded.includes(list(sentences(t[`exp${n}_desc`]))), `${locale}: role ${n}'s full text`);
            assert.ok(folded.includes(`<span class="visually-hidden">: ${esc(`${t[`exp${n}_role`]}, ${t[`exp${n}_company`]}`)}</span></summary>`),
                `${locale}: role ${n}'s button does not say which role it opens`);
        }
        assert.equal(jobs.length, n - 1, `${locale}: roles on the page`);
        assert.ok(jobs.length > 0, `${locale}: no roles`);
    }
});

/* Each its own section, its rows counted from the catalog, so a fourth
   language is a strings edit and nothing else. Conferences and workshops have
   their own section too, apart from the diplomas, laid out like them. */
test("Education, credentials, events and languages are four sections in every locale", () => {
    const catalog = loadCatalog(STRINGS_DIR);
    for (const [locale, html] of Object.entries(experiences)) {
        const t = catalog[locale];
        const entries = {
            education: degrees(t).map((d) => ({ ...d, facts: [d.status, d.school, d.mode, d.dates], open: d.note })),
            languages: languages(t).map((l) => ({ title: l.name, facts: [l.level] })),
            credentials: credentials(t).map((c) => ({ ...c, facts: [c.type, c.issuer, c.dates], folded: c.note })),
            events: events(t).map((e) => ({ ...e, facts: [e.type, e.issuer, e.dates], folded: e.note })),
        };
        for (const [id, expected] of Object.entries(entries)) {
            const rows = section(html, id).split('<div class="xp-row">').slice(1);
            assert.ok(expected.length > 0, `${locale}: no ${id}`);
            assert.equal(rows.length, expected.length, `${locale}: ${id} rows`);
            expected.forEach((entry, i) => {
                // The title links where the entry can be checked, when it can.
                const title = entry.url
                    ? `<a href="${esc(entry.url)}" rel="noopener">${esc(entry.title)}</a>`
                    : esc(entry.title);
                assert.ok(rows[i].includes(`<h3 class="xp-row-title">${title}</h3>`), `${locale}: ${entry.title}`);
                assert.ok(rows[i].includes(`<p class="xp-row-sub">${esc(entry.facts.filter(Boolean).join(" · "))}</p>`), `${locale}: ${entry.title} facts`);
                // A note shows when there is one, and only then: a degree's at
                // once, a credential's or an event's behind the button.
                const [open, folded = ""] = rows[i].split('<details class="more">');
                for (const [part, note] of [[open, entry.open], [folded, entry.folded]]) {
                    assert.equal((part.match(/class="xp-row-note"/g) ?? []).length, note ? 1 : 0, `${locale}: ${entry.title} notes`);
                    if (note) assert.ok(part.includes(`<p class="xp-row-note">${esc(note)}</p>`), `${locale}: ${entry.title} note`);
                }
            });
        }
        const order = ["experience", "education", "languages", "credentials", "events", "skills", "about", "contact"]
            .map((id) => html.indexOf(`id="${id}"`));
        assert.ok(order.every((at) => at > 0), `${locale}: a section is missing`);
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

/** A WebP's pixel size, from its header: lossy, lossless or extended. */
function webpSize(file) {
    const data = readFileSync(file);
    const kind = data.toString("latin1", 12, 16);
    if (kind === "VP8X") return [1 + data.readUIntLE(24, 3), 1 + data.readUIntLE(27, 3)];
    if (kind === "VP8 ") return [data.readUInt16LE(26) & 0x3fff, data.readUInt16LE(28) & 0x3fff];
    const bits = data.readUInt32LE(21);
    return [1 + (bits & 0x3fff), 1 + ((bits >> 14) & 0x3fff)];
}

/* Sharp on a high-density screen: twice the widest a picture is shown, and
   more than three times an icon. */
test("Every shelf image is high definition, and none is left over", () => {
    const dir = join(STRINGS_DIR, "..", "public", "icons", "projects");
    const { en } = loadCatalog(STRINGS_DIR);
    const files = shelfApps((code) => en[code]).flatMap(({ slug }) => [
        [`${slug}.webp`, [2400, 1500]], [`${slug}-icon.webp`, [512, 512]],
    ]);
    for (const [file, size] of files) {
        assert.deepEqual(webpSize(join(dir, file)), size, file);
    }
    assert.deepEqual(readdirSync(dir).filter((file) => file.endsWith(".webp")).sort(), files.map(([file]) => file).sort());
});

/* Every app is an icon and a panel, in the same order: the icon links to
   the panel, so the shelf works with no script, and every panel is in the
   markup, so crawlers read them all. (That the shelf and the CV agree on the
   projects is checked in cv.test.mjs.) */
test("The shelf shows every app as an icon and a panel", () => {
    const catalog = loadCatalog(STRINGS_DIR);
    for (const [locale, html] of Object.entries(homes)) {
        const t = catalog[locale];
        const apps = shelfApps((code) => t[code]);
        assert.equal(apps.length, 10, `${locale}: projects on the shelf`);
        assert.equal(new Set(apps.map((app) => app.slug)).size, apps.length, `${locale}: a slug is used twice`);

        const icons = [...html.matchAll(/<a class="shelf-app" href="#([^"]+)"( aria-current="true")?><img src="([^"?]+)\?v=[^"]+" width="512" height="512" alt=""><span>([^<]+?)( <small class="shelf-tag">[^<]+<\/small>)?<\/span><\/a>/g)];
        assert.deepEqual(icons.map((m) => [m[1], m[3], m[4]]),
            apps.map((app) => [app.slug, `/icons/projects/${app.slug}-icon.webp`, esc(app.name)]), `${locale}: icons`);
        assert.deepEqual(icons.map((m) => m[5]), apps.map((app) => app.links.length ? undefined : ` <small class="shelf-tag">${esc(t.soon_short)}</small>`), `${locale}: icons marked coming soon`);
        assert.deepEqual(icons.map((m) => Boolean(m[2])), apps.map((_, i) => i === 0), `${locale}: only the first icon starts current`);

        const panels = [...html.matchAll(/<article class="shelf-panel" id="([^"]+)">([\s\S]*?)<\/article>/g)];
        assert.deepEqual(panels.map((m) => m[1]), apps.map((app) => app.slug), `${locale}: panels`);
        apps.forEach((app, i) => {
            const panel = panels[i][2];
            const image = panel.match(/<img class="shelf-shot"[^>]*>/)[0];
            assert.ok(image.includes(`src="/icons/projects/${app.slug}.webp?v=`), `${locale}: ${app.name}'s picture`);
            assert.ok(app.imageAlt.trim() && image.includes(`alt="${esc(app.imageAlt)}"`), `${locale}: ${app.name}'s alt text`);
            // Only the first picture loads with the page.
            assert.equal(image.includes('loading="lazy"'), i > 0, `${locale}: ${app.name}'s loading`);
            assert.ok(panel.includes(`<h2 class="shelf-name">${esc(app.name)}</h2>`), `${locale}: ${app.name}'s name`);
            assert.ok(panel.includes(`<p class="shelf-line">${esc(app.line)}</p>`), `${locale}: ${app.name}'s line`);
            assert.ok(panel.includes(`<p class="shelf-devices">${esc(app.devices)}</p>`), `${locale}: ${app.name}'s devices`);
            const links = [...panel.matchAll(/<a class="btn-line" href="([^"]+)" rel="noopener" aria-label="([^"]+)">([^<]+)<\/a>/g)];
            assert.deepEqual(links.map((m) => m.slice(1)),
                app.links.map((link) => [esc(link.url), esc(`${app.name}: ${link.label}`), esc(link.label)]), `${locale}: ${app.name}'s links`);
            assert.equal(panel.includes(`<p class="shelf-soon">${esc(t.soon)}</p>`), app.links.length === 0, `${locale}: ${app.name} coming soon`);
        });
    }
});

/* Public code with no store page is a list under the shelf, not an icon. */
test("The open source list shows each project with its links", () => {
    const catalog = loadCatalog(STRINGS_DIR);
    for (const [locale, html] of Object.entries(homes)) {
        const projects = openSource((code) => catalog[locale][code]);
        const items = [...html.matchAll(/<li class="open-item" id="([^"]+)">([\s\S]*?)<\/li>/g)];
        assert.deepEqual(items.map((m) => m[1]), projects.map((project) => project.slug), `${locale}: projects listed`);
        projects.forEach((project, i) => {
            for (const text of [project.name, project.line, project.devices]) {
                assert.ok(items[i][2].includes(`>${esc(text)}<`), `${locale}: ${project.name} lacks "${text}"`);
            }
            const links = [...items[i][2].matchAll(/<a class="text-link" href="([^"]+)" rel="noopener" aria-label="([^"]+)">([^<]+)<\/a>/g)];
            assert.ok(links.length > 0, `${locale}: ${project.name} has no link`);
            assert.deepEqual(links.map((m) => m.slice(1)),
                project.links.map((link) => [esc(link.url), esc(`${project.name}: ${link.label}`), esc(link.label)]), `${locale}: ${project.name}'s links`);
        });
    }
});

/* The site was one page once, and links to its sections are still out there.
   app.js sends them on; the ids it lists must exist where it sends them. */
test("Every section app.js sends to Experience is there", () => {
    const js = readFileSync(join(outDir, "js/app.js"), "utf8");
    const moved = JSON.parse(js.match(/var MOVED = (\[[^\]]+\]);/)[1]);
    assert.ok(moved.includes("experience") && moved.includes("skills"));
    for (const id of moved) {
        for (const [locale, html] of Object.entries(experiences)) {
            assert.ok(section(html, id), `${locale}: Experience has no #${id}`);
            assert.ok(!homes[locale].includes(`id="${id}"`), `${locale}: home still has #${id}`);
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
    for (const [name, html] of Object.entries(pages)) {
        const [locale, page] = name.split(" ");
        const t = catalog[locale];
        const own = page === "home" ? [t.meta_title, t.meta_description] : [t.page_experience_title, t.page_experience_description];
        const [title, description] = own;
        assert.ok(html.includes(`<title>${esc(title)}</title>`), `${name}: title`);
        assert.ok(html.includes(`<meta name="description" content="${esc(description)}">`), `${name}: description`);
        assert.ok([...title].length <= 70, `${name}: the title is ${[...title].length} characters`);
        assert.ok([...description].length <= 200, `${name}: the description is ${[...description].length} characters`);
        const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
        assert.deepEqual(ld.jobTitle, [t.hero_role, t.job_title_alt], `${name}: jobTitle`);
        assert.equal(ld.description, t.meta_description, `${name}: JSON-LD description`);
    }
});

/* A tap on a phone should save the PDF, not open a viewer: the button carries
   `download`, named after the file itself, without the ?v= stamp. */
test("The download button saves the CV under its own filename", () => {
    for (const [name, html] of Object.entries(pages)) {
        const locale = name.split(" ")[0];
        const file = cvPathFor(locale, cvPath).split("/").pop();
        assert.match(html, new RegExp(`\\?v=[0-9a-f]{12}" download="${file.replace(/\./g, "\\.")}" type="application/pdf">`),
            `${name}: the CV link does not download ${file}`);
    }
});

/* The bar's four links are the same on both pages, each page marking its own.
   On a phone they wrap to a second row, so there is no menu to keep in step. */
test("The bar links both pages, the contact section and the CV", () => {
    for (const [name, html] of Object.entries(pages)) {
        const [locale, page] = name.split(" ");
        const bar = html.match(/<div class="nav-links">([\s\S]*?)<\/div>/)?.[1] ?? "";
        const links = [...bar.matchAll(/<a class="bar-link" href="([^"]+)"([^>]*)>([^<]+)<\/a>/g)];
        assert.deepEqual(links.map((m) => m[1].split("?")[0]),
            [homePath(locale), experiencePath(locale), "#contact", cvPathFor(locale, cvPath)], `${name}: the bar's links`);
        assert.deepEqual(links.map((m) => m[2].includes('aria-current="page"')),
            [page === "home", page === "experience", false, false], `${name}: the current page`);
        assert.ok(section(html, "contact"), `${name}: #contact goes nowhere`);
        assert.ok(html.includes(`<a class="nav-brand" href="${homePath(locale)}">`), `${name}: JC goes home`);
        assert.doesNotMatch(html, /nav-menu/, `${name}: the phone menu is back`);
    }
});

/* The reading settings ship hidden and reading.js reveals them, so a page
   without JavaScript never shows controls that do nothing. Every option is a
   radio labelled from the catalog, in READING_SETTINGS order. */
test("Each page offers the reading settings, hidden until reading.js runs", () => {
    const catalog = loadCatalog(STRINGS_DIR);
    for (const [name, html] of Object.entries(pages)) {
        const locale = name.split(" ")[0];
        const t = catalog[locale];
        assert.match(html, new RegExp(`<button class="reading-toggle" type="button" aria-expanded="false" aria-controls="reading-panel" hidden>Aa<span class="visually-hidden"> ${esc(t.reading_title)}</span></button>`),
            `${name}: reading toggle`);
        const panel = html.match(/<div class="reading-panel" id="reading-panel" role="region" aria-labelledby="reading-title" hidden>([\s\S]*?)\n    <\/div>\n<\/nav>/)?.[1];
        assert.ok(panel, `${name}: no hidden reading panel inside the nav`);
        for (const [group, values] of READING_SETTINGS) {
            assert.ok(panel.includes(`<legend class="reading-legend">${esc(t["reading_" + group])}</legend>`), `${name}: ${group} legend`);
            const radios = [...panel.matchAll(new RegExp(`<input type="radio" name="reading-${group}" value="([^"]+)"><span>([^<]+)</span>`, "g"))];
            assert.deepEqual(radios.map((m) => m[1]), values, `${name}: ${group} options`);
            assert.deepEqual(radios.map((m) => m[2]), values.map((value) => esc(t["reading_" + group + "_" + value])),
                `${name}: ${group} labels`);
        }
        // Applied before the first paint: in <head>, and neither deferred nor async.
        const head = html.split("</head>")[0];
        assert.match(head, /<script src="\/js\/reading\.js\?v=[^"]+"><\/script>/, `${name}: reading.js is not a blocking <head> script`);
    }
});

/* What VoiceOver, NVDA and JAWS are given beyond the visible page. None of it
   shows on screen, so nothing else would notice it going missing. */
test("Each page keeps its screen reader semantics", () => {
    const catalog = loadCatalog(STRINGS_DIR);
    for (const [name, html] of Object.entries(pages)) {
        const locale = name.split(" ")[0];
        const t = catalog[locale];
        const main = html.match(/<main id="main" tabindex="-1">([\s\S]*)<\/main>/)?.[1];
        assert.ok(main, `${name}: the skip link's target cannot take focus`);
        assert.ok(html.includes('<a class="skip-link" href="#main">'), `${name}: no skip link`);

        // Heading levels never skip one.
        const levels = [...html.matchAll(/<h([1-6])\b/g)].map((m) => Number(m[1]));
        assert.equal(levels.filter((level) => level === 1).length, 1, `${name}: one h1`);
        levels.forEach((level, i) => assert.ok(i === 0 || level <= levels[i - 1] + 1, `${name}: h${levels[i - 1]} then h${level}`));

        // Every "Show all details" says what it opens.
        for (const [summary] of html.matchAll(/<summary>[\s\S]*?<\/summary>/g)) {
            assert.match(summary, /<span class="visually-hidden">: [^<]+<\/span><\/summary>$/, `${name}: a details button without a subject`);
        }

        // No link is read out as "right arrow".
        assert.doesNotMatch(html.split("<body>")[1], /→/, `${name}: an arrow is read aloud`);

        assert.ok(html.includes(`role="group" aria-label="${esc(t.lang_label)}"`), `${name}: language group`);
        assert.ok(html.includes(`role="status" data-reading-done="${esc(t.reading_reset_done)}"`), `${name}: reset is silent`);
    }
});

/* Lists drawn without markers name their role, or Safari, and VoiceOver with
   it, stops calling them lists. */
test("The shelf and the skill groups are lists, and the chosen project is announced", () => {
    for (const [locale, html] of Object.entries(homes)) {
        assert.ok(html.includes('<ul class="shelf-icons" role="list">'), `${locale}: the shelf's list role`);
        assert.ok(html.includes('<div class="shelf-panels" aria-live="polite">'), `${locale}: choosing a project is silent`);
    }
    for (const [locale, html] of Object.entries(experiences)) {
        const skills = section(html, "skills");
        const groups = [...skills.matchAll(/<h3 class="xp-row-title">[^<]+<\/h3>\s*<ul class="skills" role="list">/g)];
        assert.ok(groups.length > 0, `${locale}: no skill groups`);
        assert.equal(groups.length, (skills.match(/<h3/g) ?? []).length, `${locale}: a skill group is not a list`);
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
    for (const [name, html] of Object.entries(pages)) {
        const locale = name.split(" ")[0];
        const own = cvPathFor(locale, cvPath);
        // Stamped with ?v=; cv.test.mjs checks the stamp is the CV's own.
        assert.match(html, new RegExp(`href="${own.replace(/\./g, "\\.")}\\?v=[0-9a-f]{12}"`),
            `${name} does not link ${own}?v=…`);
        for (const other of LOCALES.filter((code) => code !== locale)) {
            const theirs = cvPathFor(other, cvPath);
            assert.ok(!html.includes(`href="${theirs}`), `${name} links the ${other} CV`);
        }
    }
});

test("Long-cached assets are always referenced with a ?v= buster", () => {
    for (const ref of Object.values(pages).flatMap(assetReferences)) {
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
    for (const raw of Object.values(pages)) {
        const html = strippingComments(raw);
        const matches = [...html.matchAll(/<script([^>]*)>/g)];
        assert.ok(matches.length > 0, "expected the page to carry <script> tags");

        for (const [, attributes] of matches) {
            // A src'd script is fetched from 'self'. A ld+json block is a data
            // block, never executed. Anything else is inline JS and the browser
            // will refuse to run it.
            const allowed = attributes.includes("src=") || attributes.includes("application/ld+json");
            assert.ok(allowed, `inline <script${attributes}> would be blocked by the CSP`);
        }
    }
});

test("Decorative canvases carry their layout inline, not in a cached stylesheet", () => {
    for (const raw of Object.values(pages)) {
        const html = strippingComments(raw);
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
        const contact = section(html, "contact");
        assert.ok(contact, `${locale}: no contact section`);
        assert.ok(contact.includes(`<a class="btn-accent" href="mailto:${EMAIL}">${EMAIL}</a>`),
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
    const urls = LOCALES.length * Object.keys(PAGE_PATHS).length;
    assert.equal(sitemap.match(/<loc>/g).length, urls);
    for (const pathFor of Object.values(PAGE_PATHS)) {
        for (const locale of LOCALES) {
            const url = `https://jc-root.xyz${pathFor(locale)}`;
            assert.ok(sitemap.includes(`<loc>${url}</loc>`), `the sitemap lacks ${url}`);
            // Listed as an alternate by the same page in every locale.
            assert.equal(sitemap.split(`hreflang="${locale}" href="${url}"`).length - 1, LOCALES.length, `${url} alternates`);
        }
    }
    assert.equal(sitemap.split('hreflang="x-default"').length - 1, urls);
    // Every URL the sitemap lists is a page the build actually wrote.
    for (const [, loc] of sitemap.matchAll(/<loc>https:\/\/jc-root\.xyz(\/[^<]*)<\/loc>/g)) {
        assert.ok(existsSync(join(outDir, loc, "index.html")), `sitemap lists ${loc}, not built`);
    }

    assert.ok(existsSync(join(outDir, "llms.txt")));
});

