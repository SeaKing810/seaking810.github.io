const cacheName = "firehouse-atlas-edbf68e8fd45168d";
const bundledAssets = [
  "map.css?v=266ff3814a",
  "app.css?v=5a64f33e4f",
  "atlas.css?v=a902b4a308",
  "station.css?v=24c9b9384a",
  "data.js?v=0ba0269a23",
  "nicknames.js?v=8a8dd1898d",
  "house-photos.js?v=fb86981fe5",
  "patches.js?v=3d29ef6ee4",
  "divisions.js?v=32f0199580",
  "companies.js?v=1e92cd0389",
  "battalions.js?v=8b701aed1d",
  "geography.js?v=25351f45b7",
  "facilities.js?v=700545cb2b",
  "buildings.js?v=560a234336",
  "unit-history.js?v=2ee5261a83",
  "history.js?v=656cdee772",
  "boxes.js?v=95dce53a0e",
  "address.js?v=a108d10eeb",
  "map.js?v=c73d692885",
  "app.js?v=79286af807",
  "explore.js?v=730d623fa3",
  "layout.js?v=67a655fef9",
  "offline.js?v=df4a4729dc",
  "roads.json",
  "atlas-door.svg",
  "fonts/BarlowCondensed-Bold.woff2",
  "fonts/BarlowCondensed-SemiBold.woff2"
];
const atlasDocument = new URL("atlas.html", self.registration.scope).href;
const documentPaths = new Set(
  ["./", "index", "index.html", "atlas", "atlas.html"].map(path =>
    new URL(path, self.registration.scope).pathname
  )
);
const assetURLs = new Set(bundledAssets.map(path => new URL(path, self.registration.scope).href));

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    const paths = [atlasDocument, ...bundledAssets];
    await cache.addAll(paths.map(path => new Request(new URL(path, self.registration.scope), {cache:"reload"})));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith("firehouse-atlas-") && key !== cacheName)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function openAtlas(request) {
  try {
    return await fetch(request);
  } catch (networkError) {
    const saved = await caches.match(atlasDocument, {cacheName});
    if (!saved) throw networkError;
    // A host may canonicalize .html URLs. A redirected cached response cannot be
    // replayed as a manual-redirect navigation, so serve a fresh offline response.
    return new Response(saved.body, {
      status:saved.status, statusText:saved.statusText, headers:saved.headers
    });
  }
}

async function loadAsset(request) {
  const saved = await caches.match(request, {cacheName}).catch(() => undefined);
  return saved || fetch(request);
}

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate" && documentPaths.has(url.pathname)) {
    event.respondWith(openAtlas(request));
  } else if (assetURLs.has(url.href)) {
    event.respondWith(loadAsset(request));
  }
});
