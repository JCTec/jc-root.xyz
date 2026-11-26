#!/usr/bin/env node
/* jc-root.xyz: the CV HTML, printed to the tagged PDFs the site serves.
 *
 * build-cv.mjs writes one self-contained HTML file per locale; this prints
 * each through Chrome (DevTools Protocol, no package) to a PDF beside it,
 * under the basename the site links to. The PDFs are tagged (headings, lists
 * and reading order for screen readers) and paged by the CV's own `@page`
 * rule, so the print stylesheet in lib/cv-template.mjs is the whole layout.
 *
 * CI renders with the Chrome for Testing build pinned (version and SHA-256)
 * in .github/workflows/ci.yml, so a Chrome release cannot repaginate the CV
 * unseen. Locally, point CHROME at the same version to see what CI will.
 *
 * Usage:  node build-cv.mjs
 *         CHROME=/path/to/chrome-headless-shell node scripts/render-cv.mjs [dir]
 */
import { existsSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { loadConfig } from "../lib/content.mjs";
import { cvOutputName } from "../lib/cv-content.mjs";
import { LOCALES } from "../lib/strings.mjs";
import { findChrome, launchChrome } from "./cdp.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = resolve(root, process.argv[2] ?? "dist-cv");

/* The same config build-cv.mjs reads, so a CV_PATH override names the same files. */
const { cvPath } = loadConfig({ publicDirectory: null, env: process.env });

const chrome = findChrome();
if (!chrome) {
    console.error("No Chrome found. Set CHROME=/path/to/chrome");
    process.exit(2);
}

const args = ["--headless", "--disable-gpu", "--disable-extensions", "--disable-background-networking"];
// Some CI runners forbid the user namespaces Chrome's sandbox needs. The page
// is our own self-contained file (no script, no link: test/cv.test.mjs), so
// the sandbox is allowed off there, and only there, on request.
if (process.env.CHROME_NO_SANDBOX) args.push("--no-sandbox");

const { page, close } = await launchChrome(chrome, { args });
const version = (await page.send("Browser.getVersion")).product;
console.log(`rendering with ${version}`);

let failed = 0;
try {
    for (const locale of LOCALES) {
        const html = join(dir, cvOutputName(locale, "html", cvPath));
        const pdf = join(dir, cvOutputName(locale, "pdf", cvPath));
        try {
            if (!existsSync(html)) throw new Error(`${html} has not been built (node build-cv.mjs)`);
            const loaded = page.once("Page.loadEventFired");
            await page.send("Page.navigate", { url: pathToFileURL(html).href });
            await loaded;
            await page.eval("document.fonts.ready.then(() => true)");
            const { data } = await page.send("Page.printToPDF", {
                preferCSSPageSize: true,
                printBackground: true,
                displayHeaderFooter: false,
                generateTaggedPDF: true,
                generateDocumentOutline: true,
            });
            writeFileSync(pdf, Buffer.from(data, "base64"));
            console.log(`  ${locale}: ${pdf}`);
        } catch (err) {
            failed++;
            console.error(`  ${locale}: ${err.message}`);
        }
    }
} finally {
    await close();
}

process.exit(failed ? 1 : 0);
