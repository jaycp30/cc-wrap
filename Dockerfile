FROM node:22-bookworm-slim AS base

FROM base AS app
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM base AS video
WORKDIR /app/video
COPY video/package.json video/package-lock.json ./
RUN npm ci

FROM base
LABEL org.opencontainers.image.source=https://github.com/jaycp30/cc-wrap \
      org.opencontainers.image.description="Unofficial year in review for Claude Code, from your own history"
WORKDIR /app
# Debian ships the licences and publishes the source. See THIRD-PARTY.md.
ARG TARGETARCH
RUN [ "$TARGETARCH" = arm64 ] || { echo "This image only works on Apple silicon (arm64) for now."; exit 1; }
RUN apt-get update && apt-get install -y --no-install-recommends \
    git ffmpeg chromium-headless-shell ca-certificates fontconfig fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*
# Shared folders can look like another user's, which git refuses.
RUN chromium-headless-shell --version && git config --system --add safe.directory '*'

COPY --from=app /app/package.json ./
COPY --from=app /app/node_modules ./node_modules
COPY --from=video /app/video/node_modules ./video/node_modules
COPY --from=app /app/dist ./dist
COPY video ./video
COPY fixtures/demo.json ./fixtures/demo.json
RUN node video/scripts/previews.mjs
COPY LICENSE THIRD-PARTY.md ./

ENV NODE_ENV=production PRODUCER_HEADLESS_SHELL_PATH=/usr/bin/chromium-headless-shell CONTAINER=true \
    HYPERFRAMES_NO_TELEMETRY=1 HYPERFRAMES_NO_UPDATE_CHECK=1 HYPERFRAMES_RENDER_LOCK=off \
    XDG_CACHE_HOME=/tmp/cache HYPERFRAMES_CACHE_DIR=/tmp/cache/hyperframes
USER node
ENTRYPOINT ["node", "--disable-warning=ExperimentalWarning", "dist/cli.js"]
CMD ["--help"]
