#!/usr/bin/env node
/* Prints a PDF's page count and whether it is tagged, in pdfinfo's format
 * ("Pages:" and "Tagged:" lines), for scripts/release.sh on a build machine
 * without poppler. The reading is lib/pdf-info.mjs.
 *
 * Usage:  node scripts/pdf-info.mjs file.pdf
 */
import { readFileSync } from "node:fs";

import { pdfInfo } from "../lib/pdf-info.mjs";

const file = process.argv[2];
if (!file) {
    console.error("usage: node scripts/pdf-info.mjs file.pdf");
    process.exit(2);
}

try {
    const { pages, tagged } = pdfInfo(readFileSync(file));
    console.log(`Pages:           ${pages}`);
    console.log(`Tagged:          ${tagged ? "yes" : "no"}`);
} catch (error) {
    console.error(`${file}: ${error.message}`);
    process.exit(1);
}
