import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
// The app's one version: the one the release tag and the shell report.
import tauri from "../src-tauri/tauri.conf.json";

// Cross-origin isolation lets the on-device AI models use threads
// (SharedArrayBuffer); the Tauri app sends the same headers.
const isolation = { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" };

// The dev server has no /api or /cloud of its own. Run Yes's server beside it
// (PORT=8787 node server/main.mjs) and the page's API and account calls go
// there, as they do in the container, and accounts land in its SQLite database.
// YES_API points this at another port. The host is passed through unchanged,
// which is what lets the server's same-origin check accept the page.
const api = process.env.YES_API || "http://127.0.0.1:8787";
const proxy = {
  "/api": { target: api },
  "/cloud": { target: api },
  "/admin": { target: api },
};

// Shared by the browser build and the Tauri shells (desktop + mobile).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The repository's .env is the one file for every VITE_ value; only the
  // VITE_ names reach the page.
  envDir: "..",
  clearScreen: false,
  server: { port: 1420, strictPort: true, host: process.env.TAURI_DEV_HOST || false, headers: isolation, proxy },
  preview: { headers: isolation, proxy },
  worker: { format: "es" },
  build: { target: "es2022", sourcemap: true },
  // The version a page reports outside the Tauri shells (lib/updateCheck);
  // inside them the installed build's own version is authoritative.
  define: { __APP_VERSION__: JSON.stringify(tauri.version) },
  envPrefix: ["VITE_", "TAURI_ENV_"],
});
