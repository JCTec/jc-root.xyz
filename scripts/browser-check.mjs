#!/usr/bin/env node
/* jc-root.xyz: the checks that need a real browser.
 *
 * `node --test` can assert what the build emits. It cannot compute layout,
 * run requestAnimationFrame, resolve a focus ring, or model a visitor whose
 * browser still holds yesterday's stylesheet. Everything here needs an engine.
 *
 * Usage:  node build.mjs
 *         node scripts/serve.mjs dist 8080     (in another shell)
 *         node scripts/browser-check.mjs
 *
 * Env:    BASE_URL   default http://127.0.0.1:8080
 *         CHROME     path to a Chrome/Chromium binary
 *         STALE_REF  the commit whose CSS/JS a returning visitor still holds,
 *                    default HEAD; CI passes the commit last deployed
 *
 * Requires Node 22+ (global WebSocket) and a local Chrome. Exits non-zero on
 * the first failing check, so it works as a pre-deploy gate.
 */
import { execFileSync } from "node:child_process";

import { findChrome, launchChrome, sleep } from "./cdp.mjs";

const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:8080";
const STALE_REF = process.env.STALE_REF || "HEAD";

/* One locale of each page: the layout is the same in the other two. */
const PAGES = ["/", "/experience/"];

/* ---- check harness ---------------------------------------------------- */

