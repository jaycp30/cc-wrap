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

# Stage: FFmpeg, the same pinned build and checksum that HyperFrames 0.10.63 uses.
FROM base AS ffmpeg
ARG TARGETARCH
ARG FF=ffmpeg-n8.0.1-66-g27b8d1a017-linuxarm64-gpl-8.0.tar.xz
RUN [ "$TARGETARCH" = arm64 ] || { echo "This image only works on Apple silicon (arm64) for now."; exit 1; }
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl xz-utils
RUN curl -fsSL -o /tmp/ff.tar.xz "https://github.com/BtbN/FFmpeg-Builds/releases/download/autobuild-2026-02-28-12-59/$FF" \
    && echo "d72cc324cb65dd92a9ffe699cc95ccbacfef4def8d3ad9fe2b5164a6a71b9595  /tmp/ff.tar.xz" | sha256sum -c - \
    && mkdir /out && tar -xJf /tmp/ff.tar.xz -C /out --strip-components=2 --wildcards '*/bin/ffmpeg' '*/bin/ffprobe'

# Stage: the headless browser that draws each frame.
FROM base AS browser
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/browsers
RUN npx --yes playwright-core@1.61.1 install --only-shell chromium

# The image people run.
FROM base
WORKDIR /app
# git counts commits. The rest are libraries the browser needs.
RUN apt-get update && apt-get install -y --no-install-recommends \
    git ca-certificates fontconfig fonts-dejavu-core \
    libgbm1 libnss3 libatk-bridge2.0-0 libdrm2 libxcomposite1 libxdamage1 libxrandr2 \
    libcups2 libasound2 libpangocairo-1.0-0 libxshmfence1 \
    libxfixes3 libxext6 libx11-6 libxcb1 libxkbcommon0 libatspi2.0-0 libglib2.0-0 libdbus-1-3 \
    && rm -rf /var/lib/apt/lists/*
COPY --from=ffmpeg /out/ /usr/local/bin/
COPY --from=browser /opt/browsers /opt/browsers
# The ldd check makes the build fail, not the user's video, if the browser misses a library.
# Git refuses repositories that belong to another user, and shared folders can look that way. The
# container only ever sees folders the user chose to share, read-only, so all of them are trusted.
RUN ln -s "$(find /opt/browsers -type f \( -name headless_shell -o -name chrome-headless-shell \) | head -1)" /usr/local/bin/hf-chrome \
    && ! ldd /usr/local/bin/hf-chrome | grep 'not found' && hf-chrome --version \
    && git config --system --add safe.directory '*'

COPY --from=app /app/package.json ./
COPY --from=app /app/node_modules ./node_modules
COPY --from=video /app/video/node_modules ./video/node_modules
COPY --from=app /app/dist ./dist
COPY video ./video
COPY fixtures/demo.json ./fixtures/demo.json
COPY LICENSE ./

# The app's folder is read-only when it runs, so anything temporary goes to /tmp.
ENV NODE_ENV=production PRODUCER_HEADLESS_SHELL_PATH=/usr/local/bin/hf-chrome CONTAINER=true \
    HYPERFRAMES_NO_TELEMETRY=1 HYPERFRAMES_NO_UPDATE_CHECK=1 HYPERFRAMES_RENDER_LOCK=off \
    XDG_CACHE_HOME=/tmp/cache HYPERFRAMES_CACHE_DIR=/tmp/cache/hyperframes
USER node
ENTRYPOINT ["node", "--disable-warning=ExperimentalWarning", "dist/cli.js"]
CMD ["--help"]
