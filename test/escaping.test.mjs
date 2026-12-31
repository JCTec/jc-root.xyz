/* What replaces Leaf's automatic escaping.
 *
 * In the Vapor original every `#()` interpolation HTML-escaped its value; a
 * JavaScript template literal escapes nothing. The obligation moved into
 * `esc`, which means it is now possible to forget it. These two tests are the
 * thing that notices: one reads the template source and refuses a bare
 * interpolation, the other renders a page whose copy is hostile and checks
 * what came out.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { STRINGS_DIR } from "../build.mjs";
import { buildPageContext, loadConfig } from "../lib/content.mjs";
import { esc } from "../lib/html.mjs";
import { loadCatalog } from "../lib/strings.mjs";
import { experience, home } from "../lib/templates.mjs";

/** Interpolations whose value is already-escaped markup this file assembled,
    not a catalog or config value. Everything else must go through `esc`. */
const PRE_ESCAPED = new Set([
    "v",                    // esc(ctx.assetVersion), hoisted once
    "body",                 // the rendered <body> contents
    "content",              // a page's main column; also what a details button opens
    "alternateLinks(ctx, page)", // hreflang <link>s, escaped as they are built
    "siteNav(ctx, page)",   // the bar, each value esc()'d where it is written
    "langToggle",
    "pageLinks",            // the bar's links to the two pages, each esc()'d
    "readingGroups",        // the reading settings' radio groups, each label esc()'d
    "options",              // one group's radio options, each esc()'d
    "label",                // langToggle's esc(t["lang_" + locale]); cardLink's escaped parts
    // The home page.
    "icons",                // the shelf's icons, each field esc()'d
    "panels",               // the shelf's panels, likewise
    "open",                 // the open source list, likewise
    "codeLinks",            // and each entry's links
    "soon",                 // an icon's "Coming soon", or nothing
    "current",              // a fixed aria-current attribute, or empty
    "lazy",                 // a fixed loading attribute, or empty
    "appLinks",             // a panel's links, each esc()'d, or its esc()'d "Coming soon"
    // The Experience page.
    "jobs",                 // the roles, each field esc()'d
    "text",                 // a role's bullets, built by bullets() and more()
    "heading",              // a row's title, esc()'d, linked or not
    "rest",                 // what follows a row's facts: note() or more()
    "items",                // a list's items, bullets or skills, each esc()'d
    "skills",
    "aboutShort",           // bullets()
    "aboutFull",            // more() over bullets()
    // The CV's sections.
    "experience",
    "bullets(job.description)", // one <li> per sentence, each esc()'d
    "bullets(project.description)",
    "degrees",              // as are the page's rows of the same name
    "details",              // a degree's optional lines, each esc()'d
    "schoolLine",           // a degree's school and how it is taken, each esc()'d
    "link",                 // a degree's optional link, built by cardLink
    "credentials",
    "events",
    "sourceLink",           // a credential's optional link, built by cardLink
    "languages",
    "selectedProjects",     // the full entries, each field esc()'d
    "otherProjects",        // the compact list, each field esc()'d
    "links",
    "chip(item)",           // one skill, esc()'d
    "chips(group.items)",   // a skill group's chips, each esc()'d
    "skillGroups",          // the skill groups: esc()'d labels and their chips
    "COFFEE_SVG",           // the footer button's drawing, a constant in coffee-button.mjs
    "ctx.jsonLD",           // raw on purpose; structured-data.mjs escaped it
]);

test("Every interpolation in the template is escaped", () => {
    const source = readFileSync(join(import.meta.dirname, "..", "lib/templates.mjs"), "utf8");
    const bare = [...source.matchAll(/\$\{([^}]*)\}/g)]
        .map((m) => m[1].trim())
        .filter((expression) => !expression.startsWith("esc("))
        .filter((expression) => !PRE_ESCAPED.has(expression));
    assert.deepEqual(bare, [], `unescaped interpolation(s) in templates.mjs: ${bare}`);
});

test("Hostile copy is escaped in the markup and intact in the JSON-LD", () => {
    const poison = `</script><img src=x onerror=alert(1)> & "quoted" 'single'`;
    const catalog = loadCatalog(STRINGS_DIR);
    // One value of every kind: plain copy on both pages, a shelf entry, and
    // the values the pages split or join before they print them.
    const table = {
        ...catalog.en, hero_name: poison, about_body: poison, brand_short: poison, meta_title: poison,
        page_experience_title: poison, soon: poison, p7_name: poison, p7_short: poison, p7_shot_alt: poison,
        open_heading: poison, p17_name: poison, p17_short: poison, exp1_role: poison, exp1_highlights: `${poison}|${poison}`, event1_note: poison,
        deg1_school: poison, language1_level: poison, stack_also_items: `Vapor ${poison}|${poison}`,
    };
    const config = loadConfig({ publicDirectory: null, env: { ASSET_VERSION: "testtesttest" } });
    const ctx = buildPageContext({ locale: "en", config, table });
    const html = home(ctx);

    for (const page of [html, experience(ctx)]) {
        // The body carries it escaped, never raw.
        assert.ok(page.includes(esc(poison)), "escaped copy missing from the page");
        assert.ok(!page.includes(poison), "raw hostile copy reached the markup");
        // Specifically: no injected element, and no stray element terminator
        // that could close the <script> the JSON-LD lives in.
        assert.ok(!page.includes("<img src=x"));
        // Five: the JSON-LD, reading.js in <head>, and the three deferred scripts.
        assert.equal(page.match(/<\/script>/g).length, 5, "a value closed a script element");
    }

    // The JSON-LD, meanwhile, must round-trip the value exactly; escaping it
    // as markup there would publish a literal &amp; to crawlers.
    const block = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1];
    assert.equal(JSON.parse(block).name, poison);
    assert.ok(!block.includes("&amp;"));
    assert.ok(!block.includes("&#39;"));
    assert.ok(!block.includes("&quot;"));
});
