# jc-root.xyz on Heroku: the app jc-root-xyz, container stack (heroku.yml).
#
# Heroku builds this image from each commit it deploys. With automatic deploys
# from GitHub set to wait for CI, that is a push to main CI has already passed.
# The build stage runs CI's gate again (scripts/release.sh): build dist/, run
# the tests, print the CVs with the pinned Chrome and hold them to two tagged
# pages. A commit that would fail CI cannot produce an image either. The
# image that runs is only the result: Node, serve.mjs and dist/.
#
# Both base images are pinned by digest, like CI pins its actions: a tag is a
# mutable pointer. To bump: `docker buildx imagetools inspect node:22-…`.

FROM node:22-bookworm-slim@sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb AS build

# What a GitHub runner already has and this image does not: curl and unzip for
# the Chrome download, poppler for pdfinfo, the CV's font, and the shared
# libraries chrome-headless-shell links against. From Debian's signed archive;
# nothing comes from npm or PyPI.
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      ca-certificates curl unzip poppler-utils fonts-liberation \
      libasound2 libatk-bridge2.0-0 libatk1.0-0 libcairo2 libcups2 libdbus-1-3 \
      libdrm2 libexpat1 libgbm1 libglib2.0-0 libnspr4 libnss3 libpango-1.0-0 \
      libx11-6 libxcb1 libxcomposite1 libxdamage1 libxext6 libxfixes3 \
      libxkbcommon0 libxrandr2 \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /src
COPY . .

# A build container gives Chrome no user namespaces for its sandbox. The page
# it prints is our own self-contained file (no script, no link:
# test/cv.test.mjs), which is the case render-cv.mjs allows it off for.
ENV CHROME_NO_SANDBOX=1
RUN CHROME="$(sh scripts/fetch-chrome.sh /opt/chrome)" sh scripts/release.sh

FROM node:22-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a
WORKDIR /app
COPY --from=build /src/lib ./lib
COPY --from=build /src/scripts/serve.mjs ./scripts/serve.mjs
COPY --from=build /src/dist ./dist
# Heroku sets PORT; serve.mjs binds it on every interface.
ENV HOST=0.0.0.0 NODE_ENV=production
USER node
CMD ["node", "scripts/serve.mjs", "dist"]
