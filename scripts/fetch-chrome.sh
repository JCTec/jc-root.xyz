#!/bin/sh
# The Chrome the CVs are printed with, downloaded into <dir>; prints the path
# of the binary and nothing else on stdout.
#
#   CHROME="$(sh scripts/fetch-chrome.sh "$RUNNER_TEMP")"
#
# It is the one binary the build runs that is not Node, and it is pinned twice:
# an exact Chrome for Testing version, so a Chrome release cannot silently
# repaginate the CV, and the SHA-256 of that download, checked before it is
# unpacked, so the bytes that run are the bytes that were checked. CI and the
# Heroku image build (Dockerfile) both fetch it from here, so they print with
# the same Chrome.
#
# To bump: take Stable from
# https://googlechromelabs.github.io/chrome-for-testing/last-known-good-versions.json,
# download its linux64 chrome-headless-shell zip, and update both values.
set -eu

CHROME_VERSION="158.0.8127.88"
CHROME_SHA256="63401333cc587645bfaeea7f0c90958b327d249251e23954a47f30112ca23d5b"

dir="${1:?usage: fetch-chrome.sh <dir>}"
mkdir -p "$dir"
curl -fsSL -o "$dir/chs.zip" \
  "https://storage.googleapis.com/chrome-for-testing-public/$CHROME_VERSION/linux64/chrome-headless-shell-linux64.zip"
echo "$CHROME_SHA256  $dir/chs.zip" | sha256sum -c - >&2
unzip -q -o "$dir/chs.zip" -d "$dir"
rm "$dir/chs.zip"
echo "$dir/chrome-headless-shell-linux64/chrome-headless-shell"
