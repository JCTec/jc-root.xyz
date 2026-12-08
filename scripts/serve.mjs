#!/usr/bin/env node
/* Serves a build the way the deployed site is served, for local work and for
 * browser-check.mjs.
 *
 * It is also the production origin: the deployed image runs exactly this over
 * the dist/ CI built and tested. It applies lib/cache-policy.mjs, the
 * edge headers from lib/headers.mjs and the HSTS the origin owns, so what a
 * browser sees here is what it sees through Cloudflare. A directory serves its
 * index.html, and a bare `/es` or `/fr` redirects to `/es/` or `/fr/`.
 *
 * Usage:  node scripts/serve.mjs [dir] [port]      (defaults: dist 8080)
 *
 * PORT and HOST in the environment take precedence, which is how a platform
 * hands a container its port and needs it bound to 0.0.0.0.
 * Unset, it listens on loopback only, as it always has.
 *
 * Bound to 0.0.0.0 it is a public origin, so no request may take the process
 * down: every path is decoded defensively, a redirect is built only from the
 * normalized path (never from what the client sent), and both the handler and
 * the file stream answer an error instead of throwing it. test/serve.test.mjs
 * holds each of those to a request that used to crash or redirect off-site.
 */
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { cachePolicyForPath } from "../lib/cache-policy.mjs";
import { EDGE_HEADERS, HSTS_FROM_ORIGIN } from "../lib/headers.mjs";

const TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".txt": "text/plain; charset=utf-8",
    ".xml": "application/xml; charset=utf-8",
    ".webmanifest": "application/manifest+json",
    ".pdf": "application/pdf",
    ".woff2": "font/woff2",
};

/* A decoded path carrying any of these is not a file anyone published: a
   control character (CR/LF would otherwise reach the Location header) or a
   backslash (a second path separator to some clients). */
const UNSERVABLE = /[\x00-\x1f\x7f\\]/;

/* On every response, errors included. The edge adds the same EDGE_HEADERS;
   HSTS comes from here alone (lib/headers.mjs says why). */
const HEADERS = { ...EDGE_HEADERS, "Strict-Transport-Security": HSTS_FROM_ORIGIN };

function plain(res, status, headers) {
    res.writeHead(status, { "Content-Type": TYPES[".txt"], ...headers });
    res.end(`${status}\n`);
}

function handle(dir, req, res) {
    const headers = { ...HEADERS };

    let urlPath;
    try {
        urlPath = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    } catch {
        // A malformed escape such as `%E0%A4%A`: answer it, do not die of it.
        plain(res, 400, headers);
        return;
    }
    if (UNSERVABLE.test(urlPath)) {
        plain(res, 400, headers);
        return;
    }

    // No traversal out of the served directory, however the path is spelled.
    const safe = normalize(urlPath).replace(/^(\.\.[/\\])+/, "");
    let file = join(dir, safe);

    if (existsSync(file) && statSync(file).isDirectory()) {
        if (!safe.endsWith("/")) {
            // What a static host does with a bare directory name. Built from the
            // normalized path with exactly one leading slash: the raw path could
            // be `//evil.example/../es`, which a browser reads as another host.
            const location = encodeURI(`/${safe.replace(/^\/+/, "")}/`);
            res.writeHead(301, { Location: location, ...headers });
            res.end();
            return;
        }
        file = join(file, "index.html");
    }

    if (!existsSync(file) || !statSync(file).isFile()) {
        plain(res, 404, headers);
        return;
    }

    const stream = createReadStream(file);
    stream.on("error", () => {
        // Unhandled, a read error is an `error` event nobody listens to, which
        // ends the process. Fail this one response instead.
        if (res.headersSent) res.destroy();
        else plain(res, 500, headers);
    });
    stream.once("open", () => {
        res.writeHead(200, {
            "Content-Type": TYPES[extname(file)] ?? "application/octet-stream",
            "Cache-Control": cachePolicyForPath(safe),
            ...headers,
        });
        stream.pipe(res);
    });
}

/** The site server for `dir`, not yet listening. */
export function createSiteServer(dir) {
    const root = resolve(dir);
    return createServer((req, res) => {
        try {
            handle(root, req, res);
        } catch {
            // Whatever a future change breaks, it breaks one response.
            if (res.headersSent) res.destroy();
            else plain(res, 500, { ...HEADERS });
        }
    });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const dir = resolve(process.argv[2] ?? "dist");
    const port = Number(process.env.PORT ?? process.argv[3] ?? 8080);
    const host = process.env.HOST ?? "127.0.0.1";

    createSiteServer(dir).listen(port, host, () => {
        console.log(`serving ${dir} → http://127.0.0.1:${port}  (EN)`);
        console.log(`                 http://127.0.0.1:${port}/es/  (ES)`);
        console.log(`                 http://127.0.0.1:${port}/fr/  (FR)`);
    });
}
