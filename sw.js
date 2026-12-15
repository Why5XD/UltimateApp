// Offline support. Bump VERSION on every release so phones pick up the update.
const VERSION = '0.24.0';
const SHELL = 'ua-shell-' + VERSION;
// Exercise drawings have their own cache (big, kept across app versions). Bump DRAW_VERSION (here AND in js/core.js)
// whenever drawing files are changed or replaced under the same name, or phones keep showing the old picture.
const DRAW_VERSION = '3';
const DRAWINGS = 'ua-drawings-' + DRAW_VERSION;
const CORE = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/core.js', 'js/data.js', 'js/ui.js', 'js/view-progress.js', 'js/view-food.js', 'js/view-train.js', 'js/view-settings.js', 'js/native.js', 'js/scan.js', 'js/activity.js', 'js/habits.js', 'js/meals.js', 'js/view-tools.js', 'js/ai.js', 'js/ai-food.js', 'js/ai-coach.js', 'js/ai-skills.js', 'js/coach.js', 'js/target.js', 'js/i18n.js', 'data/i18n/da.json', 'data/i18n/fa.json', 'data/i18n/exercises-da.json', 'data/i18n/exercises-fa.json', 'data/i18n/foods-fa.json', 'fonts/vazirmatn.woff2', 'data/habit-icons.json', 'data/foods/off-dk.json', 'data/foods/takeaway.json', 'data/foods/persian.json', 'data/foods/coffee.json', 'data/foods/like-map.json', 'data/foods/peruvian.json', 'data/supplements.json', 'js/lib/zxing.min.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png',
  'fonts/caveat.woff2', 'fonts/courier-prime.woff2', 'fonts/courier-prime-bold.woff2',
  'data/foods/foods.json', 'data/foods/everyday.json', 'data/food-icons.json', 'data/sport-icons.json', 'data/exercises/extra-drawings.json', 'data/exercises/aliases.json', 'data/exercises/exercises-drawn.json', 'data/exercises/exercises-extra.json', 'data/exercises/exercises-more.json', 'data/exercises/versions.json', 'data/muscle-map/muscle-map.json',
  'js/program.js', 'js/program-words.js', 'js/program-import.js', 'js/ai-program.js',
];
// All files or nothing: if one file fails to download (bad mobile network), the install fails and the old version
// (with its complete offline copy) stays in charge; the phone tries again next time. A half-installed update would
// delete the old copy and leave the app stuck on "Loading…" offline. Each file gets 3 tries.
const fetchTry = async (c, u) => { for (let i = 0; ; i++) { try { return await c.add(new Request(u, { cache: 'reload' })); } catch (err) { if (i >= 2) throw err; await new Promise(r => setTimeout(r, 1500 * (i + 1))); } } };
self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => Promise.all(CORE.map(u => fetchTry(c, u)))).then(() => self.skipWaiting())
    .catch(err => caches.delete(SHELL).then(() => { throw err; })));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => (k.startsWith('ua-shell-') && k !== SHELL) || (k.startsWith('ua-drawings') && k !== DRAWINGS)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.includes('/download/')) return; // the Android app file is never cached
  const isDrawing = url.pathname.includes('/data/exercises/drawings/');
  e.respondWith((async () => {
    const cache = await caches.open(isDrawing ? DRAWINGS : SHELL);
    const hit = (await cache.match(e.request, { ignoreSearch: true })) || (await caches.match(e.request, { ignoreSearch: true })); // any version's copy beats nothing
    if (hit) return hit;
    try {
      const res = await fetch(e.request);
      if (res.ok) cache.put(e.request, res.clone());
      return res;
    } catch (err) {
      if (e.request.mode === 'navigate') return (await cache.match('index.html')) || (await caches.match('index.html')) || Response.error();
      return Response.error();
    }
  })());
});
