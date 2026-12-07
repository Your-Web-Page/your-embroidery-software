# syntax=docker/dockerfile:1

# Yes in a container: the browser version, the folder that keeps your designs
# and settings, and Yes Cloud (accounts, saved designs and app releases) in the
# same Node process (server/main.mjs).
#
#   docker build -t yes .
#   docker run --rm -p 8080:80 -e SESSION_SECRET="$(openssl rand -base64 32)" \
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
RUN --mount=type=cache,target=/root/.npm \
  npm ci \
 && npm --prefix ui ci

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

# The editor server: the browser version, its designs and settings, and Yes
# Cloud in the same process, so there is one origin, one sign-in and no CORS hop
# for the browser. Node 22 runs it; the account database is Node's own SQLite.
FROM node:22.23.5-bookworm-slim

WORKDIR /app
COPY --from=build /app/ui/dist ./ui/dist
COPY server ./server
# the release naming rule, which server/cloud.mjs imports (one name per build)
COPY --from=build /app/scripts/release-name.mjs ./scripts/release-name.mjs

# SERVER_URL is the address people type. It defaults to the local address, so
# `docker run -p 8080:80` works over plain HTTP with no setup; behind Dokploy
# set it to the public https address.
ENV NODE_ENV=production \
    PORT=80 \
    DATA_DIR=/data \
    MEDIA_DIR=/data/media \
    DATABASE_URL=file:/data/db/yes.db \
    SERVER_URL=http://localhost:8080

# The SQLite database lives in its own folder, so docker-compose.yml can mount
# it on a volume of its own; uploaded files, designs and settings sit beside it.
# Everything under /data outlives this image, and nothing else does.
RUN mkdir -p /data/db /data/media
VOLUME ["/data"]
EXPOSE 80

CMD ["node", "server/main.mjs"]
