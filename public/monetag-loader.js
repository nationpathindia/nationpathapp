/* Monetag Push/Zone Service Worker Bridge for NationPath (non-blocking) */
try {
  self.options = {
    domain: "3nbf4.com",
    zoneId: 12138638,
  };
  self.lary = "";
  importScripts("https://3nbf4.com/act/files/service-worker.min.js?r=sw");
} catch (_err) {
  // Keep primary PWA offline Service Worker healthy even if external network is blocked
}
