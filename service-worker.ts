/// <reference lib="webworker" />

// FIX: Cast `self` to `ServiceWorkerGlobalScope` to resolve type conflicts
// between the DOM and Web Worker environments. This ensures that service
// worker-specific APIs like `self.clients` and `self.skipWaiting` are available
// without causing redeclaration errors.
const swScope = self as unknown as ServiceWorkerGlobalScope;

const CACHE_NAME = 'dream-weight-cache-v1';
const urlsToCache = [
  '/',
  '/index.html',
  '/index.tsx',
  '/App.tsx',
  '/types.ts',
  '/constants.ts',
  '/components/Header.tsx',
  '/components/Hero.tsx',
  '/components/ProductGrid.tsx',
  '/components/Footer.tsx',
  '/components/WhatsAppButton.tsx',
  '/components/PasswordModal.tsx',
  '/components/AdminPanel.tsx',
  '/components/ProductCard.tsx',
  '/components/Icons.tsx',
  'https://cdn.tailwindcss.com',
  'https://aistudiocdn.com/react@^19.1.1',
  'https://aistudiocdn.com/react-dom@^19.1.1/',
  'https://aistudiocdn.com/react@^19.1.1/'
];

swScope.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        console.log('Opened cache');
        // Use addAll with a catch block to handle potential failures gracefully
        return cache.addAll(urlsToCache).catch(error => {
          console.error('Failed to cache all URLs:', error);
        });
      })
  );
});

swScope.addEventListener('fetch', (event) => {
  event.respondWith(
    caches.match(event.request)
      .then((response) => {
        // Cache hit - return response
        if (response) {
          return response;
        }
        // Not in cache - fetch from network
        return fetch(event.request);
      }
    )
  );
});

swScope.addEventListener('activate', (event) => {
  const cacheWhitelist = [CACHE_NAME];
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheWhitelist.indexOf(cacheName) === -1) {
            console.log('Deleting old cache:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    }).then(() => swScope.clients.claim())
  );
});

swScope.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    swScope.skipWaiting();
  }
});