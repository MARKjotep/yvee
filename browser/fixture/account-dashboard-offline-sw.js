const CACHE_NAME = 'yvee-account-dashboard-shell-v1';
const PUBLIC_SHELL = [
  '/account-dashboard/',
  '/account-dashboard/assets/dashboard.7ac31f2b.js',
  '/account-dashboard/assets/dashboard.7ac31f2b.css',
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(PUBLIC_SHELL)));
});

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !PUBLIC_SHELL.includes(url.pathname)) return;
  event.respondWith(caches.open(CACHE_NAME).then(async cache =>
    (await cache.match(request)) ?? fetch(request),
  ));
});
