/* scripts/serve.mjs is a public origin (the deployed image binds it to 0.0.0.0),
   so each request here is one that used to crash the process or send a
   visitor off-site. Loopback only: the suite stays hermetic.

   Paths go out through node:http with `path` set verbatim, because fetch and
   URL would normalize away exactly the spellings under test. */

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";

import { CSP_HEADER, HSTS_FROM_ORIGIN } from "../lib/headers.mjs";
import { createSiteServer } from "../scripts/serve.mjs";

let server;
let port;
let dir;

before(async () => {
    dir = mkdtempSync(join(tmpdir(), "jc-serve-test-"));
    writeFileSync(join(dir, "index.html"), "<p>en</p>");
    mkdirSync(join(dir, "es"));
    writeFileSync(join(dir, "es", "index.html"), "<p>es</p>");
    server = createSiteServer(dir);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    port = server.address().port;
});

after(async () => {
    await new Promise((resolve) => server.close(resolve));
    rmSync(dir, { recursive: true, force: true });
});

function get(path) {
    return new Promise((resolve, reject) => {
        const req = request({ host: "127.0.0.1", port, path, method: "GET" }, (res) => {
            let body = "";
            res.setEncoding("utf8");
            res.on("data", (chunk) => (body += chunk));
            res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body }));
        });
        req.on("error", reject);
        req.end();
    });
}

async function assertAlive() {
    const res = await get("/");
    assert.equal(res.status, 200, "the server stopped answering");
    assert.equal(res.body, "<p>en</p>");
}

test("A malformed percent-escape is a 400, not a crash", async () => {
    const res = await get("/%E0%A4%A");
    assert.equal(res.status, 400);
    await assertAlive();
});

test("CR/LF in the path is a 400, and reaches no header", async () => {
    const res = await get("/es%0d%0aX-Injected:%201%0d%0a%2F..%2Fes");
    assert.equal(res.status, 400);
    assert.equal(res.headers["x-injected"], undefined);
    await assertAlive();
});

test("A directory redirect never leaves the site", async () => {
    for (const path of ["/%2Fevil.example%2F..%2Fes", "//evil.example/../es", "/%2F%2Fevil.example%2F..%2F..%2Fes"]) {
        const res = await get(path);
        const location = res.headers.location ?? "";
        assert.ok(!location.startsWith("//"), `${path} redirected to ${location}`);
        assert.ok(!/^[a-z][a-z0-9+.-]*:/i.test(location), `${path} redirected to ${location}`);
    }
    await assertAlive();
});

test("A bare directory redirects to its slash form, which serves its index", async () => {
    const bare = await get("/es");
    assert.equal(bare.status, 301);
    assert.equal(bare.headers.location, "/es/");
    const slash = await get("/es/");
    assert.equal(slash.status, 200);
    assert.equal(slash.body, "<p>es</p>");
});

test("Traversal out of the served directory is a 404, however it is spelled", async () => {
    for (const path of ["/../../../../etc/passwd", "/%2e%2e%2f%2e%2e%2f%2e%2e%2fetc%2fpasswd", "/..%5c..%5cetc%5cpasswd"]) {
        const res = await get(path);
        assert.ok(res.status === 404 || res.status === 400, `${path} answered ${res.status}`);
        assert.ok(!res.body.includes("root:"), `${path} leaked a file`);
    }
});

test("Every response carries the edge policy, errors included", async () => {
    for (const path of ["/", "/es", "/missing", "/%E0%A4%A"]) {
        const res = await get(path);
        assert.equal(res.headers["content-security-policy"], CSP_HEADER, `${path} (${res.status})`);
        assert.equal(res.headers["x-content-type-options"], "nosniff", `${path} (${res.status})`);
        assert.equal(res.headers["strict-transport-security"], HSTS_FROM_ORIGIN, `${path} (${res.status})`);
    }
});
