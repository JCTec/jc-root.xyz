#!/usr/bin/env node
/* Stores the CVs scripts/render-cv.mjs printed into site/cv/, the committed
 * copy the site build ships, with site/cv/stamps.json recording which CV each
 * was printed from (cvVersion of its HTML, the stamp on the page's link).
 * build.mjs refuses a PDF whose stamp is not the current CV's.
 *
 * Run by scripts/release.sh once the PDFs have passed its checks; not on its
 * own, or an unchecked PDF lands in the repository.
 *
 * Usage:  node scripts/store-cv.mjs [dir]     (default: dist-cv)
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { loadConfig } from "../lib/content.mjs";
import { cvOutputName, cvVersion } from "../lib/cv-content.mjs";
import { LOCALES } from "../lib/strings.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = resolve(root, process.argv[2] ?? "dist-cv");
const store = join(root, "site", "cv");

const { cvPath } = loadConfig({ publicDirectory: null, env: process.env });

mkdirSync(store, { recursive: true });
const stamps = {};
for (const locale of LOCALES) {
    const html = join(dir, cvOutputName(locale, "html", cvPath));
    const pdf = join(dir, cvOutputName(locale, "pdf", cvPath));
    if (!existsSync(html) || !existsSync(pdf)) {
        console.error(`${locale}: ${pdf} has not been printed (node build-cv.mjs && node scripts/render-cv.mjs)`);
        process.exit(1);
    }
    stamps[locale] = cvVersion(readFileSync(html, "utf8"));
    copyFileSync(pdf, join(store, cvOutputName(locale, "pdf", cvPath)));
    console.log(`  ${locale}: site/cv/${cvOutputName(locale, "pdf", cvPath)} (${stamps[locale]})`);
}
writeFileSync(join(store, "stamps.json"), `${JSON.stringify(stamps, null, 4)}\n`, "utf8");
