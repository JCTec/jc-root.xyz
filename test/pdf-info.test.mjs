/* lib/pdf-info.mjs: the page count and tagging the deploy build checks the
   rendered CVs against, read without poppler. The rendered suite runs it on
   real PDFs; these pin down what it reads, and that it fails rather than
   guesses when it cannot. */

import assert from "node:assert/strict";
import { test } from "node:test";

import { pdfInfo } from "../lib/pdf-info.mjs";

/* The shape Chrome writes: a classic trailer naming the catalog, which names
   the page tree. Outlines carry a /Count too, which must not be mistaken for
   the page count. */
function pdf({ pages = 2, marked = true, outlineCount = 7 } = {}) {
    return Buffer.from([
        "%PDF-1.4",
        "1 0 obj\n<</Type /Outlines\n/Count " + outlineCount + ">>\nendobj",
        "2 0 obj\n<</Type /Pages\n/Count " + pages + "\n/Kids [4 0 R]>>\nendobj",
        "3 0 obj\n<</Type /Catalog\n/Pages 2 0 R\n/Outlines 1 0 R"
            + (marked ? "\n/MarkInfo <</Type /MarkInfo\n/Marked true>>" : "") + ">>\nendobj",
        "trailer\n<</Size 5\n/Root 3 0 R>>\nstartxref\n0\n%%EOF",
    ].join("\n"), "latin1");
}

test("Reads the page tree's count and the catalog's tagging", () => {
    assert.deepEqual(pdfInfo(pdf()), { pages: 2, tagged: true });
    assert.deepEqual(pdfInfo(pdf({ pages: 3, marked: false })), { pages: 3, tagged: false });
});

test("Fails on what it cannot read instead of guessing", () => {
    assert.throws(() => pdfInfo(Buffer.from("not a pdf")), /not a PDF/);
    assert.throws(() => pdfInfo(Buffer.from("%PDF-1.7\n1 0 obj\n<</Type /ObjStm>>\nendobj")), /object streams/);
    assert.throws(() => pdfInfo(Buffer.from("%PDF-1.4\ntrailer\n<</Size 1>>")), /no \/Root/);
});
