# syntax=docker/dockerfile:1

# Runtime-only container image built by CI after the web bundle is compiled on
# the runner with GitHub Actions caches (sccache, npm, and model cache).
# Local `docker build` continues to use the root Dockerfile.
FROM node:22.23.5-bookworm-slim

WORKDIR /app
COPY ui/dist ./ui/dist
COPY server ./server
COPY scripts/release-name.mjs ./scripts/release-name.mjs

ENV NODE_ENV=production \
    PORT=80 \
    DATA_DIR=/data

RUN mkdir -p /data/db
VOLUME ["/data"]
EXPOSE 80

CMD ["node", "server/main.mjs"]
