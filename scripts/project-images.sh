#!/bin/sh
# Cuts the Selected work cards' images from each app's marketing banner: one
# wide 12:5 image per project, 1280x533 (twice the width a card shows it at),
# written as WebP to site/public/icons/projects/.
#
#   sh scripts/project-images.sh                 # sources under ~/Dev
#   DEV=/path/to/projects sh scripts/project-images.sh
#
# Run by hand when a source banner changes, then commit the outputs. Not part
# of the build or CI: the sources live in the apps' own repositories, outside
# this one. Needs sips (macOS) and cwebp (brew install webp).
set -eu
cd "$(dirname "$0")/.."
DEV="${DEV:-$HOME/Dev}"
OUT=site/public/icons/projects
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$OUT"

command -v sips >/dev/null || { echo "error: sips not found (macOS only)" >&2; exit 1; }
command -v cwebp >/dev/null || { echo "error: cwebp not found (brew install webp)" >&2; exit 1; }

# slug  source (relative to $DEV)  crop width  crop height  x offset  y offset
# The crop is 12:5; it is then scaled to 1280x533.
banner() {
  slug=$1 src="$DEV/$2" w=$3 h=$4 x=$5 y=$6
  [ -f "$src" ] || { echo "error: $slug: $src not found" >&2; exit 1; }
  sips -s format png -c "$h" "$w" --cropOffset "$y" "$x" "$src" --out "$TMP/$slug-crop.png" >/dev/null
  sips -z 533 1280 "$TMP/$slug-crop.png" --out "$TMP/$slug.png" >/dev/null
  cwebp -quiet -q 80 -m 6 "$TMP/$slug.png" -o "$OUT/$slug.webp"
  echo "$OUT/$slug.webp  ($(wc -c < "$OUT/$slug.webp" | tr -d ' ') bytes)"
}

# Sideshore and Tapper: their repositories' 2400x1000 banners, already 12:5.
banner sideshore "Sideshore/docs/assets/hero.png" 2400 1000 0 0
banner tapper "Tapper/docs/assets/hero.png" 2400 1000 0 0
# MythLog: its 2560x1280 banner, trimmed top and bottom to 12:5. That also
# drops the banner's own transparent rounded corners; the page rounds them.
banner mythlog "MythLogDev/MythLog/docs/images/banner.png" 2560 1067 0 107
