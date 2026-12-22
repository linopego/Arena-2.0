// Tiene una copia del sito sul computer, così si apre anche senza rete.
const CACHE = "regia-v1";
const PAGES = ["/", "/output"];

async function store(path, response) {
  const cache = await caches.open(CACHE);
  const html = await response.clone().text();
  const assets = [...new Set(html.match(/\/_next\/static\/[^"'\\\s<>]+/g) ?? [])];
  await Promise.all(assets.map(async (url) => (await cache.match(url)) || cache.add(url)));
  // La pagina si salva per ultima: mai una pagina nuova senza i suoi file.
  await cache.put(path, response);
}

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    Promise.all(
      PAGES.map(async (path) => {
        const response = await fetch(path);
        if (!response.ok || response.redirected) throw new Error(`Pagina ${path} non disponibile`);
        await store(path, response);
      }),
    ),
  );
});

self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

async function page(event, path) {
  const saved = await caches.match(path);
  const network = fetch(event.request).then((response) => {
    if (response.ok && !response.redirected) event.waitUntil(store(path, response.clone()).catch(() => {}));
    return response;
  });
  if (!saved) return network;
  // Wi-Fi collegato ma senza internet: non restare in attesa.
  const timeout = new Promise((resolve) => setTimeout(resolve, 2500, saved));
  return Promise.race([network.catch(() => saved), timeout]);
}

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (event.request.mode === "navigate" && PAGES.includes(url.pathname)) {
    event.respondWith(page(event, url.pathname));
  } else if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(caches.match(event.request).then((saved) => saved ?? fetch(event.request)));
  }
});
