const CACHE = 'super-day-shell-dev';
const VERSION = 'dev';
const ROOT = new URL('./', self.location.href);
const SHELL = ['./', './index.html', './src/app.js', './src/styles.css', './src/lib/domain.js', './src/lib/api.js', './src/lib/auth.js', './src/lib/appearance.js', './src/lib/viewport.js', './src/lib/workspace.js', './src/lib/notes.js', './src/lib/form-drafts.js', './src/lib/workspace-store.js', './src/lib/calendar-reminders.js', './src/lib/roadmap-drag.js', './src/lib/roadmap-voice.js', './src/lib/idea-voice.js', './src/lib/calendar-voice.js', './src/lib/vn-lunar.js', './src/lib/vn-lunar-data.js', './src/lib/daily-opening.js', './src/lib/opening-story.js', './src/lib/daily-places.js', './src/lib/opening-shatter.js', './src/lib/reflection-voice.js', './src/lib/voice-drafts.js', './fonts/BeVietnamPro-Regular.woff2', './fonts/BeVietnamPro-Medium.woff2', './fonts/BeVietnamPro-SemiBold.woff2', './fonts/BeVietnamPro-Bold.woff2', './fonts/BeVietnamPro-ExtraBold.woff2', './fonts/Gelasio-latin.woff2', './fonts/Gelasio-vietnamese.woff2', './fonts/Gelasio-italic-latin.woff2', './fonts/Gelasio-italic-vietnamese.woff2', './src/lib/push.js', './vendor/supabase.js', './config.js', './manifest.webmanifest?v=wordmark-1', './icons/wordmark/favicon-32.png', './icons/wordmark/favicon-48.png', './icons/wordmark/icon-192.png', './icons/wordmark/icon-512.png', './icons/wordmark/maskable-512.png', './icons/wordmark/apple-touch-icon.png'];
self.addEventListener('install', event => { event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL.map(p => { const url = new URL(p, ROOT); if (/\.(js|css)$/.test(url.pathname) && !url.pathname.endsWith('/config.js')) url.searchParams.set('v', VERSION); return new Request(url.href, { cache: 'reload' }); }))).then(() => self.skipWaiting())); });
self.addEventListener('activate', event => { event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('super-day-shell-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', event => {
  const req = event.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== ROOT.origin || !url.pathname.startsWith(ROOT.pathname) || url.pathname.includes('/push/')) return;
  // Only cache public application files. Supabase API and personal records never pass this filter.
  if (url.pathname.endsWith('/config.js')) { event.respondWith(fetch(req, { cache: 'no-cache' }).then(async response => { if (response.ok) { const cache = await caches.open(CACHE); await cache.put(req, response.clone()); } return response; }).catch(() => caches.match(req))); return; }
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req, { cache: 'no-cache' }).then(async response => { if (response.ok) { const cache = await caches.open(CACHE); await cache.put(ROOT.href, response.clone()); } return response; }).catch(() => caches.match(ROOT.href))); return;
  }
  event.respondWith(caches.match(req).then(cached => cached || fetch(req).then(async response => { if (response.ok) { const cache = await caches.open(CACHE); await cache.put(req, response.clone()); } return response; })));
});
