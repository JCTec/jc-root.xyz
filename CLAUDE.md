# jc-root.xyz: agent rules.

- Site copy lives in `site/strings/{en,es,fr}.strings`; the page, meta tags, JSON-LD and
  the CV PDF are generated from it. Change copy there, in all three locales.
- `site/public/llms.txt` is the exception: hand-written, served as-is. Whenever a plan or
  task changes copy it mirrors (summary/About, specialties, citizenship or languages,
  Selected and Other projects: names, order, descriptions or links), include the matching llms.txt
  update in the plan and the same change. `test/llms.test.mjs` checks project names and
  order, and copy retired from the site; add a phrase to its `RETIRED` list when you
  remove a claim from the site.
- The CV is the page's sections in their `print` form (`contentSections` in
  `lib/templates.mjs`); CV-only layout goes there, never in a second template, and the web
  page must render unchanged. Each locale's PDF must fit on three pages: `scripts/release.sh`
  fails otherwise (CI has no Chrome and cannot see it), so render with
  `node build-cv.mjs && node scripts/render-cv.mjs` and check the page count before
  proposing copy that lengthens it.
- The PDFs the site serves are committed in `site/cv/`, stamped with the CV they were
  printed from; `build.mjs` and the tests refuse a stale one. CI prints and commits them
  after a push to main that changes the CV; locally, run `CHROME=... sh scripts/release.sh`
  and commit `site/cv/` with the change, so the tests pass before pushing.
