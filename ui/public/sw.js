// The service worker is what a browser asks for before it installs the editor as
// an app (public/manifest.webmanifest). It keeps no cache on purpose: the editor
// needs its server, and a page is always the newest build, so no request may be
// answered from an older one.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
// Every request goes to the network; the handler is here because a browser looks
// for one before it offers to install the page.
self.addEventListener("fetch", () => {});
