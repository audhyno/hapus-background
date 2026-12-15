// Simpan berkas aplikasi supaya bisa dipakai tanpa internet.
// Model AI disimpan sendiri oleh ai.js (Cache "hapus-bg-model-v1"), jadi tidak ditangani di sini.
const VERSI = 'hapus-bg-v1';
const INTI = ['./', 'index.html', 'app.js', 'ai.js', 'olah.js', 'zip.js', 'manifest.webmanifest', 'font/manrope.woff2',
  'ikon/ikon.svg', 'ikon/ikon-192.png', 'contoh/coffee.jpg', 'contoh/astronaut.jpg', 'contoh/chelsea.jpg',
  'vendor/ort/ort.wasm.min.mjs', 'vendor/ort/ort-wasm-simd-threaded.mjs', 'vendor/ort/ort-wasm-simd-threaded.wasm'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSI).then(c => c.addAll(INTI)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(k => Promise.all(k.filter(n => n.startsWith('hapus-bg-v') && n !== VERSI).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || url.pathname.includes('/model/')) return;
  // pustaka, font, gambar contoh: cache dulu
  if (/\/(vendor|font|contoh|ikon)\//.test(url.pathname)) {
    e.respondWith(caches.match(req, {ignoreSearch: true}).then(ada => ada || fetch(req).then(r => {
      if (r.ok) { const s = r.clone(); caches.open(VERSI).then(c => c.put(req, s)); }
      return r;
    })));
    return;
  }
  // halaman & skrip aplikasi: jaringan dulu, cadangan dari cache
  e.respondWith(fetch(req).then(r => {
    if (r.ok) { const s = r.clone(); caches.open(VERSI).then(c => c.put(req, s)); }
    return r;
  }).catch(async () => (await caches.match(req, {ignoreSearch: true})) || (req.mode === 'navigate' ? caches.match('index.html') : Response.error())));
});
