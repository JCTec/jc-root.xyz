/* A tiny Chrome DevTools Protocol client, and the Chrome it drives.
 *
 * Shared by scripts/browser-check.mjs (layout, focus, animation, the stale
 * cache) and scripts/render-cv.mjs (the CV PDFs). No package: Node 22's global
 * WebSocket and fetch are the whole transport.
 *
 * Chrome picks its own debugging port (`--remote-debugging-port=0`) and
 * writes it to DevToolsActivePort in the profile, so two runs can never
 * collide on a fixed one.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const CHROME_CANDIDATES = [
    process.env.CHROME,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
].filter(Boolean);

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The first Chrome on this machine, `CHROME` first; null when there is none. */
export function findChrome() {
    return CHROME_CANDIDATES.find((p) => existsSync(p)) ?? null;
}

export class Page {
    constructor(ws, { baseUrl = "" } = {}) {
        this.ws = ws;
        this.baseUrl = baseUrl;
        this.id = 0;
        this.pending = new Map();
        this.waiters = new Map();
        this.consoleErrors = [];
        ws.onmessage = (e) => {
            const m = JSON.parse(e.data);
            if (m.id && this.pending.has(m.id)) {
                const { resolve, reject } = this.pending.get(m.id);
                this.pending.delete(m.id);
                m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result);
                return;
            }
            if (m.method === "Log.entryAdded" && m.params.entry.level === "error") {
                this.consoleErrors.push(m.params.entry.text);
            }
            if (m.method === "Runtime.exceptionThrown") {
                const d = m.params.exceptionDetails;
                this.consoleErrors.push(d.exception?.description || d.text);
            }
            if (m.method === "Fetch.requestPaused") this.onPaused?.(m.params);
            const waiting = this.waiters.get(m.method);
            if (waiting) {
                this.waiters.delete(m.method);
                waiting.forEach((resolve) => resolve(m.params));
            }
        };
    }

    send(method, params = {}) {
        return new Promise((resolve, reject) => {
            const id = ++this.id;
            this.pending.set(id, { resolve, reject });
            this.ws.send(JSON.stringify({ id, method, params }));
        });
    }

    /** The next event named `method`; subscribe before triggering it. */
    once(method) {
        return new Promise((resolve) => {
            const list = this.waiters.get(method) ?? [];
            list.push(resolve);
            this.waiters.set(method, list);
        });
    }

    /** Evaluate in the page and return the value, surfacing page-side throws. */
    async eval(expression) {
        const r = await this.send("Runtime.evaluate", {
            expression, returnByValue: true, awaitPromise: true,
        });
        if (r.exceptionDetails) {
            throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
        }
        return r.result.value;
    }

    async load(path = "/", { settle = 2500 } = {}) {
        this.consoleErrors = [];
        await this.send("Page.navigate", { url: this.baseUrl + path });
        await sleep(settle);
    }
}

async function connect(profile, baseUrl) {
    for (let i = 0; i < 80; i++) {
        try {
            const [port] = readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n");
            const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
            const target = list.find((t) => t.type === "page");
            if (target) {
                const ws = new WebSocket(target.webSocketDebuggerUrl);
                await new Promise((r) => (ws.onopen = r));
                const page = new Page(ws, { baseUrl });
                await page.send("Page.enable");
                await page.send("Runtime.enable");
                await page.send("Log.enable");
                await page.send("Network.enable");
                return page;
            }
        } catch { /* not up yet */ }
        await sleep(250);
    }
    throw new Error("Chrome never exposed a debuggable page");
}

/**
 * Start `chrome` with `args` on a throwaway profile and connect to its page.
 * `close()` must always run: it stops Chrome and removes the profile.
 */
export async function launchChrome(chrome, { args = [], baseUrl = "" } = {}) {
    const profile = mkdtempSync(join(tmpdir(), "jc-chrome-"));
    const proc = spawn(chrome, [
        ...args, "--no-first-run",
        "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank",
    ], { stdio: "ignore" });

    let page;
    async function close() {
        try { page?.ws.close(); } catch { /* already gone */ }
        proc.kill();
        // Chrome keeps writing to its profile for a moment after SIGTERM;
        // removing it too early races that. Wait for exit, then clean up best
        // effort: a leftover temp directory must never fail the run.
        await new Promise((resolve) => {
            if (proc.exitCode !== null) return resolve();
            const done = setTimeout(resolve, 3000);
            proc.once("exit", () => { clearTimeout(done); resolve(); });
        });
        try {
            rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
        } catch { /* best effort */ }
    }

    try {
        page = await connect(profile, baseUrl);
    } catch (err) {
        await close();
        throw err;
    }
    return { page, close };
}
