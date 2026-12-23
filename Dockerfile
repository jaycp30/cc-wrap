# The whole app in one image: stats, card and video. For Apple silicon Macs (arm64) only.
# ./run.sh builds it and runs it with the right folders shared.
#
# The stages below are separate so Docker can work on them at the same time, and so that changing
# the app doesn't download the browser again.
FROM node:22-bookworm-slim AS base

# Stage: the compiled app and the packages it needs to run.
FROM base AS app
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

# Stage: the video renderer and the packages the template is made from.
FROM base AS video
WORKDIR /app/video
COPY video/package.json video/package-lock.json ./
RUN npm ci

# The image people run.
FROM base
LABEL org.opencontainers.image.source=https://github.com/jaycp30/cc-wrap \
      org.opencontainers.image.description="Unofficial year in review for Claude Code, from your own history"
WORKDIR /app
# git counts commits, the headless browser draws each frame, and ffmpeg makes the video from them.
# All three come from Debian. Whoever shares this image must pass on their licences and, for FFmpeg,
# offer the source. Debian's packages include the first and Debian publishes the second. See THIRD-PARTY.md.
ARG TARGETARCH
RUN [ "$TARGETARCH" = arm64 ] || { echo "This image only works on Apple silicon (arm64) for now."; exit 1; }
RUN apt-get update && apt-get install -y --no-install-recommends \
    git ffmpeg chromium-headless-shell ca-certificates fontconfig fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*
# Git refuses repositories that belong to another user, and shared folders can look that way. The
# container only ever sees folders the user chose to share, read-only, so all of them are trusted.
RUN chromium-headless-shell --version && git config --system --add safe.directory '*'

COPY --from=app /app/package.json ./
COPY --from=app /app/node_modules ./node_modules
COPY --from=video /app/video/node_modules ./video/node_modules
COPY --from=app /app/dist ./dist
COPY video ./video
COPY fixtures/demo.json ./fixtures/demo.json
COPY LICENSE THIRD-PARTY.md ./

# The app's folder is read-only when it runs, so anything temporary goes to /tmp.
ENV NODE_ENV=production PRODUCER_HEADLESS_SHELL_PATH=/usr/bin/chromium-headless-shell CONTAINER=true \
    HYPERFRAMES_NO_TELEMETRY=1 HYPERFRAMES_NO_UPDATE_CHECK=1 HYPERFRAMES_RENDER_LOCK=off \
    XDG_CACHE_HOME=/tmp/cache HYPERFRAMES_CACHE_DIR=/tmp/cache/hyperframes
USER node
ENTRYPOINT ["node", "--disable-warning=ExperimentalWarning", "dist/cli.js"]
CMD ["--help"]
