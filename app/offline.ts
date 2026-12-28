// Turns on offline support (public/sw.js) on the real site; never in development, where saved
// copies would hide changes.
export function enableOffline() {
  if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker
    .register("/sw.js")
    .then(() => navigator.serviceWorker.ready)
    .then((registration) => {
      // The app's own files, its fonts, and the public lists it has just loaded.
      const loaded = performance
        .getEntriesByType("resource")
        .map((entry) => new URL(entry.name))
        .filter((url) =>
          url.origin === window.location.origin
            ? /^\/((_next\/static|style|brand)\/|[^/]+\.(png|svg)$|api\/(spots|reviews)$)/.test(url.pathname)
            : ["fonts.googleapis.com", "fonts.gstatic.com"].includes(url.hostname),
        )
        .map((url) => url.href);
      registration.active?.postMessage({ keep: [...new Set(loaded)] });
    })
    .catch(() => {
      // Private windows and old browsers: the app works as before, just not offline.
    });
}
