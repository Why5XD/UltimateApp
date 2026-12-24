// Offline support. Bump VERSION on every release so phones pick up the update.
const VERSION = '0.29.0';
const SHELL = 'ua-shell-' + VERSION;
// Exercise drawings have their own cache (big, kept across app versions). Bump DRAW_VERSION (here AND in js/core.js)
// whenever drawing files are changed or replaced under the same name, or phones keep showing the old picture.
const DRAW_VERSION = '3';
const DRAWINGS = 'ua-drawings-' + DRAW_VERSION;
const CORE = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/core.js', 'js/data.js', 'js/ui.js', 'js/view-progress.js', 'js/view-food.js', 'js/view-train.js', 'js/view-settings.js', 'js/native.js', 'js/scan.js', 'js/activity.js', 'js/habits.js', 'js/meals.js', 'js/plan.js', 'js/shop.js', 'js/recipes.js', 'js/view-tools.js', 'js/ai.js', 'js/ai-food.js', 'js/ai-coach.js', 'js/ai-skills.js', 'js/coach.js', 'js/target.js', 'js/tour.js', 'js/i18n.js', 'data/i18n/da.json', 'data/i18n/fa.json', 'data/i18n/exercises-da.json', 'data/i18n/exercises-fa.json', 'data/i18n/foods-fa.json', 'fonts/vazirmatn.woff2', 'data/habit-icons.json', 'data/foods/off-dk.json', 'data/foods/takeaway.json', 'data/foods/persian.json', 'data/foods/coffee.json', 'data/foods/like-map.json', 'data/foods/peruvian.json', 'data/supplements.json', 'js/lib/zxing.min.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png',
  'fonts/caveat.woff2', 'fonts/courier-prime.woff2', 'fonts/courier-prime-bold.woff2', 'fonts/archivo-black.woff2', 'css/christmas.css', 'css/halloween.css',
  'data/foods/foods.json', 'data/foods/everyday.json', 'data/food-icons.json', 'data/sport-icons.json', 'data/exercises/extra-drawings.json', 'data/exercises/aliases.json', 'data/exercises/exercises-drawn.json', 'data/exercises/exercises-extra.json', 'data/exercises/exercises-more.json', 'data/exercises/versions.json', 'data/muscle-map/muscle-map.json',
  'js/program.js', 'js/program-words.js', 'js/program-import.js', 'js/ai-program.js', 'js/ai-recipe.js', 'js/fits.js', 'js/sweat.js', 'js/follow.js',
];
// Fingerprints of the big files (data, fonts, icons, libraries), written by tools/release/hashes.py before every release.
// An update copies a file from the phone's previous copy when its fingerprint is unchanged, so a normal update downloads
// ~200 KB of code instead of ~2.7 MB (0.25.0). Code (js/css/html) is always downloaded fresh.
const HASH = {"data/i18n/da.json":"224994e643f0d242","data/i18n/fa.json":"a7648fbc0d68d059","data/i18n/exercises-da.json":"2d6fc21198a709b6","data/i18n/exercises-fa.json":"e20153db648945ef","data/i18n/foods-fa.json":"fee836181d4b708c","fonts/vazirmatn.woff2":"4e3fa217d38fdafc","data/habit-icons.json":"c1c7fe4e1b0ee1af","data/foods/off-dk.json":"5e20f51f8d3b805f","data/foods/takeaway.json":"7d7c9a6f5b63e210","data/foods/persian.json":"b0d978ae7fba0ebf","data/foods/coffee.json":"c8e3a8a82e4b88b7","data/foods/like-map.json":"7e0ece76c6f59fc7","data/foods/peruvian.json":"a2a737b91a641307","data/supplements.json":"902a98750b47b062","js/lib/zxing.min.js":"f5ae56e04ad734ea","icons/icon.svg":"207bfa2c3d7eb299","icons/icon-192.png":"ef7bf80e56d2ceda","icons/icon-512.png":"ee3ceef7aee12f2a","fonts/caveat.woff2":"d469014fd35b5879","fonts/courier-prime.woff2":"6c815392c4fdfb8d","fonts/courier-prime-bold.woff2":"4ad3832a2b1923be","fonts/archivo-black.woff2":"25f33e61cf995abd","data/foods/foods.json":"f8d1d40cdbd5ee75","data/foods/everyday.json":"6e253788c3a04a8f","data/food-icons.json":"c75af64937f44e2c","data/sport-icons.json":"66fa8c6e286986cf","data/exercises/extra-drawings.json":"2c5b9c5cdc90f0ec","data/exercises/aliases.json":"500c630447175b16","data/exercises/exercises-drawn.json":"6d99da0313d5ad4c","data/exercises/exercises-extra.json":"b6aa12d07d112976","data/exercises/exercises-more.json":"2e3e4a9c6c169f4f","data/exercises/versions.json":"596309fd243419a8","data/muscle-map/muscle-map.json":"309dfd88d65c2934"};
// All files or nothing: if one file fails to download (bad mobile network), the install fails and the old version
// (with its complete offline copy) stays in charge; the phone tries again next time. A half-installed update would
// delete the old copy and leave the app stuck on "Loading…" offline. Each file gets 3 tries.
const fetchTry = async (c, u) => { for (let i = 0; ; i++) { try { return await c.add(new Request(u, { cache: 'reload' })); } catch (err) { if (i >= 2) throw err; await new Promise(r => setTimeout(r, 1500 * (i + 1))); } } };
const HASH_KEY = '__hash.json'; // each shell cache keeps the fingerprints of its files
async function oldCopies() { // [{ cache, hash }] of earlier complete versions on the phone, newest first
  const out = [];
  for (const k of (await caches.keys()).filter(k => k.startsWith('ua-shell-') && k !== SHELL).reverse()) {
    try { const c = await caches.open(k), r = await c.match(HASH_KEY); if (r) out.push({ cache: c, hash: await r.json() }); } catch { /* skip a broken copy */ }
  }
  return out;
}
async function install() {
  const c = await caches.open(SHELL), old = await oldCopies();
  let reused = 0;
  await Promise.all(CORE.map(async u => {
    const h = HASH[u];
    if (h) for (const o of old) if (o.hash[u] === h) {
      const r = await o.cache.match(u);
      if (r) { await c.put(u, r); reused++; return; }
    }
    await fetchTry(c, u);
  }));
  await c.put(HASH_KEY, new Response(JSON.stringify(HASH), { headers: { 'content-type': 'application/json' } }));
  return reused;
}
self.addEventListener('install', e => {
  e.waitUntil(install().then(() => self.skipWaiting()).catch(err => caches.delete(SHELL).then(() => { throw err; })));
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
