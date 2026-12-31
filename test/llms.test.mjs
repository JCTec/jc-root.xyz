/* llms.txt: the one summary of the site that is not generated from the catalogs.
 *
 * It is hand-written and served as-is, so nothing rebuilds it when the copy
 * changes, and it drifts: a project reordered or removed on the page, a claim
 * dropped everywhere else and still stated here. These tests hold it to the
 * site where that can be checked mechanically. The rest is on whoever changes
 * the copy; see CLAUDE.md.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { STRINGS_DIR } from "../build.mjs";
import { openSource, projectCards, shelfApps } from "../lib/projects.mjs";
import { experiencePath, loadCatalog, LOCALES } from "../lib/strings.mjs";

const root = join(import.meta.dirname, "..");
const llms = readFileSync(join(root, "site/public/llms.txt"), "utf8");
const catalog = loadCatalog(STRINGS_DIR);

/* Claims removed from the site. When a claim comes off the page, add it here
   so it cannot linger in llms.txt. */
const RETIRED = [/atomic design/i, /A\/B test/i, /full-stack IoT/i, /US visa/i,
    /health and wellness/i, /ten languages/i,
    /yoga/i, /kitesurf/i, /contact form/i, /hardware-software integration/i,
    /clients on AWS/i, /6\+ years/i,
    /\bCombine\b/, /Fastlane/, /\bSEO\b/, /hardening/i, /\bclimb/i, /never leaves the device/i,
    /project lead/i, /mentored engineers on the team/i,
    /team of three engineers/i, /owned accessibility/i,
    /led features/i, /ffmpeg/i, /after ?dark/i];

/** The project names under a "## <heading>" section, in the order listed. */
function projectNames(text, heading) {
    const section = text.split(new RegExp(`^## ${heading}$`, "m"))[1]?.split(/^## /m)[0];
    assert.ok(section, `llms.txt has no "## ${heading}" section`);
    return [...section.matchAll(/^- ([^:\n]+):/gm)].map((m) => m[1]);
}

test("llms.txt lists the site's projects, in the site's order", () => {
    const { selected, other } = projectCards((code) => catalog.en[code]);
    assert.deepEqual(projectNames(llms, "Selected projects"), selected.map((card) => card.name),
        "Selected projects in site/public/llms.txt differ from lib/projects.mjs");
    assert.deepEqual(projectNames(llms, "Other projects"), other.map((card) => card.name),
        "Other projects in site/public/llms.txt differ from lib/projects.mjs");
    // The rest of the home page, which the CV's two lists leave out.
    const listed = [...selected, ...other].map((card) => card.name);
    assert.deepEqual(projectNames(llms, "Also on the home page"),
        [shelfApps, openSource].flatMap((list) => list((code) => catalog.en[code])).map((project) => project.name).filter((name) => !listed.includes(name)),
        "Also on the home page in site/public/llms.txt differs from lib/projects.mjs");
});

test("llms.txt links the Experience page in every locale", () => {
    for (const locale of LOCALES) {
        assert.ok(llms.includes(`https://jc-root.xyz${experiencePath(locale)} `), `no ${locale} Experience address`);
    }
});

test("llms.txt repeats no claim the site has dropped", () => {
    for (const phrase of RETIRED) {
        assert.doesNotMatch(llms, phrase, `site/public/llms.txt still says ${phrase}`);
    }
});
