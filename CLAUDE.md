# jc-root.xyz: agent rules.

- The site is two pages in three locales: home (`/`, the shelf of apps and the open source list) and Experience
  (`/experience/`, everything about the person). `home` and `experience` in
  `lib/templates.mjs` share the bar, the contact section and the footer.
- Site copy lives in `site/strings/{en,es,fr}.strings`; the pages, meta tags, JSON-LD and
  the CV PDF are generated from it. Change copy there, in all three locales.
- Projects are in `lib/projects.mjs`: `shelfApps` (the home page's apps, "Coming soon"
  while they have no links), `openSource` (public code with no store page, listed under
  them) and `projectCards` (the CV). A new project goes on the home page and the CV, or in the exceptions
  `test/cv.test.mjs` names. Each shelf entry needs `<slug>.webp` (2400x1500) and
  `<slug>-icon.webp` (512x512) in `site/public/icons/projects/`.
- `site/public/llms.txt` is the exception: hand-written, served as-is. Whenever a plan or
  task changes copy it mirrors (summary/About, specialties, citizenship or languages,
  Selected and Other projects, the rest of the home page: names, order, descriptions or links), include the matching llms.txt
  update in the plan and the same change. `test/llms.test.mjs` checks project names and
  order, and copy retired from the site; add a phrase to its `RETIRED` list when you
  remove a claim from the site.
- The CV is `contentSections` in `lib/templates.mjs`, over the same render context as the
  pages; CV layout goes there, never in `lib/cv-template.mjs`. The pages and the CV share
  facts, not markup: a new kind of section or field is added to `experience` and to
  `contentSections`. Each locale's PDF must fit on three pages: `scripts/release.sh`
  fails otherwise (CI has no Chrome and cannot see it), so render with
  `node build-cv.mjs && node scripts/render-cv.mjs` and check the page count before
  proposing copy that lengthens it.
- The PDFs the site serves are committed in `site/cv/`, stamped with the CV they were
  printed from; `build.mjs` and the tests refuse a stale one. CI prints and commits them
  after a push to main that changes the CV; locally, run `CHROME=... sh scripts/release.sh`
  and commit `site/cv/` with the change, so the tests pass before pushing.
