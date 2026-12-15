# syntax=docker/dockerfile:1

# The build-toolchain images the CI pulls instead of installing the toolchain
# on every run. The "builder" job in .github/workflows/ci.yml builds them and
# pushes them to ghcr.io under a tag made from a hash of this file, so they are
# built again only when this file changes:
#
#   target base     ghcr.io/<owner>/<repo>-builder          the container build stage
#   target android  ghcr.io/<owner>/<repo>-builder-android  the Android app job
#
# Both hold Node 22, Rust (stable) with the wasm32-unknown-unknown and
# aarch64-linux-android targets, and wasm-bindgen-cli 0.2.130 (the version in
# Cargo.lock). The Android image adds JDK 17, the Android SDK and the NDK, and
# picks the newest platform and NDK that Google still lets sdkmanager install.

ARG NODE_IMAGE=node:22.23.5-bookworm

# --------------------------------------------------------------------- base
FROM ${NODE_IMAGE} AS base

ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      build-essential ca-certificates clang cmake curl file git libclang-dev \
      libssl-dev ninja-build pkg-config unzip xz-utils zip \
 && rm -rf /var/lib/apt/lists/*

ENV RUSTUP_HOME=/usr/local/rustup \
    CARGO_HOME=/usr/local/cargo \
    PATH=/usr/local/cargo/bin:${PATH}

# Rust, with the WebAssembly target the editor needs and the Android target the
# phone build needs
RUN curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs \
  | sh -s -- -y --profile minimal --default-toolchain stable \
      --target wasm32-unknown-unknown \
      --target aarch64-linux-android \
 && rustc --version

# the version must match wasm-bindgen in Cargo.lock; the release ships this
# binary already built (musl, so it runs here too), where `cargo install` would
# spend minutes compiling it
ARG WASM_BINDGEN=0.2.130
RUN curl -fsSL "https://github.com/rustwasm/wasm-bindgen/releases/download/${WASM_BINDGEN}/wasm-bindgen-${WASM_BINDGEN}-x86_64-unknown-linux-musl.tar.gz" \
  | tar -xzC /usr/local/bin --strip-components=1 \
 && wasm-bindgen --version

# ------------------------------------------------------------------ android
FROM base AS android

# the JDK 17 the Android Gradle plugin expects
COPY --from=eclipse-temurin:17-jdk-jammy /opt/java/openjdk /opt/java/openjdk

ENV JAVA_HOME=/opt/java/openjdk \
    ANDROID_HOME=/opt/android-sdk \
    ANDROID_SDK_ROOT=/opt/android-sdk \
    ANDROID_NDK_HOME=/opt/android-sdk/ndk/current \
    NDK_HOME=/opt/android-sdk/ndk/current \
    PATH=/opt/java/openjdk/bin:/opt/android-sdk/cmdline-tools/latest/bin:/opt/android-sdk/platform-tools:/usr/local/cargo/bin:${PATH}

# Google retires package versions, so each is tried newest first and the first
# that installs is used; ndk/current points at the NDK that was picked.
RUN set -eux; \
    mkdir -p /opt/android-sdk/cmdline-tools; \
    curl -fsSL -o /tmp/cmdline-tools.zip \
      https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip; \
    unzip -q /tmp/cmdline-tools.zip -d /opt/android-sdk/cmdline-tools; \
    mv /opt/android-sdk/cmdline-tools/cmdline-tools /opt/android-sdk/cmdline-tools/latest; \
    rm /tmp/cmdline-tools.zip; \
    yes | sdkmanager --licenses > /dev/null 2>&1 || true; \
    platform=""; \
    for p in "platforms;android-37" "platforms;android-36" "platforms;android-35"; do \
      if yes | sdkmanager --install "$p" > /dev/null 2>&1; then platform="$p"; break; fi; \
    done; \
    if [ -z "$platform" ]; then echo "No Android platform could be installed" >&2; exit 1; fi; \
    ndk=""; \
    for n in 29.0.13846066 27.2.12479018 26.3.11579264 26.1.10909125; do \
      if yes | sdkmanager --install "ndk;$n" > /dev/null 2>&1; then ndk="$n"; break; fi; \
    done; \
    if [ -z "$ndk" ]; then echo "No Android NDK could be installed" >&2; exit 1; fi; \
    ln -s "/opt/android-sdk/ndk/$ndk" /opt/android-sdk/ndk/current; \
    echo "Android platform: $platform, Android NDK: $ndk"; \
    sdkmanager --list_installed
