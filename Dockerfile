# syntax=docker/dockerfile:1

# Yes in a container: the browser version, the folder that keeps your designs
# and settings, and Payload CMS (accounts and saved designs) behind it on
# loopback (server/main.mjs).
#
#   docker build -t yes .
#   docker run --rm -p 8080:80 -e PAYLOAD_SECRET="$(openssl rand -base64 32)" \
#     -v "$PWD/data:/data" yes   → http://localhost:8080
#
# docker-compose.yml runs it with that folder mounted; every push to main
# publishes it to GitHub Container Registry (.github/workflows/deploy.yml).
#
# On Dokploy, run the same image as a Docker Image service: container port 80, a
# volume for /data, and SERVER_URL set to the public https address. Dokploy ends
# TLS and forwards the headers; the image needs no separate web server.
#
# What is slow stays between builds: the layers below are rebuilt only when what
# they copy changes, and the build keeps the caches below (BuildKit) for cargo's
# compiled crates and downloaded packages, for npm, and for the models the
# editor runs on — so a second build is minutes shorter than the first.

# The stitch engine is compiled to WebAssembly before the editor can be built,
# so this stage needs Rust and wasm-bindgen as well as Node.
FROM node:22.23.5-bookworm AS build

RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl libssl-dev pkg-config \
 && rm -rf /var/lib/apt/lists/*

# Rust (stable, with the WebAssembly target)
RUN curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs \
  | sh -s -- -y --profile minimal --default-toolchain stable --target wasm32-unknown-unknown
ENV PATH="/root/.cargo/bin:${PATH}"

# the version must match wasm-bindgen in Cargo.lock; the release ships this
# binary already built (musl, so it runs here too), where `cargo install` would
# spend minutes compiling it
ARG WASM_BINDGEN=0.2.130
RUN curl -fsSL "https://github.com/rustwasm/wasm-bindgen/releases/download/${WASM_BINDGEN}/wasm-bindgen-${WASM_BINDGEN}-x86_64-unknown-linux-musl.tar.gz" \
  | tar -xzC /usr/local/bin --strip-components=1 \
 && wasm-bindgen --version

WORKDIR /app

# dependencies first, so editing the code does not reinstall them
COPY package.json package-lock.json ./
COPY ui/package.json ui/package-lock.json ui/
# cms/.npmrc is part of the install: Payload's packages need the peer rules it sets
COPY cms/package.json cms/package-lock.json cms/.npmrc cms/
RUN --mount=type=cache,target=/root/.npm \
  npm ci \
 && npm --prefix ui ci \
 && npm --prefix cms ci

COPY . .

# The engine → WebAssembly, the editor and the files it bundles (fonts, thread
# charts) → ui/dist, and the models the editor runs on, which are downloaded
# here (ui/.model-cache holds them, and they are converted into
# ui/public/models on the way to ui/dist). The caches keep what is expensive
# between builds: cargo's compiled crates and the packages it downloads, npm's
# downloads, and the model files it would fetch again.
RUN --mount=type=cache,target=/app/target \
    --mount=type=cache,target=/root/.cargo/registry \
    --mount=type=cache,target=/root/.cargo/git \
    --mount=type=cache,target=/root/.npm \
    --mount=type=cache,target=/app/ui/.model-cache \
    npm run build:web

# Payload CMS → cms/.next/standalone (next.config.ts sets output: 'standalone'),
# which the runtime stage copies to cms/ so server/start.mjs finds cms/server.js.
# The build needs PAYLOAD_SECRET (its config refuses a short or example value),
# and a throwaway database path so nothing is written into the build context;
# the secret used here is not the one the container runs with.
RUN --mount=type=cache,target=/root/.npm \
    PAYLOAD_SECRET="$(node -p 'require("crypto").randomBytes(32).toString("base64")')" \
    DATABASE_URL="file:/tmp/yes-cms-build.db" \
    SERVER_URL=http://localhost:8080 \
    NEXT_PUBLIC_SERVER_URL=http://localhost:8080 \
    npm --prefix cms run build

# The editor server: the browser version, its designs and settings, and Payload
# behind it on loopback, so there is one origin, one sign-in and no CORS hop for
# the browser.
FROM node:22.23.5-bookworm-slim

WORKDIR /app
COPY --from=build /app/ui/dist ./ui/dist
COPY server ./server
# Payload's standalone build: its own node_modules, and the .next the admin panel
# serves from. server/start.mjs runs cms/server.js.
COPY --from=build /app/cms/.next/standalone ./cms
COPY --from=build /app/cms/.next/static ./cms/.next/static
# Next's output tracing keeps sharp's .node file but not the libvips libraries it
# loads beside it (a native module it cannot see), so copy the whole @img
# folder over the traced one; uploads fail without it.
COPY --from=build /app/cms/node_modules/@img ./cms/node_modules/@img

# SERVER_URL is the address people type. It defaults to the local address, so
# `docker run -p 8080:80` works over plain HTTP with no setup; behind Dokploy
# set it to the public https address (Dokploy ends TLS and forwards
# X-Forwarded-Proto/Host, which the editor server passes on to Payload).
ENV NODE_ENV=production \
    PORT=80 \
    DATA_DIR=/data \
    CMS_PORT=3001 \
    MEDIA_DIR=/data/media \
    DATABASE_URL=file:/data/db/payload.db \
    SERVER_URL=http://localhost:8080 \
    NEXT_PUBLIC_SERVER_URL=http://localhost:8080

# The SQLite database lives in its own folder, so docker-compose.yml can mount
# it on a volume of its own; uploaded files, designs and settings sit beside it.
# Everything under /data outlives this image, and nothing else does.
RUN mkdir -p /data/db /data/media
VOLUME ["/data"]
EXPOSE 80

CMD ["node", "server/start.mjs"]
