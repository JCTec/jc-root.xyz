#!/usr/bin/env node
/* jc-root.xyz: the whole site, built once.
 *
 * The Vapor original did this work per request. Nothing about it was dynamic:
 * no database, no session, no input that reaches the origin. So it happens
 * here instead, and the output is a directory any static server can serve:
 * in production, scripts/serve.mjs.
 *
 * Usage:  node build.mjs [outDir]        (default: dist)
 * Env:    see lib/content.mjs for the full list; CANONICAL_HOST and
 *         SITE_BASE_URL are the two that decide what URLs get published.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { shippedFiles } from "./lib/asset-version.mjs";
import { buildPageContext, loadConfig } from "./lib/content.mjs";
import { cvOutputName, cvPathFor } from "./lib/cv-content.mjs";
import { robotsTxt, sitemapXML } from "./lib/seo.mjs";
import { loadCatalog, LOCALES } from "./lib/strings.mjs";
import { experience, home } from "./lib/templates.mjs";

const root = dirname(fileURLToPath(import.meta.url));
export const SITE_DIR = join(root, "site");
export const PUBLIC_DIR = join(SITE_DIR, "public");
export const STRINGS_DIR = join(SITE_DIR, "strings");
/* The printed CVs, committed: printing needs a Chrome, which the machine that
   builds the site does not have. scripts/release.sh writes them here. */
export const CV_DIR = join(SITE_DIR, "cv");

/** Copies each locale's committed CV PDF to the path its page links, after
    checking it was printed from the CV this build describes.

    site/cv/stamps.json records, per locale, the cvVersion of the CV HTML each
    PDF was printed from: the same stamp the page puts on its Download CV link.
    A copy edit changes the CV, and so its stamp, so a PDF that was not printed
    again no longer matches and the build stops here. Shipping it would hand
    out last week's CV under this week's link. */
function copyCVs(outDir, contexts, config) {
    const stampsFile = join(CV_DIR, "stamps.json");
    const stamps = existsSync(stampsFile) ? JSON.parse(readFileSync(stampsFile, "utf8")) : {};
    const written = [];
    for (const [locale, ctx] of Object.entries(contexts)) {
        const name = cvOutputName(locale, "pdf", config.cvPath);
        const current = ctx.cvHref.split("?v=")[1];
        if (stamps[locale] !== current || !existsSync(join(CV_DIR, name))) {
            throw new Error(`site/cv/${name} was not printed from the current ${locale} CV `
                + `(printed: ${stamps[locale] ?? "none"}, current: ${current}). Print it again: `
                + `CHROME=/path/to/chrome sh scripts/release.sh, then commit site/cv/.`);
        }
        const served = cvPathFor(locale, config.cvPath).replace(/^\//, "");
        cpSync(join(CV_DIR, name), join(outDir, served));
        written.push(served);
    }
    return written;
}

/** Where a page published at `path` is written, relative to the output
    directory. `/es/` and `/experience/` are directories with an index, which is
    what a static host serves. */
function outputPath(path) {
    return path === "/" ? "index.html" : join(path.replace(/^\/|\/$/g, ""), "index.html");
}

export function build(outDir, { env = process.env } = {}) {
    // Clean first, so a file deleted from site/ cannot survive in the output
    // and go on being served.
    rmSync(outDir, { recursive: true, force: true });
    mkdirSync(outDir, { recursive: true });

    const config = loadConfig({ publicDirectory: PUBLIC_DIR, env });
    const catalog = loadCatalog(STRINGS_DIR);
    const written = [];
    const contexts = {};

    for (const locale of LOCALES) {
        const ctx = buildPageContext({ locale, config, table: catalog[locale] });
        contexts[locale] = ctx;
        for (const [page, html] of [[ctx.pages.home, home(ctx)], [ctx.pages.experience, experience(ctx)]]) {
            const file = outputPath(page.path);
            const target = join(outDir, file);
            mkdirSync(dirname(target), { recursive: true });
            writeFileSync(target, html, "utf8");
            written.push(file);
        }
    }

    written.push(...copyCVs(outDir, contexts, config));

    writeFileSync(join(outDir, "robots.txt"), robotsTxt(config.siteBaseURL), "utf8");
    writeFileSync(join(outDir, "sitemap.xml"), sitemapXML(config.siteBaseURL), "utf8");
    written.push("robots.txt", "sitemap.xml");

    // Copy exactly the files the asset stamp was computed over, so the two can
    // never disagree about what shipped.
    for (const relativePath of shippedFiles(PUBLIC_DIR) ?? []) {
        const target = join(outDir, relativePath);
        mkdirSync(dirname(target), { recursive: true });
        cpSync(join(PUBLIC_DIR, relativePath), target);
        written.push(relativePath);
    }

    return { config, written };
}

if (import.meta.url === `file://${process.argv[1]}`) {
    const outDir = join(root, process.argv[2] ?? "dist");
    const { config, written } = build(outDir);
    console.log(`built ${written.length} files → ${outDir}`);
    console.log(`  base URL     ${config.siteBaseURL}`);
    console.log(`  asset stamp  ${config.assetVersion}`);
}
