/* The rendered CVs: what only the PDFs can show.
 *
 * Not part of the hermetic suite (`test/*.test.mjs` does not reach this
 * directory): it needs the PDFs render-cv.mjs writes into dist-cv/, read by
 * lib/pdf-info.mjs. scripts/release.sh runs it right after the render.
 * Locally:
 *
 *     node build-cv.mjs
 *     node scripts/render-cv.mjs
 *     node --test test/rendered/*.test.mjs
 *
 * A missing PDF fails rather than skips: a check that quietly passes when
 * there is nothing to check is how a fourth page ships.
 */

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { loadConfig } from "../../lib/content.mjs";
import { cvOutputName } from "../../lib/cv-content.mjs";
import { pdfInfo } from "../../lib/pdf-info.mjs";
import { LOCALES } from "../../lib/strings.mjs";

const CV_DIR = join(import.meta.dirname, "..", "..", "dist-cv");

/* The same config build-cv.mjs reads, so a CV_PATH override names the same files. */
const { cvPath } = loadConfig({ publicDirectory: null, env: process.env });

function pageCount(pdf) {
    return pdfInfo(readFileSync(pdf)).pages;
}

/* Two or three pages: room for the whole history without trimming it to
   fit, and a single page means a section went missing. */
const MIN_PAGES = 2;
const MAX_PAGES = 3;

test("Every locale's CV is two or three pages", () => {
    for (const locale of LOCALES) {
        const pdf = join(CV_DIR, cvOutputName(locale, "pdf", cvPath));
        assert.ok(existsSync(pdf), `${locale}: ${pdf} has not been rendered`);
        const pages = pageCount(pdf);
        assert.ok(pages >= MIN_PAGES && pages <= MAX_PAGES,
            `${locale}: ${pdf} is ${pages} pages, not ${MIN_PAGES} to ${MAX_PAGES}`);
    }
});
