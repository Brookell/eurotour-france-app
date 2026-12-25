// Been There without a signal: once you've opened the app, it opens again on a train or up a
// mountain, with the places and photos you've already seen. The network always comes first for
// anything that changes; saved copies only step in when it can't be reached.
const version = "v1";
const caches_ = { shell: `shell-${version}`, data: `data-${version}`, photos: `photos-${version}` };
const limits = { shell: 160, data: 80, photos: 500 };
const photoHosts = ["thumb.wikimedia.org", "upload.wikimedia.org"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(caches_.shell)
      .then((cache) => cache.add(new Request("/", { cache: "reload" })))
      .catch(() => {})
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  const current = Object.values(caches_);
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => !current.includes(name)).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

// The page's own files were fetched before this worker existed; the page sends their addresses
// so they're kept from the very first visit.
self.addEventListener("message", (event) => {
  const files = Array.isArray(event.data?.keep) ? event.data.keep : [];
  event.waitUntil(
    Promise.all(
      files.map(async (file) => {
        const cache = await caches.open(new URL(file).pathname.startsWith("/api/") ? caches_.data : caches_.shell);
        if (!(await cache.match(file))) await cache.add(file).catch(() => {});
      }),
    ),
  );
});

async function keep(kind, key, response) {
  try {
    const cache = await caches.open(caches_[kind]);
    await cache.put(key, response);
    // Oldest out first, so it never grows without end.
    const keys = await cache.keys();
    for (const old of keys.slice(0, Math.max(0, keys.length - limits[kind]))) await cache.delete(old);
  } catch {
    // No room left on the phone: carry on without a copy.
  }
}

async function networkFirst(event, kind, key, patience) {
  const load = fetch(event.request).then((response) => {
    if (response.ok) event.waitUntil(keep(kind, key, response.clone()));
    return response;
  });
  const saved = await caches.match(key);
  if (!saved) return load;
  // Keeps the worker awake until the fresh copy is in, even after the saved one was shown.
  event.waitUntil(load.catch(() => {}));
  // On a very weak signal, don't leave a blank screen when there's a copy to show.
  return Promise.race([load.catch(() => saved), new Promise((resolve) => setTimeout(() => resolve(saved), patience))]).then((response) => (response.status >= 500 ? saved : response));
}

async function savedFirst(event, kind, load) {
  const saved = await caches.match(event.request.url);
  if (saved) return saved;
  const response = await load();
  if (response.ok) event.waitUntil(keep(kind, event.request.url, response.clone()));
  return response;
}

async function savedThenRefresh(event, kind) {
  const saved = await caches.match(event.request.url);
  const load = fetch(event.request).then((response) => {
    if (response.ok) event.waitUntil(keep(kind, event.request.url, response.clone()));
    return response;
  });
  if (!saved) return load;
  event.waitUntil(load.catch(() => {}));
  return saved;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (url.origin === self.location.origin) {
    if (request.mode === "navigate") {
      // Only the app itself; the admin pages always need the network.
      if (url.pathname === "/") event.respondWith(networkFirst(event, "shell", "/", 5000));
    } else if (url.pathname.startsWith("/_next/static/")) event.respondWith(savedFirst(event, "shell", () => fetch(request)));
    else if (/^\/((style|brand)\/|[^/]+\.(png|svg)$)/.test(url.pathname)) event.respondWith(savedThenRefresh(event, "shell"));
    else if (url.pathname.startsWith("/christmas/")) event.respondWith(savedThenRefresh(event, "photos"));
    else if (["/api/spots", "/api/reviews"].includes(url.pathname)) event.respondWith(networkFirst(event, "data", request.url, 6000));
    // Their address changes whenever the picture does.
    else if (["/api/spot-photo", "/api/spot-avatar", "/api/review-photo"].includes(url.pathname)) event.respondWith(savedFirst(event, "photos", () => fetch(request)));
    return;
  }
  if (url.hostname === "fonts.googleapis.com") event.respondWith(savedThenRefresh(event, "shell"));
  else if (url.hostname === "fonts.gstatic.com") event.respondWith(savedFirst(event, "shell", () => fetch(request)));
  else if (photoHosts.includes(url.hostname))
    event.respondWith(savedFirst(event, "photos", () => fetch(request.url, { mode: "cors", credentials: "omit" }).catch(() => fetch(request))));
});
