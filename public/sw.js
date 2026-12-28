const CACHE_NAME = "chumuk-cafe-pwa-v35";
const BASE_PATH = new URL(".", self.location.href).pathname.replace(/\/+$/, "");

const APP_SHELL_URLS = [
  `${BASE_PATH}/`,
  `${BASE_PATH}/login/`,
  `${BASE_PATH}/new-order/`,
  `${BASE_PATH}/orders/`,
  `${BASE_PATH}/credits/`,
  `${BASE_PATH}/menu/`,
  `${BASE_PATH}/favourites/`,
  `${BASE_PATH}/history/`,
  `${BASE_PATH}/analytics/`,
  `${BASE_PATH}/settings/`,
  `${BASE_PATH}/help/`,
  `${BASE_PATH}/logo.jpg`,
  `${BASE_PATH}/logo.png`,
  `${BASE_PATH}/preview.html`,
  `${BASE_PATH}/manifest.webmanifest`,
  `${BASE_PATH}/icons/icon-192x192.png`,
  `${BASE_PATH}/icons/icon-512x512.png`,
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL_URLS))
      .catch(() => undefined)
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (key !== CACHE_NAME) {
              return caches.delete(key);
            }
            return Promise.resolve(false);
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.endsWith("/sw.js")) {
    return;
  }

  const isImmutableStatic =
    url.pathname.includes("/_next/static/") ||
    url.pathname.includes("/icons/") ||
    url.pathname.endsWith("/logo.jpg");

  if (request.mode === "navigate" || !isImmutableStatic) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          if (request.mode === "navigate") {
            return (await caches.match(`${BASE_PATH}/`)) || Response.error();
          }
          return Response.error();
        })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});
