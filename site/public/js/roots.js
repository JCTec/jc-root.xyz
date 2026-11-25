/* jc-root.xyz: ambient root filaments.
   Decoration only: pale threads drift in from the viewport edges, fork once or
   twice, and fade out again. Nothing in the layout or content depends on this
   file, and the canvas is inert (pointer-events: none, aria-hidden).
   The loop stops while the tab is hidden, and prefers-reduced-motion gets a
   single static frame instead of an animation. */
(function () {
    "use strict";

    var canvas = document.querySelector(".roots-canvas");
    if (!canvas || typeof canvas.getContext !== "function") {
        return;
    }
    var ctx = canvas.getContext("2d");
    if (!ctx) {
        return;
    }

    /* Tuning. White, and bright enough to notice in the margins. Behind the
       text, COLUMN_MASK brings the brightest root down to 0.176, where the
       faintest text color (--jc-faint) still has 4.6:1 against it. Raise
       BASE_ALPHA and COLUMN_MASK has to rise with it. */
    var STROKE = "255, 255, 255";
    var BASE_ALPHA = 0.32;
    var GEN_FALLOFF = 0.075;
    var MIN_ALPHA = 0.096;
    var PULL = 0.03;           /* how firmly a root keeps to its aim point */
    var SIZE = 1.05;           /* scales both thickness and reach */
    var MAX_FILAMENTS = 120;
    var MAX_DPR = 2;
    var STEP_MS = 1000 / 30;   /* growth is wall-clock paced, not frame paced */
    var MAX_STEPS_PER_FRAME = 4;
    var FADE_IN_STEPS = 34;
    var DECAY_STEPS = 80;
    var EDGE_PAD = 40;
    var COLUMN = 768;          /* .page-col max-width plus its inline padding */
    var COLUMN_MASK = 0.45;    /* share of alpha removed behind the text */
    var MASK_RAMP = 90;        /* px of margin over which that fades in */
    var SPAWN_REF_AREA = 1440 * 900;

    var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    var filaments = [];
    var columnMask = null;
    var W = 0;
    var H = 0;
    var dpr = 1;
    var rafId = 0;
    var lastTime = 0;
    var accumulator = 0;
    var nextSpawnAt = 0;
    var staticFrame = false;
    var resizePending = false;
    var spawnScale = 1;

    /* Cheap LCG. Statistical quality is irrelevant for drifting lines; not
       allocating and not calling into crypto every step is not. */
    var seed = Date.now() % 233280;
    function rand() {
        seed = (seed * 9301 + 49297) % 233280;
        return seed / 233280;
    }

    /* ---- geometry ---------------------------------------------------- */

    function applySize() {
        dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
        W = window.innerWidth;
        H = window.innerHeight;
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        /* Resizing the bitmap resets all context state, so re-apply it here. */
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        /* Spawning is wall-clock paced, so without this a phone would get the
           same number of filaments as a desktop in a third of the area. */
        spawnScale = Math.max(0.75, Math.min(2.5, Math.sqrt(SPAWN_REF_AREA / Math.max(W * H, 1))));
        buildMask();
    }

    /* Quiet the filaments evenly behind the centred text column and leave them
       at full strength in the open margins. Where the viewport is narrow
       enough that the column *is* the page, the whole field is damped. */
    function buildMask() {
        var margin = (W - COLUMN) / 2;
        var scrim = "rgba(0, 0, 0, " + COLUMN_MASK + ")";
        if (margin < MASK_RAMP) {
            columnMask = scrim;
            return;
        }
        var edge = margin / W;
        var open = (margin - MASK_RAMP) / W;
        var gradient = ctx.createLinearGradient(0, 0, W, 0);
        gradient.addColorStop(0, "rgba(0, 0, 0, 0)");
        gradient.addColorStop(open, "rgba(0, 0, 0, 0)");
        gradient.addColorStop(edge, scrim);
        gradient.addColorStop(1 - edge, scrim);
        gradient.addColorStop(1 - open, "rgba(0, 0, 0, 0)");
        gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
        columnMask = gradient;
    }

    /* ---- filaments --------------------------------------------------- */

    /* Forks have no aim point and wander freely. */
    function spawn(gen, x, y, heading, energy, width, aim) {
        if (filaments.length >= MAX_FILAMENTS) {
            return;
        }
        filaments.push({
            xs: [x],
            ys: [y],
            x: x,
            y: y,
            heading: heading,
            aim: aim || null,
            seedA: rand() * 10,
            seedB: rand() * 10,
            stepLen: (1.6 + rand() * 0.7) * SIZE,
            energy: energy,
            steps: 0,
            gen: gen,
            width: width,
            growing: true,
            decay: 0,
            forkAt: 45 + rand() * 90,
            forked: false
        });
    }

    function spawnFromEdge() {
        var edge = Math.floor(rand() * 4);
        var inset = 6;
        var x;
        var y;
        if (edge === 0) {
            x = -inset; y = rand() * H;
        } else if (edge === 1) {
            x = W + inset; y = rand() * H;
        } else if (edge === 2) {
            x = rand() * W; y = -inset;
        } else {
            x = rand() * W; y = H + inset;
        }
        /* Head into the middle of the page, each to its own point there, so
           the roots cross the content without meeting at a common centre. */
        var aim = { x: W * (0.3 + rand() * 0.4), y: H * (0.2 + rand() * 0.6) };
        var heading = Math.atan2(aim.y - y, aim.x - x);
        spawn(0, x, y, heading, 180 + rand() * 160, (1 + rand() * 0.6) * SIZE, aim);
    }

    function advance(f) {
        if (!f.growing) {
            f.decay++;
            return;
        }
        if (f.steps >= f.energy) {
            f.growing = false;
            return;
        }

        /* Two slow sines of different periods: organic wander, no cycle the
           eye can lock onto. */
        var drift = Math.sin(f.steps * 0.045 + f.seedA) * 0.5 +
                    Math.sin(f.steps * 0.017 + f.seedB) * 0.5;
        f.heading += drift * 0.05;
        if (f.aim) {
            var dx = f.aim.x - f.x;
            var dy = f.aim.y - f.y;
            if (dx * dx + dy * dy < 60 * 60) {
                f.aim = null;   /* arrived: wander on from here */
            } else {
                f.heading += Math.sin(Math.atan2(dy, dx) - f.heading) * PULL;
            }
        }
        f.x += Math.cos(f.heading) * f.stepLen;
        f.y += Math.sin(f.heading) * f.stepLen;
        f.xs.push(f.x);
        f.ys.push(f.y);
        f.steps++;

        if (!f.forked && f.gen < 3 && f.steps >= f.forkAt && f.energy - f.steps > 40) {
            f.forked = true;
            var side = rand() < 0.5 ? -1 : 1;
            spawn(
                f.gen + 1,
                f.x,
                f.y,
                f.heading + side * (0.3 + rand() * 0.35),
                (f.energy - f.steps) * 0.75,
                f.width * 0.62
            );
        }

        if (f.x < -EDGE_PAD || f.x > W + EDGE_PAD || f.y < -EDGE_PAD || f.y > H + EDGE_PAD) {
            f.growing = false;
        }
    }

    function step() {
        /* Snapshot the length so forks born this step wait for the next one. */
        var n = filaments.length;
        var i;
        for (i = 0; i < n; i++) {
            advance(filaments[i]);
        }
        var kept = [];
        for (i = 0; i < filaments.length; i++) {
            if (filaments[i].growing || filaments[i].decay < DECAY_STEPS) {
                kept.push(filaments[i]);
            }
        }
        /* Hard ceiling on top of the natural life cycle, so a page left open
           for hours can never accumulate filaments without bound. */
        if (kept.length > MAX_FILAMENTS) {
            kept = kept.slice(kept.length - MAX_FILAMENTS);
        }
        filaments = kept;
    }

    /* ---- drawing ----------------------------------------------------- */

    function alphaFor(f) {
        var a = BASE_ALPHA - f.gen * GEN_FALLOFF;
        if (a < MIN_ALPHA) {
            a = MIN_ALPHA;
        }
        if (staticFrame) {
            return a;
        }
        if (f.steps < FADE_IN_STEPS) {
            a *= f.steps / FADE_IN_STEPS;
        }
        if (!f.growing) {
            a *= 1 - f.decay / DECAY_STEPS;
        }
        return a > 0 ? a : 0;
    }

    function draw() {
        ctx.clearRect(0, 0, W, H);
        for (var i = 0; i < filaments.length; i++) {
            var f = filaments[i];
            if (f.xs.length < 2) {
                continue;
            }
            var a = alphaFor(f);
            if (a <= 0.004) {
                continue;
            }
            ctx.beginPath();
            ctx.moveTo(f.xs[0], f.ys[0]);
            for (var j = 1; j < f.xs.length; j++) {
                ctx.lineTo(f.xs[j], f.ys[j]);
            }
            ctx.strokeStyle = "rgba(" + STROKE + ", " + a.toFixed(3) + ")";
            ctx.lineWidth = f.width;
            ctx.stroke();
        }
        if (columnMask) {
            ctx.globalCompositeOperation = "destination-out";
            ctx.fillStyle = columnMask;
            ctx.fillRect(0, 0, W, H);
            ctx.globalCompositeOperation = "source-over";
        }
    }

    /* ---- loop -------------------------------------------------------- */

    function frame(now) {
        rafId = 0;
        if (lastTime === 0) {
            lastTime = now;
            nextSpawnAt = now + 240;
        }
        var dt = now - lastTime;
        lastTime = now;
        accumulator += dt;

        var steps = Math.floor(accumulator / STEP_MS);
        if (steps > MAX_STEPS_PER_FRAME) {
            /* A long stall (throttled tab, blocked main thread) must not be
               replayed at speed; drop the backlog instead of banking it. */
            steps = MAX_STEPS_PER_FRAME;
            accumulator = 0;
        } else {
            accumulator -= steps * STEP_MS;
        }

        while (steps > 0) {
            step();
            steps--;
        }
        if (now >= nextSpawnAt) {
            spawnFromEdge();
            nextSpawnAt = now + (520 + rand() * 900) * spawnScale;
        }

        draw();
        schedule();
    }

    function schedule() {
        if (rafId === 0 && !staticFrame && document.visibilityState === "visible") {
            rafId = window.requestAnimationFrame(frame);
        }
    }

    function stop() {
        if (rafId !== 0) {
            window.cancelAnimationFrame(rafId);
            rafId = 0;
        }
    }

    /* Grow a scene without animating it, then paint it once. */
    function renderStatic() {
        filaments = [];
        for (var i = 0; i < 9; i++) {
            spawnFromEdge();
        }
        for (var s = 0; s < 150; s++) {
            step();
        }
        draw();
    }

    function start() {
        applySize();
        staticFrame = reduceMotion.matches;
        if (staticFrame) {
            stop();
            renderStatic();
            return;
        }
        filaments = [];
        lastTime = 0;
        accumulator = 0;
        nextSpawnAt = 0;
        schedule();
    }

    /* ---- wiring ------------------------------------------------------ */

    document.addEventListener("visibilitychange", function () {
        if (document.visibilityState === "visible") {
            lastTime = 0;   /* resync the clock so nothing fast-forwards */
            schedule();
        } else {
            stop();
        }
    });

    /* Coalesced to one resize per frame: reallocating the bitmap is the
       expensive part, and dragging a window edge fires far more often. */
    window.addEventListener("resize", function () {
        if (resizePending) {
            return;
        }
        resizePending = true;
        window.requestAnimationFrame(function () {
            resizePending = false;
            if (window.innerWidth === W && window.innerHeight === H) {
                return;
            }
            applySize();
            if (staticFrame) {
                renderStatic();
            }
            /* Live filaments keep their CSS-pixel coordinates, so the next
               frame simply redraws them against the new bounds; nothing is
               stretched, and off-screen ones age out on their own. */
        });
    });

    if (typeof reduceMotion.addEventListener === "function") {
        reduceMotion.addEventListener("change", start);
    }

    start();
})();
