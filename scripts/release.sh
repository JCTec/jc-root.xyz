#!/bin/sh
# dist/ exactly as it ships: the site, the tests, and each locale's CV printed
# with $CHROME, held to a tagged PDF of exactly two pages, then copied into
# dist/ under the name the page links to.
#
#   CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" sh scripts/release.sh
#   CHROME="$(sh scripts/fetch-chrome.sh /some/dir)" sh scripts/release.sh   # Linux, pinned
#
# The deploy build: run it by hand, and deploy the dist/ it leaves behind. CI
# runs only the Node half (no Chrome there). A copy change that tips a locale
# onto a third page, or loses a section down to one, fails it.
set -eu
cd "$(dirname "$0")/.."
: "${CHROME:?set CHROME to the Chrome to print with (scripts/fetch-chrome.sh)}"
export CHROME

node build.mjs
node --test test/*.test.mjs

# build-cv.mjs emits one HTML file per locale, which the tests above already
# asserted against, and render-cv.mjs prints each to a PDF beside it under the
# basename the site links to, so nothing is renamed afterwards.
node build-cv.mjs
node scripts/render-cv.mjs

# Tagged, so the PDF carries its headings, lists and reading order for screen
# readers; and (test/rendered/) exactly two pages. Only the rendered file can
# show either.
for pdf in dist-cv/*.pdf; do
  pages=$(pdfinfo "$pdf" | awk '/^Pages:/ {print $2}')
  tagged=$(pdfinfo "$pdf" | awk '/^Tagged:/ {print $2}')
  echo "$pdf: $pages pages, tagged: $tagged"
  if [ "$tagged" != "yes" ]; then
    echo "error: $pdf is not a tagged PDF" >&2
    exit 1
  fi
done
node --test test/rendered/*.test.mjs

# Served from the site, never committed, never in site/public/: a build output
# like index.html. Copied in only once they have passed the checks above.
cp dist-cv/*.pdf dist/
