/* Page count and tagging of a rendered CV, read without poppler.
 *
 * The deploy build runs on a machine where nothing can be installed, so
 * poppler's pdfinfo is not there to ask. Chrome (Skia) writes a classic
 * cross-reference table and no compressed object streams, so the catalog and
 * the page tree are plain-text dictionaries: the trailer names the catalog,
 * the catalog names the page tree, and the page tree carries the count.
 *
 * Anything this cannot read throws. A check that quietly passes when it
 * cannot see the file is how a fourth page ships.
 */

/** The body of object `number`, from "N 0 obj" to "endobj"; the last copy wins, as in a reader. */
function object(text, number) {
    const bodies = [...text.matchAll(new RegExp(`(?:^|[\\r\\n ])${number} 0 obj\\s*([\\s\\S]*?)endobj`, "g"))];
    if (bodies.length === 0) throw new Error(`object ${number} is not in the file`);
    return bodies[bodies.length - 1][1];
}

/** `{ pages, tagged }` for the PDF in `bytes` (a Buffer or Uint8Array). */
export function pdfInfo(bytes) {
    const text = Buffer.from(bytes).toString("latin1");
    if (!text.startsWith("%PDF-")) throw new Error("not a PDF");
    if (/\/Type\s*\/ObjStm\b/.test(text)) throw new Error("compressed object streams are not supported");

    const roots = [...text.matchAll(/\/Root (\d+) 0 R/g)];
    if (roots.length === 0) throw new Error("no /Root in the trailer");
    const catalog = object(text, roots[roots.length - 1][1]);
    if (!/\/Type\s*\/Catalog\b/.test(catalog)) throw new Error("/Root is not a catalog");

    const tree = catalog.match(/\/Pages (\d+) 0 R/);
    if (!tree) throw new Error("the catalog names no page tree");
    const count = object(text, tree[1]).match(/\/Count (\d+)/);
    if (!count) throw new Error("the page tree has no /Count");

    return {
        pages: Number(count[1]),
        tagged: /\/MarkInfo\s*<<[^>]*\/Marked true\b/.test(catalog),
    };
}
