#!/usr/bin/env node
/* Prints "fresh" when every PDF in site/cv/ was printed from the CV the
 * strings describe now, and "stale" otherwise (a copy edit not printed yet,
 * or a PDF missing). CI reads it to decide whether to print the CVs.
 *
 * The comparison is the one build.mjs enforces: site/cv/stamps.json against
 * cvVersion of each locale's CV HTML.
 *
 * Usage:  node scripts/cv-status.mjs
 */
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { buildCV } from "../build-cv.mjs";
import { cvOutputName, cvVersion } from "../lib/cv-content.mjs";
import { LOCALES } from "../lib/strings.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const store = join(root, "site", "cv");
const stampsFile = join(store, "stamps.json");
const stamps = existsSync(stampsFile) ? JSON.parse(readFileSync(stampsFile, "utf8")) : {};

const dir = mkdtempSync(join(tmpdir(), "jc-cv-status-"));
let stale = false;
try {
    const { config } = buildCV(dir);
    for (const locale of LOCALES) {
        const current = cvVersion(readFileSync(join(dir, cvOutputName(locale, "html", config.cvPath)), "utf8"));
        const pdf = cvOutputName(locale, "pdf", config.cvPath);
        if (stamps[locale] !== current || !existsSync(join(store, pdf))) {
            console.error(`${locale}: site/cv/${pdf} printed from ${stamps[locale] ?? "nothing"}, the CV is now ${current}`);
            stale = true;
        }
    }
} finally {
    rmSync(dir, { recursive: true, force: true });
}
console.log(stale ? "stale" : "fresh");
