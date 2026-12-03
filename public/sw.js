/**
 * sw.js — Future Property Holdings Service Worker
 * Strategy: Cache-first for static assets, Network-first for API calls.
 */
'use strict';

const CACHE_NAME    = 'fph-v4';
const API_CACHE     = 'fph-api-v1';
const OFFLINE_PAGE  = '/index.html';

// Core app shell assets to pre-cache on install
const PRECACHE_ASSETS = [
  '/',
  '/index.html',
  '/dashboard.html',
  '/css/styles.css',
  '/css/site-extras.css',
  '/js/config.js',
  '/js/app.js',
  '/js/auth.js',
  '/js/biometric.js',
  '/js/dashboard.js',
];

// ── Install: pre-cache all static assets ──────────────────────
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(async cache => {
        await Promise.all(PRECACHE_ASSETS.map(async asset => {
          try {
            const response = await fetch(asset);
            if (!response.ok) {
              console.warn(`SW precache skipped ${asset}: HTTP ${response.status}`);
              return;
            }
            await cache.put(asset, response);
          } catch (error) {
            console.warn(`SW precache skipped ${asset}: ${error.message}`);
          }
        }));
        return self.skipWaiting();
      })
  );
});

// ── Activate: remove old caches ───────────────────────────────
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(k => k !== CACHE_NAME && k !== API_CACHE)
          .map(k => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

// ── Fetch: route requests ─────────────────────────────────────
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Don't intercept non-GET or cross-origin (except fonts)
  if (request.method !== 'GET') return;
  if (url.origin !== location.origin && !url.hostname.includes('fonts.g')) return;

  // API calls → Network-first, fallback to nothing (let app handle offline)
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(networkFirst(request));
    return;
  }

  // Images and fonts rarely change → cache-first (fast, works offline).
  if (url.pathname.startsWith('/images/') || url.hostname.includes('fonts.g')) {
    event.respondWith(cacheFirst(request));
    return;
  }

  // Pages, scripts and styles → network-first, so a new deploy reaches users
  // straight away. The cache is only the offline fallback.
  event.respondWith(staticNetworkFirst(request));
});

async function staticNetworkFirst(request) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(CACHE_NAME);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await caches.match(request);
    if (cached) return cached;
    if (request.mode === 'navigate') {
      return (await caches.match(OFFLINE_PAGE)) || new Response('Offline', { status: 503 });
    }
    return new Response('Offline', { status: 503 });
  }
}

// ── Cache-first strategy ──────────────────────────────────────
async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(CACHE_NAME);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    // Offline fallback for navigation requests
    if (request.mode === 'navigate') {
      return (await caches.match(OFFLINE_PAGE)) || new Response('Offline', { status: 503 });
    }
    return new Response('Offline', { status: 503 });
  }
}

// ── Network-first strategy ────────────────────────────────────
async function networkFirst(request) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(API_CACHE);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await caches.match(request);
    return cached || new Response(
      JSON.stringify({ success: false, message: 'You are offline' }),
      { status: 503, headers: { 'Content-Type': 'application/json' } }
    );
  }
}