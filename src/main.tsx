import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App.tsx";
import "./index.css";

if (import.meta.env.PROD) {
  registerSW({ immediate: true });
} else if ("serviceWorker" in navigator) {
  // Local development: never register (or keep) a Service Worker on this
  // origin. A stale production/dev SW precaching /src and /api URLs causes
  // Workbox 504s and outdated-dependency errors; unregister any leftovers.
  void navigator.serviceWorker
    .getRegistrations()
    .then((registrations) => Promise.all(registrations.map((registration) => registration.unregister())))
    .catch(() => {});
}

createRoot(document.getElementById("root")!).render(<App />);
