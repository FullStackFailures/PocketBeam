'use strict';
const CACHE = 'pocketbeam-static-v3-2-2-brand1';
const ASSETS = ['/', '/styles.css', '/theme-init.js', '/app.js', '/manifest.webmanifest', '/icon.svg', '/vendor/qrcode-generator.js', '/fonts/geist-latin-wght-normal.woff2', '/fonts/bricolage-grotesque-latin-wght-normal.woff2', '/fonts/geist-mono-latin-400-normal.woff2', '/fonts/geist-mono-latin-500-normal.woff2'];
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.pathname.startsWith('/api/') || url.pathname.startsWith('/d/')) return;
  event.respondWith(fetch(event.request).then((response) => {
    if (response.ok && url.origin === self.location.origin) {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put(event.request, copy));
    }
    return response;
  }).catch(() => caches.match(event.request).then((cached) => cached || caches.match('/'))));
});