const results = [];
async function check(name, fn) {
    try {
        const detail = await fn();
        results.push({ name, ok: true, detail });
        console.log(`  \x1b[32m✔\x1b[0m ${name}${detail ? `  \x1b[2m${detail}\x1b[0m` : ""}`);
    } catch (err) {
        results.push({ name, ok: false, detail: err.message });
        console.log(`  \x1b[31m✘\x1b[0m ${name}\n      ${err.message}`);
    }
}
function assert(condition, message) {
    if (!condition) throw new Error(message);
}

/* ---- the page-side probes --------------------------------------------- */

/** Geometry that must hold no matter which revision of the CSS is in force. */
const STRUCTURE = `(function () {
    var canvas = document.querySelector("canvas[aria-hidden=true]");
    var hero = document.querySelector(".hero");
    var nav = document.querySelector(".site-nav");
    return {
        canvasPosition: canvas ? getComputedStyle(canvas).position : "absent",
        canvasPointerEvents: canvas ? getComputedStyle(canvas).pointerEvents : "absent",
        canvasZIndex: canvas ? getComputedStyle(canvas).zIndex : "absent",
        heroTop: hero ? Math.round(hero.getBoundingClientRect().top + scrollY) : -1,
        navTop: nav ? Math.round(nav.getBoundingClientRect().top) : -1,
        docHeight: document.documentElement.scrollHeight,
        overflowsHorizontally: document.documentElement.scrollWidth > innerWidth + 1,
        viewportHeight: innerHeight
    };
})()`;

/** Contrast of each interactive element's focus ring against the page. */
const FOCUS = `(function () {
    function channel(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    function lum(rgb) { return 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]); }
    function parse(c) { var m = c.match(/\\d+/g); return m ? m.slice(0, 3).map(Number) : [0, 0, 0]; }
    function ratio(a, b) {
        var l1 = lum(a), l2 = lum(b), hi = Math.max(l1, l2), lo = Math.min(l1, l2);
        return (hi + 0.05) / (lo + 0.05);
    }
    var bg = parse(getComputedStyle(document.body).backgroundColor);
    var seen = [], worst = null;
    document.querySelectorAll("a[href], button, summary, input:not([type=hidden]), textarea, select").forEach(function (el) {
        if (el.offsetParent === null && el.className !== "skip-link") return;
        el.focus();
        var s = getComputedStyle(el);
        var visible = s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0;
        var contrast = visible ? ratio(parse(s.outlineColor), bg) : 0;
        seen.push({ el: el.tagName.toLowerCase() + "." + (el.className || "").split(" ")[0], visible: visible, contrast: contrast });
        if (!worst || contrast < worst.contrast) worst = seen[seen.length - 1];
        el.blur();
    });
    return { count: seen.length, worst: worst, allVisible: seen.every(function (s) { return s.visible; }) };
})()`;

/** Count frame callbacks the page schedules over a window. */
const countFrames = (ms) => `(function () {
    var n = 0, original = window.requestAnimationFrame;
    window.requestAnimationFrame = function (cb) { n++; return original.call(window, cb); };
    return new Promise(function (resolve) {
        setTimeout(function () { window.requestAnimationFrame = original; resolve(n); }, ${ms});
    });
})()`;

/** Hash of the canvas pixels, to tell a still frame from an animating one. */
const CANVAS_HASH = `(function () {
    var c = document.querySelector("canvas[aria-hidden=true]");
    if (!c) return 0;
    var d = c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data;
    var h = 0;
    for (var i = 3; i < d.length; i += 4) if (d[i]) h = (h * 31 + d[i] + i) >>> 0;
    return h;
})()`;

/* ---- main -------------------------------------------------------------- */

const chrome = findChrome();
if (!chrome) {
    console.error("No Chrome found. Set CHROME=/path/to/chrome");
    process.exit(2);
}
try {
    await fetch(BASE_URL, { signal: AbortSignal.timeout(3000) });
} catch {
    console.error(`No server at ${BASE_URL}. Start it with: node scripts/serve.mjs dist 8080`);
    process.exit(2);
}

const { page, close } = await launchChrome(chrome, {
    args: ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--window-size=1440,900"],
    baseUrl: BASE_URL,
});

try {
    await page.send("Emulation.setDeviceMetricsOverride", {
        width: 1440, height: 900, deviceScaleFactor: 1, mobile: false,
    });

    console.log(`\nbrowser-check → ${BASE_URL}\n`);

    /* Fresh load: the state a first-time visitor gets. */
    await page.send("Network.setCacheDisabled", { cacheDisabled: true });
    for (const path of PAGES) {
        await page.load(path);

        await check(`${path} loads with no console errors or CSP violations`, () => {
            assert(page.consoleErrors.length === 0, page.consoleErrors.join(" | "));
        });

        const fresh = await page.eval(STRUCTURE);
        await check(`${path}: decorative canvas is out of flow, inert and behind content`, () => {
            assert(fresh.canvasPosition === "fixed", `position is ${fresh.canvasPosition}`);
            assert(fresh.canvasPointerEvents === "none", `pointer-events is ${fresh.canvasPointerEvents}`);
            assert(Number(fresh.canvasZIndex) < 0, `z-index is ${fresh.canvasZIndex}`);
            assert(!fresh.overflowsHorizontally, "page scrolls horizontally");
            assert(fresh.navTop === 0, `nav is ${fresh.navTop}px from the top`);
        });
    }

    /* The check this suite exists for.
     *
     * Markup is served no-cache; CSS and JS are cached for a day under a
     * ?v=ASSET_VERSION that only CI ever changes. A returning visitor can
     * therefore run today's markup against yesterday's assets. Replay that
     * combination: serve STALE_REF's CSS/JS (the last commit, by default)
     * with the working-tree markup and require the page to still be
     * structurally sound.
     */
    const previous = {};
    for (const path of ["site/public/css/site.css", "site/public/js/app.js"]) {
        try {
            previous[path.split("/").pop()] = execFileSync("git", ["show", `${STALE_REF}:${path}`],
                { stdio: ["ignore", "pipe", "ignore"] });
        } catch { /* new file, nothing cached to go stale */ }
    }
    page.onPaused = async ({ requestId, request }) => {
        const name = request.url.split("?")[0].split("/").pop();
        if (previous[name]) {
            await page.send("Fetch.fulfillRequest", {
                requestId, responseCode: 200,
                responseHeaders: [{ name: "Content-Type", value: name.endsWith(".css") ? "text/css" : "application/javascript" }],
                body: previous[name].toString("base64"),
            });
        } else {
            await page.send("Fetch.continueRequest", { requestId });
        }
    };
    await page.send("Fetch.enable", { patterns: [{ urlPattern: "*/css/*" }, { urlPattern: "*/js/*" }] });
    for (const path of PAGES) {
        await page.load(path);
        const stale = await page.eval(STRUCTURE);

        await check(`${path} survives a returning visitor's stale CSS/JS (today's markup, ${STALE_REF}'s assets)`, () => {
            assert(stale.canvasPosition === "fixed",
                `canvas fell into normal flow (position: ${stale.canvasPosition}); its layout depends on a separately cached file`);
            assert(stale.canvasPointerEvents === "none", `canvas became interactive (${stale.canvasPointerEvents})`);
            assert(stale.heroTop < stale.viewportHeight,
                `hero pushed to ${stale.heroTop}px, below the fold; something new is taking up layout space`);
            assert(!stale.overflowsHorizontally, "page scrolls horizontally with stale assets");
            return `hero at ${stale.heroTop}px, doc ${stale.docHeight}px`;
        });
    }
    await page.send("Fetch.disable");
    page.onPaused = null;

    /* Focus visibility. */
    await page.send("Network.setCacheDisabled", { cacheDisabled: true });
    for (const path of PAGES) {
        await page.load(path);
        await page.send("Page.bringToFront");
        const focus = await page.eval(FOCUS);
        await check(`${path}: every interactive element has a focus ring at 3:1 or better`, () => {
            assert(focus.count > 5, `only found ${focus.count} interactive elements`);
            assert(focus.allVisible, `${focus.worst.el} has no visible focus ring`);
            assert(focus.worst.contrast >= 3,
                `${focus.worst.el} ring is ${focus.worst.contrast.toFixed(2)}:1, WCAG 2.4.11 wants 3:1`);
            return `${focus.count} elements, worst ${focus.worst.contrast.toFixed(2)}:1`;
        });
    }

    /* The animation must yield the CPU when nothing is watching. */
    await check("animation stops while the tab is hidden", async () => {
        await page.eval(`window.__vs = "visible";
            Object.defineProperty(document, "visibilityState", { configurable: true, get: function () { return window.__vs } });
            window.__vs = "hidden"; document.dispatchEvent(new Event("visibilitychange")); "ok"`);
        await sleep(400);
        const frames = await page.eval(countFrames(1200));
        assert(frames === 0, `${frames} frame callbacks scheduled while hidden`);
        await page.eval(`window.__vs = "visible"; document.dispatchEvent(new Event("visibilitychange")); "ok"`);
        await sleep(800);
        const a = await page.eval(CANVAS_HASH);
        await sleep(900);
        assert(a !== (await page.eval(CANVAS_HASH)), "animation did not resume when the tab became visible");
    });

    /* prefers-reduced-motion must be a still frame, not a slow one. */
    await check("prefers-reduced-motion renders one static frame and schedules no animation", async () => {
        await page.send("Emulation.setEmulatedMedia", {
            features: [{ name: "prefers-reduced-motion", value: "reduce" }],
        });
        await page.load("/", { settle: 3000 });
        const first = await page.eval(CANVAS_HASH);
        const frames = await page.eval(countFrames(1500));
        const second = await page.eval(CANVAS_HASH);
        assert(first === second, "canvas changed between samples; it is still animating");
        assert(frames === 0, `${frames} frame callbacks scheduled under reduced motion`);
        await page.send("Emulation.setEmulatedMedia", { features: [] });
    });

    /* Canvas bitmap must track the viewport across resizes, DPR capped. */
    await check("canvas bitmap tracks the viewport across resizes", async () => {
        await page.load("/");
        const seen = [];
        for (const [width, height, dsf] of [[900, 700, 1], [1920, 1080, 2], [390, 844, 3]]) {
            await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: dsf, mobile: false });
            await sleep(1200);
            const box = await page.eval(`(function () {
                var c = document.querySelector("canvas[aria-hidden=true]");
                var r = c.getBoundingClientRect();
                var capped = Math.min(devicePixelRatio, 2);
                return { ok: c.width === Math.round(innerWidth * capped) && c.height === Math.round(innerHeight * capped)
                              && Math.round(r.width) === innerWidth && Math.round(r.height) === innerHeight,
                         got: c.width + "x" + c.height, want: Math.round(innerWidth * capped) + "x" + Math.round(innerHeight * capped) };
            })()`);
            assert(box.ok, `at ${width}x${height}@${dsf}x bitmap is ${box.got}, expected ${box.want}`);
            seen.push(`${width}x${height}@${dsf}x`);
        }
        await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
        return seen.join(", ");
    });

    /* The shelf: a click swaps the panel in place, an address opens on its
       project, and a link to a section that moved lands on Experience. */
    await check("the shelf shows the chosen project, by click and by address", async () => {
        const shown = `[...document.querySelectorAll(".shelf-panel")]
            .filter((panel) => getComputedStyle(panel).display !== "none").map((panel) => panel.id).join()`;
        await page.load("/");
        const slugs = await page.eval(`[...document.querySelectorAll(".shelf-app")].map((icon) => icon.hash.slice(1))`);
        assert(await page.eval(shown) === slugs[0], "the first project is not shown first");
        for (const slug of slugs) {
            await page.eval(`document.querySelector('.shelf-app[href="#${slug}"]').click()`);
            const now = await page.eval(`${shown} + " " + document.querySelector(".shelf-app[aria-current]").hash + " " + location.hash`);
            assert(now === `${slug} #${slug} #${slug}`, `choosing ${slug} gave "${now}"`);
        }
        for (const [from, to] of [["/#moodflow", "/#moodflow"], ["/es/#skills", "/es/experience/#skills"]]) {
            await page.load("/legal/");
            await page.load(from);
            const at = await page.eval("location.pathname + location.hash");
            assert(at === to, `${from} opened ${at}`);
        }
        await page.load("/legal/");
        await page.load("/#moodflow");
        assert(await page.eval(shown) === "moodflow", "/#moodflow did not open on MoodFlow");
        return `${slugs.length} projects`;
    });

    /* Safari repaints only a link's own box when it is hovered, and cuts a
       ring drawn outside it. Chrome does not, so what is checked is the rule:
       the ring is inside the link, around the icon, and nothing else is drawn. */
    await check("an icon's ring stays inside its link, where Safari repaints it", async () => {
        for (const width of [1440, 768, 390, 320]) {
            await page.send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: width < 700 });
            await page.load("/", { settle: 400 });
            const rings = await page.eval(`[...document.querySelectorAll(".shelf-app")].map((link) => {
                const box = link.getBoundingClientRect();
                const icon = link.querySelector("img").getBoundingClientRect();
                const ring = getComputedStyle(link, "::before");
                return { slug: link.hash, room: Math.min(icon.left - box.left, box.right - icon.right, icon.top - box.top),
                    extra: parseFloat(ring.width) - icon.width, tall: parseFloat(ring.height) - icon.height,
                    outline: getComputedStyle(link.querySelector("img")).outlineStyle };
            })`);
            for (const { slug, room, extra, tall, outline } of rings) {
                const near = (value) => Math.abs(value - 12) < 0.6;
                assert(room >= 5.9 && near(extra) && near(tall) && outline === "none",
                    `${slug} at ${width}px: room ${room}, ring ${extra} by ${tall} larger, outline ${outline}`);
            }
        }
        await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    });

    /* Choosing a project may scroll its picture into view, but only by whole
       rows: no icon is left cut in half under the bar, the chosen one least of
       all. Beside the icons the page does not move. */
    await check("choosing a project never leaves an icon cut under the bar", async () => {
        for (const [width, height] of [[1440, 900], [1280, 620], [768, 1024], [390, 844], [390, 664], [320, 568]]) {
            await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 700 });
            await page.load("/", { settle: 600 });
            const count = await page.eval(`document.querySelectorAll(".shelf-app").length`);
            for (let i = 0; i < count; i += 1) {
                const seen = await page.eval(`(function () {
                    scrollTo(0, 0);
                    const links = [...document.querySelectorAll(".shelf-app")];
                    const link = links[${i}];
                    /* As a visitor would: scroll to the icon, then choose it. */
                    link.scrollIntoView({ block: "nearest" });
                    const before = scrollY;
                    link.click();
                    const bar = document.querySelector(".site-nav").getBoundingClientRect().bottom;
                    const cut = links.filter((l) => {
                        const box = l.querySelector("img").getBoundingClientRect();
                        return box.top - 6 < bar && box.bottom > bar;
                    });
                    const shot = document.querySelector(".shelf-panel.is-on .shelf-shot").getBoundingClientRect();
                    const list = document.querySelector(".shelf-icons").getBoundingClientRect();
                    return { moved: scrollY - before, cut: cut.map((l) => l.hash), beside: shot.top < list.bottom, chosen: link.getBoundingClientRect().top - bar };
                })()`);
                const where = `icon ${i + 1} at ${width}x${height}`;
                assert(!seen.beside || seen.moved === 0, `${where} moved the page ${seen.moved}px`);
                assert(!seen.moved || !seen.cut.length, `${where} cut ${seen.cut.join(", ")}`);
                assert(!seen.moved || seen.chosen >= 6, `${where} is ${seen.chosen}px under the bar`);
            }
        }
        await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    });

    await check("nothing scrolls sideways on a 320px phone, or at 150% text on a 390px one", async () => {
        for (const [width, size] of [[320, null], [390, "150"]]) {
            await page.send("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 1, mobile: true });
            for (const path of PAGES) {
                await page.load(path, { settle: 600 });
                /* Measured element by element: the page clips its overflow, so
                   its scroll width alone would hide a layout that runs off. */
                const wide = await page.eval(`(function () {
                    ${size ? `document.documentElement.setAttribute("data-size", "${size}");` : ""}
                    return [...document.querySelectorAll("main *, nav *, footer *")]
                        .filter((el) => el.checkVisibility() && !el.closest(".visually-hidden"))
                        .filter((el) => el.getBoundingClientRect().right > innerWidth + 1)
                        .map((el) => el.tagName.toLowerCase() + "." + (el.getAttribute("class") || "")).slice(0, 3).join(", ");
                })()`);
                assert(!wide, `${path} at ${width}px${size ? ` and ${size}%` : ""}: ${wide}`);
            }
        }
        await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    });

    /* The contact section is the address, and on a phone it must wrap rather
       than push the page sideways. */
    await check("the contact address is linked and fits a phone", async () => {
        await page.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
        await page.load("/");
        const mail = await page.eval(`(function () {
            var a = document.querySelector("#contact a[href^='mailto:']");
            if (!a) return null;
            var r = a.getBoundingClientRect();
            return { href: a.getAttribute("href"), text: a.textContent.trim(), right: r.right, width: innerWidth,
                     overflows: document.documentElement.scrollWidth > innerWidth + 1 };
        })()`);
        await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
        assert(mail, "no mailto link in the contact section");
        assert(mail.href === "mailto:" + mail.text, `the link (${mail.href}) and its text (${mail.text}) disagree`);
        assert(mail.right <= mail.width, "the address runs off the side of a phone");
        assert(!mail.overflows, "the page scrolls horizontally on a phone");
        return mail.text;
    });

} finally {
    await close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed\n`);
process.exit(failed.length ? 1 : 0);
