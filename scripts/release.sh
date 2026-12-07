#!/bin/sh
# Prints each locale's CV with $CHROME, holds it to a tagged PDF of two or
# three pages, and stores it in site/cv/ for the site build to ship; then builds
# the site and runs the suite against it.
#
#   CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" sh scripts/release.sh
#   CHROME="$(sh scripts/fetch-chrome.sh /some/dir)" sh scripts/release.sh   # Linux, pinned
#
# Run it after any change to what the CV prints (site/strings, the CV
# template), and commit site/cv/ with the change. The machine that builds and
# deploys the site (Cloudflare, on every push to main) has no Chrome, so it
# ships the committed PDFs, and build.mjs refuses one printed from an older
# CV. A copy change that tips a locale onto a fourth page, or loses a section
# down to one, fails here, before anything is stored.
set -eu
cd "$(dirname "$0")/.."
: "${CHROME:?set CHROME to the Chrome to print with (scripts/fetch-chrome.sh)}"
export CHROME

# build-cv.mjs emits one HTML file per locale, and render-cv.mjs prints each
# to a PDF beside it under the basename the site links to, so nothing is
# renamed afterwards.
node build-cv.mjs
node scripts/render-cv.mjs

# Tagged, so the PDF carries its headings, lists and reading order for screen
# readers; and (test/rendered/) two or three pages. Only the rendered file can
# show either.
for pdf in dist-cv/*.pdf; do
  info=$(node scripts/pdf-info.mjs "$pdf")
  pages=$(echo "$info" | awk '/^Pages:/ {print $2}')
  tagged=$(echo "$info" | awk '/^Tagged:/ {print $2}')
  echo "$pdf: $pages pages, tagged: $tagged"
  if [ "$tagged" != "yes" ]; then
    echo "error: $pdf is not a tagged PDF" >&2
    exit 1
  fi
done
node --test test/rendered/*.test.mjs

# Stored only once they have passed the checks above, each with the stamp of
# the CV it was printed from.
node scripts/store-cv.mjs

# The site, built from what was just stored, and the suite against it.
node build.mjs
node --test test/*.test.mjs
