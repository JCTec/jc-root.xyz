/* jc-root.xyz: progressive enhancement only.
   Layout and content never depend on this file: without it the shelf's icons
   are plain links and `:target` shows the panel. With it, choosing an icon
   swaps the panel in place. No user-visible strings live in JS. */
(function () {
    "use strict";

    var shelf = document.querySelector(".shelf");
    if (!shelf) {
        return;
    }

    /* Links from when the site was one page, such as /#experience: those
       sections live on the Experience page now, under the same names. */
    var MOVED = ["about", "experience", "education", "credentials", "events", "languages", "skills"];
    var hash = window.location.hash.slice(1);
    var experience = document.querySelector(".nav-links a[href$='experience/']");
    if (experience && MOVED.indexOf(hash) !== -1) {
        window.location.replace(experience.getAttribute("href") + "#" + hash);
        return;
    }

    var links = Array.prototype.slice.call(shelf.querySelectorAll(".shelf-app"));
    var panels = Array.prototype.slice.call(shelf.querySelectorAll(".shelf-panel"));

    function slugOf(link) {
        return link.getAttribute("href").slice(1);
    }

    /* False, changing nothing, for an address that names no project. */
    function select(slug) {
        if (!panels.some(function (panel) { return panel.id === slug; })) {
            return false;
        }
        panels.forEach(function (panel) {
            panel.classList.toggle("is-on", panel.id === slug);
        });
        links.forEach(function (link) {
            if (slugOf(link) === slug) {
                link.setAttribute("aria-current", "true");
            } else {
                link.removeAttribute("aria-current");
            }
        });
        return true;
    }

    /* On a phone the picture sits under the icons. Bring it up just far enough
       to be seen whole, but always by full rows and never past the chosen one:
       stopping anywhere else cuts icons in half under the sticky bar. Beside
       the icons there is nothing to do, and the page must not move. */
    function reveal(link) {
        var shot = document.getElementById(slugOf(link)).querySelector(".shelf-shot").getBoundingClientRect();
        var list = shelf.querySelector(".shelf-icons").getBoundingClientRect();
        var hidden = shot.bottom + 12 - window.innerHeight;
        if (shot.top < list.bottom || hidden <= 0) {
            return;
        }
        var chosen = link.getBoundingClientRect().top;
        var clear = document.querySelector(".site-nav").getBoundingClientRect().bottom + 12;
        var by = 0;
        links.some(function (other) {
            var top = other.getBoundingClientRect().top;
            if (top > chosen + 1) {
                return true;
            }
            by = Math.max(by, top - clear);
            return by >= hidden;
        });
        window.scrollBy(0, by);
    }

    shelf.classList.add("is-live");
    if (!select(hash)) {
        select(slugOf(links[0]));
    }

    shelf.addEventListener("click", function (event) {
        var link = event.target.closest(".shelf-app");
        if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
            return;
        }
        event.preventDefault();
        var slug = slugOf(link);
        select(slug);
        window.history.replaceState(null, "", "#" + slug);
        reveal(link);
    });

    window.addEventListener("hashchange", function () {
        select(window.location.hash.slice(1));
    });

    /* Once the page has loaded, fetch the other pictures so a tap is instant. */
    window.addEventListener("load", function () {
        panels.forEach(function (panel) {
            panel.querySelector("img").loading = "eager";
        });
    });
})();
