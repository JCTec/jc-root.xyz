# jc-root.xyz

Personal site of Juan Carlos Estévez Rodríguez. **Static · plain Node build ·
self-hosted Bootstrap · no framework · no dependencies · no database.**

Generated once by `build.mjs` and served from Heroku behind Cloudflare (see
[Deploy](#deploy); it was GitHub Pages until November 2026).
It was a Vapor application until it wasn't: nothing about it was ever dynamic
(no database, no session, no input that reaches the origin), so the render moved
from request time to build time and the server went away. The Swift original is
still in this repository's history (`git log -- JCRoot/`) through the commit
that removed it.

| Tree | What it is |
|---|---|
| `build.mjs` | The whole build. Reads `site/`, writes `dist/`. |
| `lib/` | One module per thing the server used to do at request time. |
| `site/strings/` | All UI copy, one Apple `.strings` file per locale (EN, ES, FR). |
| `site/public/` | Everything served as-is: CSS, JS, icons, vendored Bootstrap, `llms.txt`. |
| `scripts/` | A static server that matches production, and the browser checks. |
| `test/` | `node --test`. Invariants, not line coverage. |
| `docs/Design.pdf` | The site's first, one-page design. |

## The pages

Two, each in English, Spanish and French:

| Page | Address | What it holds |
|---|---|---|
| Home | `/`, `/es/`, `/fr/` | The name, the shelf (10 apps as icons, the chosen one large beside them), the open source list and contact |
| Experience | `/experience/`, `/es/experience/`, `/fr/experience/` | Work history, education, languages, credentials, events, skills and About |

`home` and `experience` in `lib/templates.mjs` render them; the bar, the
contact section and the footer are shared. The shelf's icons are links to their
panels, so it works with no script (`:target`) and a project has an address
(`/#mythlog`); `site/public/js/app.js` swaps panels in place, and sends links from
when the site was one page (`/#skills`) on to Experience.

The projects are in `lib/projects.mjs`: `shelfApps` (the apps, out or coming
soon) and `openSource` (public code with no store page, a list under the shelf)
for the home page, and `projectCards` for the CV. They share copy codes, not
layout, and `test/cv.test.mjs` names the few projects that are on the home page
and not the CV, or the other way round. A shelf app with no links shows "Coming
soon".

## Conventions

- **No dependencies, of any kind.** No `node_modules`, no lockfile, no build
  toolchain: `node build.mjs` and nothing else. Bootstrap is vendored into
  `site/public/vendor/bootstrap/` (minified files only, never a CDN). The CSP
  is `default-src 'self'` and would block anything else.
- **No literal UI copy in code or templates.** All copy lives in
  `site/strings/<locale>.strings` as `"code" = "value";` pairs; code and
  templates reference codes only. `en.strings` is the source of truth for the
  key set and every other locale must match it exactly (enforced by the test
  suite, in both directions): a code nothing references fails the build just
  as loudly as a reference to a code nothing defines.
- **Locale is the route.** `/` is English, `/es/` is Spanish, `/fr/` is
  French. No cookies, no `Accept-Language` sniffing; every page stays
  crawlable and cacheable, with canonical + hreflang metadata and every URL in
  the sitemap. Adding a locale is one entry in `LOCALES` (`lib/strings.mjs`)
  plus its `.strings` file; the hreflang links, language toggle and sitemap
  are all generated from that list.
- **Everything is escaped at the point of interpolation.** Leaf escaped `#()`
  automatically; a JavaScript template literal escapes nothing, so `lib/html.mjs`
  carries that obligation and `test/escaping.test.mjs` refuses a bare `${}` in
  the template. The single raw slot on the page is the JSON-LD block, and it is
  safe only because `lib/structured-data.mjs` escaped it first.
- **The test suite is hermetic** (no network, no credentials) and asserts
  invariants: locale parity, template/key integrity, the markup the build emits
  (every referenced asset is in the output, long-cached assets carry `?v=`, no
  inline `<script>` the CSP would block), and the discovery surfaces.
- **Assets and markup are cached apart, so they can disagree.** A returning
  visitor can run today's markup against an older stylesheet. Anything that
  decides whether an element takes up layout space has to travel *with the
  markup*, inline, or it will strand that element in normal flow.

## Building and running

```sh
node build.mjs                    # → dist/
node build-cv.mjs                 # → dist-cv/*.html, one per locale  (see "The CV" below)
node --test test/*.test.mjs
node scripts/serve.mjs dist 8080  # http://127.0.0.1:8080  ·  .../es/  ·  .../fr/
```

`scripts/serve.mjs` is not just a convenience: it is the production origin, the
process the deployed image runs. It applies the same cache policy and the same
security headers the edge applies, plus HSTS, a directory serves its
`index.html`, and a bare `/es` redirects to `/es/`. What a browser sees there is
what it sees in production.

The shelf's images are committed in `site/public/icons/projects/`, two per
project, named after its slug in `lib/projects.mjs`: `<slug>.webp`, the picture
(2400 × 1500), and `<slug>-icon.webp` (512 × 512). The build ships what is there,
and the suite checks the sizes: a picture is twice its widest place on the page,
so make it from a source at least that sharp, never by enlarging one.

## Testing

Three layers, split by what each can actually see. CI runs the first on every
push and PR, and the second whenever it prints the CVs (see "The CV" below).
The third needs a Chrome and a running server, and runs by hand before a
deploy.

**`node --test test/*.test.mjs`**: hermetic, fast, runs in CI on every push.
Invariants of the build and of the markup it emits.

**`node --test test/rendered/*.test.mjs`**: the rendered CVs, which the
hermetic suite cannot see. Needs the PDFs in `dist-cv/` (`scripts/render-cv.mjs`),
read by `lib/pdf-info.mjs` (no poppler); `scripts/release.sh` runs it right after
rendering them.
Each locale's CV must be two or three pages.

**`node scripts/browser-check.mjs`**: needs a running server and a Chrome.
Run it before a deploy. It checks what only an engine can compute: layout,
focus-ring contrast, `requestAnimationFrame` behaviour, the contact address on a
phone, and **the returning visitor**: today's markup rendered against the CSS/JS
of `STALE_REF` (default `HEAD`; set it to the commit currently deployed), which
is the combination a stale cache actually produces.

```sh
node build.mjs
node scripts/serve.mjs dist 8080 &
node scripts/browser-check.mjs
```

## Configuration (environment, at build time)

| Var | Default | Purpose |
|---|---|---|
| `CANONICAL_HOST` | `jc-root.xyz` | The custom domain, from which the base URL is derived. |
| `SITE_BASE_URL` | `https://$CANONICAL_HOST` | Base for canonical/hreflang/sitemap/og URLs. Override to build a preview. |
| `ASSET_VERSION` | derived from `site/public/` | Stamp for `?v=` cache busting. Normally leave unset: the build hashes the bytes of `site/public/`, so the stamp cannot disagree with the assets it names. Setting it **overrides** that: a stale value pins every asset URL. |
| `BUILD_YEAR` | the current year | Footer copyright. Baked in at build time; see [Deploy](#deploy) for the January redeploy. |
| `GITHUB_URL` | `https://github.com/JCTec` | Hero + footer link. |
| `LINKEDIN_URL` | `https://www.linkedin.com/in/jctec` | Footer link. |
| `APPSTORE_URL` | developer page `id1346871945` | Footer link. |
| `CV_PATH` | `/juan-carlos-estevez-cv.pdf` | Where the English page's "Download CV" button points. The other locales insert theirs before the extension (`…-cv.es.pdf`, `…-cv.fr.pdf`) and each page links its own. Served from this site; `scripts/release.sh` stores the rendered PDFs in `site/cv/` and `build.mjs` copies them into `dist/` under these names. See below. |

Unlike the Vapor original, `CANONICAL_HOST` has a default. There, an unset value
meant "you are on localhost". Here it would mean publishing
`http://localhost:8080` into every canonical URL, hreflang and sitemap entry
with nothing failing, so the one host this repository builds for is the default
and `SITE_BASE_URL` is how you point a build somewhere else.

## The CV

The CV PDFs carry the site's facts, laid out for paper: the same catalogs and
render context as the pages, under a print stylesheet. There is one CV per site
locale, and each page's download button links to its own: the language a visitor
reads the site in is the language of the PDF.

**Edit the copy and the PDF follows.** A string changed, or a role, degree,
credential, language or skill added to the catalogs, is on the page and in the
PDF on the next push. A new *kind* of section or field is laid out twice, once
in `experience` and once in `contentSections` (both in `lib/templates.mjs`), and
the suite fails when a page has a section the CV lacks. The CV's own parts:

```
lib/cv-template.mjs   the print stylesheet, and the wrapper around
                      contentSections. It lays out no content; it styles by
                      element, so a new section prints properly without a
                      rule of its own.
lib/cv-content.mjs    how a URL, a date and a description read on paper, the
                      contact line, the header's address (EMAIL), file names
contentSections(ctx, { linkLabel })   the CV's sections, over the same context
                      the pages render
```

Where the CV differs from the pages:

- Sections in the CV's order (`PRINT_SECTION_ORDER`): About, Skills,
  Experience, Selected Work, Education, Diplomas & Certifications, Languages.
  A section missing from that list still prints, after them.
- About's availability line without the citizenship, which the CV's header already carries.
- A role's full description, one bullet per sentence, without the highlights
  the Experience page opens it with.
- Projects as entries and a list (`projectCards`), not the shelf: full
  descriptions, no pictures, and a few different projects.
- One line per credential, "Title (Type): Issuer · Date · link", without its note.
- Every date in the short form ("Oct 2026", "oct. 2026"), via `shortDate`.
- Each card written in the order it reads, which is the order a tagged PDF
  follows; its links printed as bare, clickable URLs.

`test/cv.test.mjs` holds the render to the pages' facts: every section but the
contact section, in the CV's order; every role, sentence, project, link,
credential, degree, skill and language. Structural markup in
`cv-template.mjs`, a section on a page that `contentSections` lacks, or a
`cv.*.strings` file reappearing in `site/strings/` all fail the suite.

Rendering is two steps, both Node; the second drives a Chrome:

```sh
node build-cv.mjs           # → dist-cv/juan-carlos-estevez-cv{,.es,.fr}.html
node scripts/render-cv.mjs  # → the .pdf beside each; CHROME=/path/to/chrome to choose one
```

Splitting it that way is what keeps this repository dependency-free. Node emits
one self-contained HTML file per locale (no stylesheet link, no assets,
nothing to cache), and the test suite asserts against *those*. Chrome only
prints them (`Page.printToPDF` over the DevTools Protocol, through the same
package-free client `browser-check.mjs` uses), by `scripts/release.sh`: in CI on
main, or by hand; never in the deploy build. Any Chrome renders. On Linux, `scripts/fetch-chrome.sh` fetches a Chrome for
Testing build pinned by version and SHA-256, so a Chrome release cannot
silently repaginate the document. Nothing is installed from npm or PyPI in a
build that produces the site. The PDFs are tagged (real headings, lists and
reading order for screen readers), and **each must fit on three pages**.
`scripts/release.sh` checks both on the rendered files and fails otherwise, so
a copy change that pushes a locale onto a fourth page is caught before it
publishes; tighten the copy, or the print stylesheet, to fix it.

**The Download CV link is stamped.** The PDF keeps one name on every release,
so each page links it as `…-cv.pdf?v=<stamp>`, twelve hex characters of a
SHA-256 over the CV's HTML (`cvVersion`, computed in `buildPageContext` from
the same render Chrome prints). Edit the copy and the stamp changes, so
the next click is a URL no browser or CDN has cached; the page itself is never
cached, so a visitor always has the current link. A build that changes nothing
keeps the stamp. `test/cv.test.mjs` checks each page links its CV under the
hash of the CV that build renders.

**The PDFs are committed, in `site/cv/`, and cannot drift.** The machine
that builds the deploy has no Chrome and cannot print them; a deploy built
without them served the Download CV links as empty 404s. So
`scripts/release.sh` prints them, holds them to the checks above, and stores
them in `site/cv/` with `stamps.json`: the `cvVersion` of the CV each was
printed from, the same stamp its page link carries. `build.mjs` copies them
into `dist/` under their published names, and **refuses to build** when a
stamp is not the current CV's, so an edit to the strings that was not printed
again fails the tests (`test/cv.test.mjs`) and the deploy build alike instead
of shipping last week's CV.

**CI prints them.** On a push to main, `node scripts/cv-status.mjs` tells CI
whether `site/cv/` is stale. If it is, CI fetches the pinned Chrome, installs
the CV's font (`fonts-liberation`) with apt, runs `scripts/release.sh` with
`CHROME_NO_SANDBOX=1` (the runner forbids the sandbox's user namespaces), and
commits `site/cv/` back to main as `github-actions[bot]`. That commit holds
exactly what the job just tested, and is what the deploy builds: the deploy of
the push before it fails on the stale stamps and leaves the site as it was. A
CV that runs to a fourth page fails the job, and nothing is committed. On a PR,
stale CVs fail the check. The job needs `contents: write`, and main must accept
pushes from GitHub Actions. To print by hand instead, run `scripts/release.sh`
and commit `site/cv/` with the change; CI then finds them fresh and prints
nothing. Linux prints in Liberation Sans and a Mac in Arial: the same widths,
so the same lines, though a word may fall either side of a break.

It was a GitHub release asset first, and that was the wrong home. Release
assets on a **private** repository are served only to an authenticated browser
session, so the download button 404'd for exactly the people it exists for.
Serving it from the site needs no GitHub account, no release tag to survive,
and goes public at the same moment the site does. The site is the only place
the CV is published; the `cv` release is gone.

One consequence worth knowing:

- Every file a page references is in the output of a bare `node build.mjs`,
  the CVs included, and `test/build.test.mjs` holds it to that with no
  exemption. `test/cv.test.mjs` asserts that each page links the basename the
  render produced and that `scripts/release.sh` checks the PDFs before it
  stores them. A rename on either side alone fails the suite rather than
  publishing a button that 404s.

**One address, on the page and in the CV.** `EMAIL` (`lib/cv-content.mjs`)
is the page's contact section, as a `mailto:` link, and the CV prints it on
the header's citizenship line; the contact line under it is `jc-root.xyz`,
LinkedIn and GitHub. The CV leaves the contact section out, so the address
appears there once.

A new site locale gets its CV with no extra file: `build-cv.mjs` loops the
same `LOCALES` the site does, over the same catalogs.

## Contact

The contact section is the address, `EMAIL` in `lib/cv-content.mjs`, as a
`mailto:` link, beside the GitHub and LinkedIn links, on both pages. There is no
form: nothing on the site posts anywhere, so the CSP's `form-action` is
`'none'`. `test/build.test.mjs` checks the link is there and no form is.

## Deploy

The domain is served by the Heroku app `jc-root-xyz`, behind Cloudflare. It
was GitHub Pages until November 2026.

**The deploy build is Node alone.** Nothing in this repository performs a
deploy, and CI tests every push and PR with Node alone and uploads nothing.
`node build.mjs` writes the whole of `dist/`, CV PDFs included (from
`site/cv/`), and fails if one was printed from an older CV. CI prints and
commits the CVs after a push that changes them. Chrome is needed by hand only
for the browser check before a deploy, or to print the CVs locally:

```sh
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" sh scripts/release.sh   # optional
node scripts/serve.mjs dist 8080 &
node scripts/browser-check.mjs
```

**Redeploy in early January.** The footer year is baked in at build time, and
nothing rebuilds on a schedule. Once the year turns, build and deploy again.

Heroku's managed certificate cannot renew through the Cloudflare proxy (its
HTTP challenge is not passed through), so before it expires either exempt
`/.well-known/acme-challenge/*` from Always Use HTTPS or switch to a Cloudflare
Origin Certificate (`heroku certs:add`).

## Edge configuration (Cloudflare)

DNS and TLS terminate at Cloudflare in front of the Heroku app. The origin
(`scripts/serve.mjs`) sends the security headers and cache policy itself, and
the edge applies the same ones, so a response is right whichever side a future
change breaks. The edge half lives in Cloudflare, not in this repository, and
nothing in CI would catch it regressing, which is why it is written down.

DNS: apex and `www` are both `CNAME` to the app's Heroku DNS targets
(`heroku domains -a jc-root-xyz`), proxied. Cloudflare flattens the apex
CNAME, so no `A` records are needed.

**Order matters when re-pointing this domain.** Zone SSL is Full (strict), and
Heroku cannot issue a certificate for a domain it cannot answer for directly:
proxy first and every request 526s. Set the records **DNS-only**, run
`heroku certs:auto:refresh -a jc-root-xyz`, wait for `heroku certs:auto -a
jc-root-xyz` to say the certificate is issued, *then* turn the proxy back on.
The certificate is what makes Full (strict) work, not the other way round.

**Response Header Transform Rule**, scoped to `jc-root.xyz`. Do not hand-write
it: `scripts/cloudflare-headers.mjs` generates it from `lib/headers.mjs` and
`lib/cache-policy.mjs` and applies it, so the edge cannot drift from the source
of truth. Re-running updates the existing ruleset rather than adding a second:

```sh
node scripts/cloudflare-headers.mjs --dry-run   # print what it would apply
CLOUDFLARE_API_TOKEN=… node scripts/cloudflare-headers.mjs
```

The token needs **Zone → Transform Rules → Edit** on this zone; a DNS-only
token reads the ruleset list fine and then fails the write with
`request is not authorized`. What it applies:

```
Content-Security-Policy:   default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'
X-Content-Type-Options:    nosniff
X-Frame-Options:           DENY
Referrer-Policy:           strict-origin-when-cross-origin
Permissions-Policy:        camera=(), microphone=(), geolocation=()
```

**No HSTS in that list, on purpose.** The origin sends
`Strict-Transport-Security: max-age=31556952` itself (`HSTS_FROM_ORIGIN` in
`lib/headers.mjs`, from `scripts/serve.mjs`), the year GitHub Pages used to
send. One source for one header: the edge does not repeat it.

The pages also carry the CSP and `Referrer-Policy` in `<meta>` tags, so those
two hold even on a request that reaches the origin directly. That is belt and
braces, not redundancy: `frame-ancestors` is **ignored** in a meta CSP, and
`nosniff`, `X-Frame-Options`, `Permissions-Policy` and HSTS have no meta
equivalent at all. Only the headers deliver them: the origin's, and the rule
above at the edge.

**Cache Rules**, mirroring `lib/cache-policy.mjs`, which the origin also
sends, so Cloudflare's cache agrees with it:

| Path | `Cache-Control` |
|---|---|
| `/vendor/*`, `/icons/*`, `/favicon.ico` | `public, max-age=31536000, immutable` |
| `*.css`, `*.js`, `*.webmanifest` | `public, max-age=86400, stale-while-revalidate=604800` |
| `/robots.txt`, `/sitemap.xml`, `/llms.txt` | `public, max-age=3600` |
| `*.pdf` (the CVs, the privacy policies) | `no-cache, must-revalidate` |
| everything else (HTML) | `no-cache, must-revalidate` |

The rules are defined in `lib/edge-rules.mjs`, and `test/cache-policy.test.mjs`
checks that every kind of path the site serves matches exactly one of them,
sending the policy above. A path no rule matches gets Cloudflare's default
instead (a four-hour browser cache for a PDF), which is how returning visitors
once kept getting an old CV. After changing a rule, re-run
`scripts/cloudflare-headers.mjs`: the edge only changes when that runs.

**DNSSEC is enabled at Cloudflare and `pending`.** It stays inert (and the
zone stays exactly as secure as it was) until the DS record below is published
at the registrar, which is the step that actually signs the delegation. Get the
current value with `curl -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN"
https://api.cloudflare.com/client/v4/zones/<zone>/dnssec`. Publish it carefully:
a DS record that does not match the zone's key makes the domain fail to resolve
everywhere, which is a harder outage than a bad origin.

Two pieces of edge config predate the move and are unchanged by it:

- **HTTPS is forced by a Redirect Rule scoped to `jc-root.xyz` and
  `www.jc-root.xyz`**, not by the zone-wide "Always Use HTTPS" setting. Keeping
  it is now the *only* thing forcing HTTPS and correcting `www`:
  `CanonicalURLMiddleware` used to back it up at the origin and no longer can.
  It was originally scoped to avoid capturing two Mailtrap subdomains that
  answered over HTTP; those records are gone, so the zone-wide "Always Use
  HTTPS" switch would now be safe. The scoped rule is kept because it also
  folds `www` into the apex in the same hop, which the zone-wide switch does
  not do.
- **Zone SSL is Full (strict)** and the minimum TLS version is 1.2.

HSTS carries neither `includeSubDomains` nor `preload`. Under GitHub Pages
that was the host's choice; now it is ours, and it is unchanged: either is a
year-long promise about every name under the domain. The constraint that used
to make `includeSubDomains` dangerous here (two Mailtrap subdomains that
answered over HTTP and failed over HTTPS) no longer exists, since those
records were removed with the rest of the mail configuration.

## Upgrading Bootstrap

Deliberate, reviewable act (never automatic, never a CDN):

1. Read the version banner at the top of
   `site/public/vendor/bootstrap/css/bootstrap.min.css` (currently **5.3.8**).
2. Fetch `bootstrap-<version>-dist.zip` from
   https://github.com/twbs/bootstrap/releases.
3. Copy **only** `css/bootstrap.min.css` and `js/bootstrap.bundle.min.js` into
   `site/public/vendor/bootstrap/`. Discard source maps, RTL builds, examples,
   unminified files.
4. Rebuild, re-check the pages, commit. The asset stamp busts caches by itself.

## Scope and licensing

The code is MIT (see `LICENSE`). Reuse it. The site's copy, biography, icons
and design are reserved: `site/strings/`, `site/cv/`, `site/public/icons/`,
`site/public/llms.txt` and `docs/Design.pdf` are a CV, not a template. Vendored third-party code is
listed in `THIRD-PARTY.md`.

## Mail

**This domain sends and receives no email, and says so explicitly.** There is no
mailbox at `@jc-root.xyz` and nothing is authorised to send as it:

```
MX      0 .                       null MX (RFC 7505), accepts no mail
TXT     v=spf1 -all               authorises no sender, anywhere
_dmarc  v=DMARC1; p=reject; sp=reject; adkim=s; aspf=s; rua=…
*._domainkey  v=DKIM1; p=         empty key: every selector is revoked
```

Exactly one SPF record and one DMARC record, which is the part that is easy to
get wrong: RFC 7208 makes a second SPF record a `permerror`, and RFC 7489 treats
anything other than exactly one DMARC record as *no policy at all*. Two of each
is strictly worse than one, and worse than none.

Contact is the proton.me address on the page, which never touches this
domain's mail. If a mailbox is ever needed here, the null MX and the SPF both
have to change together: a live MX under `v=spf1 -all` would have any forwarded
mail hard-fail.

## Security posture

Verified against production while it was served from GitHub Pages; re-check
after the first deploy from Heroku:

| Check | State |
|---|---|
| TLS | 1.3 negotiated, `TLS_AES_256_GCM_SHA384`; zone minimum 1.2 |
| Origin validation | Cloudflare SSL Full (strict) |
| Response headers | CSP, `nosniff`, `DENY`, Referrer-Policy, Permissions-Policy at the edge and the origin; HSTS `max-age=31556952` from the origin only |
| CSP in a real browser | no violations (`scripts/browser-check.mjs` against `https://jc-root.xyz`) |
| Source exposure | only `dist/` is published; `/.git/*`, `/lib/*`, `/site/*`, `/build.mjs` all 404, no directory listings |
| Secrets | none in the working tree or in the full history |
| Supply chain | no runtime or build dependencies, nothing installed from npm or PyPI ; workflow actions pinned to commit SHAs; the CV's Chrome is whichever the deploy build uses, pinned by version and SHA-256 only when fetched with `scripts/fetch-chrome.sh` |
| DNSSEC | enabled at Cloudflare, **pending** the registrar DS record |
| Mail | The domain neither sends nor receives: null MX (RFC 7505), `v=spf1 -all`, DMARC `p=reject; sp=reject` with strict alignment, and a `*._domainkey` empty key revoking every selector. Exactly one SPF and one DMARC record, which is what makes them evaluate at all |

## Known follow-ups

- **Publish the DNSSEC DS record at the registrar.** Cloudflare has the zone
  signed and waiting; without the DS the delegation is unsigned and a resolver
  has no way to detect a forged answer for this domain.
- GitHub repo link for MythLog when/if public (`projectCards` in `lib/projects.mjs`).
