const CACHE_NAME = "safii-dijital-ilmihal-v186";
const PRECACHE_URLS = [
  "./",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./favicon.ico",
  "./fonts/NotoNaskhArabic-Regular.woff2",
  "./fonts/NotoNaskhArabic-Bold.woff2"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.all(
        PRECACHE_URLS.map((url) =>
          fetch(url, { cache: "no-store" })
            .then((res) => (res && res.status === 200 && !res.redirected ? cache.put(url, res) : null))
            .catch(() => null)
        )
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

function fetchCleanWithTimeout(url, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), timeoutMs);
    fetch(url, { cache: "no-store" })
      .then((res) => { clearTimeout(timer); resolve(res); })
      .catch((err) => { clearTimeout(timer); reject(err); });
  });
}

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const reqUrl = new URL(event.request.url);
  if (reqUrl.origin !== self.location.origin) return;

  // Navigation / HTML: Network-first using clean "./" request (avoids Cloudflare 308 & Safari redirected-response errors)
  if (event.request.mode === "navigate" || reqUrl.pathname.endsWith(".html") || reqUrl.pathname.endsWith("/")) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match("./");
        try {
          const networkRes = cached
            ? await fetchCleanWithTimeout("./", 3000)
            : await fetch("./", { cache: "no-store" });
          if (networkRes && networkRes.status === 200 && !networkRes.redirected && networkRes.type === "basic") {
            cache.put("./", networkRes.clone()).catch(() => {});
            return networkRes;
          }
          return cached || networkRes;
        } catch (err) {
          if (cached) return cached;
          return fetch("./");
        }
      })
    );
    return;
  }

  // Static assets: Cache-first with safe 200 non-redirected caching
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((res) => {
        if (res && res.status === 200 && !res.redirected && res.type === "basic") {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});
