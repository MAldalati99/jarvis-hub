// Minimal service worker so Android offers "Install app".
// It does not cache anything: Jarvis always talks to the server.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
