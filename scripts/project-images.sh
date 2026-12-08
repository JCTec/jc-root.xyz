#!/bin/sh
# Cuts the Selected work cards' images from each app's App Store screenshots:
# one square per project, scaled to 480x480 (twice the 240px the card shows)
# and written as WebP to site/public/icons/projects/.
#
#   sh scripts/project-images.sh                 # sources under ~/Dev
#   DEV=/path/to/projects sh scripts/project-images.sh
#
# Run by hand when a source screenshot changes, then commit the outputs. Not
# part of the build or CI: the sources live in the apps' own repositories,
# outside this one. Needs sips (macOS) and cwebp (brew install webp).
set -eu
cd "$(dirname "$0")/.."
DEV="${DEV:-$HOME/Dev}"
OUT=site/public/icons/projects
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$OUT"

command -v sips >/dev/null || { echo "error: sips not found (macOS only)" >&2; exit 1; }
command -v cwebp >/dev/null || { echo "error: cwebp not found (brew install webp)" >&2; exit 1; }

# slug  source (relative to $DEV)  square side  x offset  y offset
square() {
  slug=$1 src="$DEV/$2" side=$3 x=$4 y=$5
  [ -f "$src" ] || { echo "error: $slug: $src not found" >&2; exit 1; }
  sips -s format png -c "$side" "$side" --cropOffset "$y" "$x" "$src" --out "$TMP/$slug-crop.png" >/dev/null
  sips -z 480 480 "$TMP/$slug-crop.png" --out "$TMP/$slug.png" >/dev/null
  cwebp -quiet -q 82 -m 6 "$TMP/$slug.png" -o "$OUT/$slug.webp"
  echo "$OUT/$slug.webp  ($(wc -c < "$OUT/$slug.webp" | tr -d ' ') bytes)"
}

# Sideshore: the iPhone Session list, from its title to the first two verdicts.
square sideshore "Sideshore/AppStoreAssets/iPhone-6.9-plain/01-home.png" 1320 0 190
# Tapper Counters: the dashboard's three counter tiles.
square tapper "Tapper/AppStoreAssets/iPhone-6.9-plain/01-dashboard.png" 1320 0 577
# MythLog: the Mac timeline column, the highlighted unlock and the Verified badge.
square mythlog "MythLogDev/MythLog/AppStoreAssets/Mac-2560x1600-plain/01-every-unlock.png" 1440 512 0
