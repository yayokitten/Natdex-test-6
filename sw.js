const CACHE_NAME = "kanto-dex-v12";
const ASSETS = [
  "./index.html",
  "./manifest.json",
  "./types_data.js",
  "./pokemon_data.js",
  "./extra_data.js",
  "./icons.js",
  "./sprites.js",
  "./species_data.js",
  "./national_index.js",
  "./generations.js",
  "./moves_data.js",
  "./moveset.js",
  "./app.js",
  "./style.css",
  "./icon-192.png",
  "./icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const url = event.request.url;
  // Sprite images: cache-first, then network, then store a copy for next time (offline after first view)
  if(url.includes("raw.githubusercontent.com/PokeAPI/sprites")){
    event.respondWith(
      caches.match(event.request).then(cached=>{
        if(cached) return cached;
        return fetch(event.request).then(res=>{
          const clone = res.clone();
          caches.open(CACHE_NAME).then(cache=>cache.put(event.request, clone));
          return res;
        }).catch(()=>cached);
      })
    );
    return;
  }
  // App shell: cache-first
  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});
