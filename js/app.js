// App shell: start-up, navigation (Progress | Food | Train, Settings behind the gear), theme, rest timer, updates.
import { autoBackup } from './native.js';
import { setLang, t, tn, locale } from './i18n.js';
import { h, $, db, today, loadSettings, saveSettings, settings, APP_VERSION } from './core.js';
import { data, dataReady, warmDrawings, upgradeChainRows } from './data.js';
import { toast, closeAllSheets, backable } from './ui.js';
import { progressView, onboarding, weighSheet, followTexts } from './view-progress.js';
import { foodView, openAddFood, openScan, relogSheet } from './view-food.js';
import { trainView, startNext, wName } from './view-train.js';
import { toolsView } from './view-tools.js';
import { native, pushWidgets, setBars } from './native.js';
import { syncWidgetTaps, activeHabits, habitsSheet, loadSupplements } from './habits.js';
import { loadShop } from './data.js';
import { loadRecipes } from './recipes.js';
import { settingsView } from './view-settings.js';

export const state = { tab: 'progress', back: 'progress', foodDate: today() };
export const TABS = [
  { id: 'progress', label: 'Progress', icon: '<path d="M3 20h18M6 16l4-5 4 3 5-8"/>', view: progressView },
  { id: 'food', label: 'Food', icon: '<path d="M12 7c-2-3-7-2-7 3 0 5 3 10 7 10s7-5 7-10c0-5-5-6-7-3z"/><path d="M12 7c0-2 1-4 3-5"/>', view: foodView },
  { id: 'train', label: 'Train', icon: '<path d="M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12"/>', view: trainView },
  { id: 'tools', label: 'Tools', icon: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h2M12 11h2M16 11h0M8 15h2M12 15h2M8 18.5h2M12 18.5h2M16 15v3.5"/>', view: toolsView }, // 0.18.0: calculators
];
// tab labels stay English here; translated when drawn: t(tab.label)
const VIEWS = { ...Object.fromEntries(TABS.map(tb => [tb.id, tb.view])), settings: settingsView };

let rendering = Promise.resolve();
export function refresh() { rendering = rendering.then(render).catch(e => { console.error(e); toast(t('Something went wrong showing this screen.'), 'warn');
  // keep a way out: Settings (import a good backup, export what is there) is always reachable
  if (state.tab !== 'settings') $('#view').replaceChildren(h('div', { class: 'view' }, h('section', { class: 'card' }, h('p', {}, t('Something went wrong showing this screen.')),
    h('button', { class: 'btn block', onclick: () => openSettings() }, t('Settings'))))); }); return rendering; }
// Settings is a screen, but Android Back closes it like a sheet (owner rule: Back never leaves the app from inside)
let releaseSettings = null;
export function go(tab) {
  if (tab !== 'settings' && releaseSettings) { const r = releaseSettings; releaseSettings = null; r(); }
  state.tab = tab; window.scrollTo(0, 0); return refresh();
}
export function openSettings() {
  if (state.tab !== 'settings') { state.back = state.tab; releaseSettings = backable(() => { releaseSettings = null; go(state.back || 'progress'); }); }
  return go('settings');
}
export function closeSettings() { return go(state.back || 'progress'); }

// The day can change while the app stays open and visible: Food then follows to the new day.
let lastDay = today();
const pulseLeft = new Set(); // tabs whose main button still glows once after the quick tour
async function render() {
  if (today() !== lastDay) { if (state.foodDate === lastDay) state.foodDate = today(); lastDay = today(); }
  const y = window.scrollY;
  const root = h('div', { class: 'view' });
  root.fab = null; // a view can set a floating action button
  // the tab bar is drawn first: a screen that fails to draw must never take away the way to the other tabs (and Settings)
  drawNav();
  if (state.tab !== 'progress' || data.loaded) await dataReady(); // 0.25.0: Progress first, the big lists right after
  await VIEWS[state.tab](root);
  // 0.29.0: right after the quick tour, the main button of each tab glows once (CSS only, nothing over the page)
  if (pulseLeft.delete(state.tab)) { const el = root.querySelector('[data-tour]'); if (el) el.classList.add('tour-pulse'); }
  $('#view').replaceChildren(root);
  $('#fab').replaceChildren(...(root.fab ? [root.fab] : []));
  await drawRunning();
  drawRest();
  document.body.classList.toggle('has-fab', !!root.fab);
  window.scrollTo(0, y);
  pushWidgets();
}
function drawNav() {
  $('#nav').replaceChildren(...TABS.map(tb => h('button', { class: tb.id === state.tab ? 'on' : '', onclick: () => go(tb.id), 'aria-label': t(tb.label), 'aria-current': tb.id === state.tab ? 'page' : null },
    h('span', { html: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${tb.icon}</svg>` }), t(tb.label))));
}

// A running workout stays visible on every other screen.
let runTick;
async function drawRunning() {
  clearInterval(runTick);
  const active = (await db.all('workouts')).find(x => !x.finished);
  if (!active) stopRest(); // workout finished or discarded: no rest timer left behind
  const w = state.tab === 'train' ? null : active;
  const el = $('#running');
  document.body.classList.toggle('has-running', !!w);
  if (!w) return el.replaceChildren();
  const draw = () => {
    const mins = Math.max(0, Math.round((Date.now() - w.start) / 60000));
    const sets = w.items.reduce((a, it) => a + it.sets.filter(s => s.done).length, 0);
    el.replaceChildren(h('button', { class: 'running', onclick: () => go('train') },
      h('i', { class: 'pulse' }), h('span', { class: 'grow' }, h('bdi', {}, h('b', {}, wName(w))), ' · ' + t('{n} min', { n: mins }) + ' · ' + tn(sets, '{n} set done', '{n} sets done'), h('span', { class: 'rest-left' })), h('b', { class: 'open' }, t('Open ›'))));
    drawRest();
  };
  draw(); runTick = setInterval(draw, 30000);
}

/* ---------- Theme: light, dark or follow the phone ---------- */
const darkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
// Looks ("style"), each in light and dark: clean, logbook, and the seasonal christmas + halloween (0.25.1)
const BAR_COLOURS = { clean: { light: '#f2f3f7', dark: '#111214' }, logbook: { light: '#f3ecdc', dark: '#1d1b17' },
  christmas: { light: '#e8eff7', dark: '#0c1020' }, halloween: { light: '#f6ead8', dark: '#120d16' } };
export function applyTheme() {
  const dark = settings.theme === 'dark' || (settings.theme === 'auto' && darkQuery && darkQuery.matches);
  const style = BAR_COLOURS[settings.style] ? settings.style : 'clean';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.dataset.style = style;
  // top status bar colour (Android). The bottom navigation bar of an installed app is set by Android/Chrome.
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) meta.content = BAR_COLOURS[style][dark ? 'dark' : 'light'];
  setBars(dark, BAR_COLOURS[style][dark ? 'dark' : 'light']); // Android app: status bar + bottom button bar
  // 0.25.1: remembered for index.html's first paint (no white flash before the dark / seasonal background)
  try { localStorage.setItem('lifestyle.look', JSON.stringify({ s: style, t: settings.theme || 'light' })); } catch {}
}
darkQuery && darkQuery.addEventListener && darkQuery.addEventListener('change', applyTheme);

/* ---------- Rest timer ---------- */
let restEnd = 0, restTotal = 0, restTick, restEx = null, warned = false;
// 0.20.2: the countdown survives a reload (Android often reloads the app in the background mid-rest)
const keepRest = () => { try { if (restEnd) localStorage.setItem('lifestyle.rest', JSON.stringify({ end: restEnd, total: restTotal, ex: restEx })); else localStorage.removeItem('lifestyle.rest'); } catch {} };
// 0.25.0: each exercise has its own rest time (view-train restFor); − / + in the timer changes it for next time too
export function startRest(seconds, end, exId = null) {
  restTotal = seconds; restEnd = end || Date.now() + seconds * 1000; restEx = exId; warned = Date.now() > restEnd - 10500; keepRest();
  clearInterval(restTick); restTick = setInterval(drawRest, 250); drawRest();
}
function resumeRest() {
  let r = null; try { r = JSON.parse(localStorage.getItem('lifestyle.rest') || 'null'); } catch {}
  if (r && r.end > Date.now() && r.total > 0) startRest(r.total, r.end, r.ex || null); else { restEnd = 0; keepRest(); }
}
let rememberT;
function changeRest(sec) {
  const left = (restEnd - Date.now()) / 1000;
  if (sec < 0 && left + sec < 1) return stopRest();
  restEnd += sec * 1000; restTotal = Math.max(10, restTotal + sec); if (sec > 0 && left + sec > 10.5) warned = false; keepRest(); drawRest();
  // remembered for this exercise once the taps stop (5 × +15 s = one save)
  clearTimeout(rememberT); const ex = restEx, tot = restTotal;
  if (ex) rememberT = setTimeout(() => import('./view-train.js').then(m => m.rememberRest(ex, tot)).catch(() => {}), 800);
}
function stopRest() {
  clearInterval(restTick); restEnd = 0; keepRest();
  $('#rest').replaceChildren(); $('#rest').classList.remove('on');
  const slot = $('#rest-slot'); if (slot) slot.replaceChildren();
  const r = $('#running .rest-left'); if (r) r.textContent = '';
}
// During a workout the rest countdown sits inside the "Now" card on Train (#rest-slot), and inside the
// running-workout bar on the other screens. It never floats over the page.
export const mmss = s => `${Math.floor(s / 60).toLocaleString(locale())}:${(s % 60).toLocaleString(locale(), { minimumIntegerDigits: 2 })}`; // 1:05 (Persian digits in Persian)
function drawRest() {
  if (!restEnd) return;
  const left = Math.ceil((restEnd - Date.now()) / 1000);
  if (left <= 0) { stopRest(); if (navigator.vibrate && settings.restBuzz !== false) navigator.vibrate([200, 100, 200]); toast(t('Rest is over. Next set!')); return; }
  // a short buzz 10 s before the end, so the next set can be ready (Settings → Preferences can switch both buzzes off)
  if (left <= 10 && !warned) { warned = true; if (navigator.vibrate && settings.restWarn !== false && restTotal > 20) navigator.vibrate(120); }
  const slot = $('#rest-slot');
  if (slot) {
    let box = slot.querySelector('.restbox');
    if (!box) {
      box = h('div', { class: 'restbox' },
        h('div', { class: 'rest-bar' }, h('i')),
        h('div', { class: 'rest-row' }, h('span', {}, t('Rest')), h('b', { class: 'rest-time' }),
          h('button', { class: 'chip', 'aria-label': t('15 seconds less rest'), onclick: () => changeRest(-15) }, t('−15 s')),
          h('button', { class: 'chip', 'aria-label': t('15 seconds more rest'), onclick: () => changeRest(15) }, t('+15 s')),
          h('button', { class: 'chip', onclick: stopRest }, t('Skip'))));
      slot.replaceChildren(box);
    }
    box.querySelector('.rest-time').textContent = mmss(left);
    box.querySelector('.rest-bar i').style.width = (left / restTotal) * 100 + '%';
    return;
  }
  const small = $('#running .rest-left');
  if (small) small.textContent = ' · ' + t('rest {time}', { time: mmss(left) });
}

/* ---------- Offline + updates ---------- */
// 0.22.2 (the 0.22.1 flashlight fix never reached the owner's phone): the Android app and an installed web app can stay
// open in the background for days, and the browser only looks for a new version when a page is OPENED. So the app now
// looks again every time it comes back to the front (at most every 10 minutes), and a ready update loads by itself:
// right away when the app was just opened / brought back and not touched yet, else the next time it comes back.
// Only when nothing is open (no sheet, no typing): everything is saved in the phone's database, the tab is kept.
let swReg = null, updateReady = false, lastCheck = Date.now(), returnedAt = Date.now(), touchedAt = 0;
document.addEventListener('pointerdown', () => { touchedAt = Date.now(); }, true);
const quiet = () => !document.querySelector('.sheet-wrap.open') && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement && document.activeElement.tagName) || '');
function reloadForUpdate() {
  // never more than once in 10 minutes (a web host that briefly serves two versions must not make the app reload again and again)
  try {
    if (Date.now() - Number(localStorage.getItem('lifestyle.autoReload') || 0) < 600000) return false;
    localStorage.setItem('lifestyle.autoReload', String(Date.now()));
    sessionStorage.setItem('reopen', state.tab === 'settings' ? 'settings' : 'tab:' + state.tab);
  } catch { return false; }
  location.reload(); return true;
}
function checkForUpdate() {
  if (!swReg || Date.now() - lastCheck < 600000) return;
  lastCheck = Date.now(); swReg.update().catch(() => {});
}
function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  navigator.serviceWorker.register('sw.js').then(reg => {
    swReg = reg;
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      nw && nw.addEventListener('statechange', () => {
        if (nw.state === 'installed' && navigator.serviceWorker.controller) {
          updateReady = true;
          if (forceReload) return location.reload(); // Settings → About → "Check for update" found it
          if (document.hidden) return; // loads when the app comes back
          if (Date.now() - returnedAt < 8000 && touchedAt < returnedAt && quiet() && reloadForUpdate()) return;
          const up = h('button', { class: 'toast update', onclick: () => location.reload() }, t('A new version is ready. Tap to reload.'));
          $('#toasts').append(up);
          setTimeout(() => up.remove(), 9000); // gone after a while (it loads by itself when the app comes back)
        }
      });
    });
  }).catch(() => {});
}
// Settings → About → "Check for update": 'found' (the app reloads by itself once it is installed), 'latest' or 'none'
let forceReload = false;
export async function updateNow() {
  if (!('serviceWorker' in navigator)) return 'none';
  const reg = swReg || await navigator.serviceWorker.getRegistration().catch(() => null);
  if (!reg) return 'none';
  if (updateReady) { location.reload(); return 'found'; }
  lastCheck = Date.now();
  await reg.update().catch(() => {});
  if (updateReady) { location.reload(); return 'found'; }
  if (!reg.installing && !reg.waiting) return 'latest';
  forceReload = true;
  if (reg.waiting) location.reload();
  return 'found';
}
// called when the app comes back to the front
function updateOnReturn() {
  returnedAt = Date.now();
  if (updateReady && quiet() && reloadForUpdate()) return true;
  checkForUpdate();
  return false;
}

/* ---------- Actions from the Android widgets (and #action=... links) ---------- */
export async function runAction(a) {
  closeAllSheets();
  await dataReady(); // 0.25.0: a widget can open the app straight into Add food
  switch (a) {
    case 'progress': case 'food': case 'train': return go(a);
    case 'add-food': state.foodDate = today(); await go('food'); return openAddFood();
    case 'scan': state.foodDate = today(); await go('food'); return openScan();
    case 'relog': state.foodDate = today(); await go('food'); return relogSheet();
    case 'weigh': await go('progress'); return weighSheet();
    case 'start-next': await go('train'); return startNext();
    case 'habits': {
      state.foodDate = today(); await go('food');
      // widget tapped while nothing is switched on: open the setup straight away
      if (!activeHabits().some(x => ['water', 'creatine', 'vitamins'].includes(x.id))) return habitsSheet();
      return;
    }
  }
}
window.lifestyleAction = a => { runAction(a).catch(e => console.error(e)); };
// #action=... in the address (Android app start, or a widget tapped while the page was still loading)
function actionFromHash() {
  const m = location.hash.match(/action=([a-z-]+)/);
  if (!m) return null;
  history.replaceState(null, '', location.pathname + location.search);
  return m[1];
}
window.addEventListener('hashchange', () => { const a = actionFromHash(); if (a) window.lifestyleAction(a); });

async function boot() {
  try {
    await loadSettings();
    await setLang(settings.ui); // English / Dansk / فارسی (right-to-left)
    applyTheme();
  } catch (e) {
    console.error(e);
    $('#view').replaceChildren(h('div', { class: 'empty' }, t('The app could not open its storage. If you are in a private/incognito tab, open it in a normal tab.')));
    return;
  }
  await loadRecipes().catch(e => console.warn('recipes', e)); // 0.27.0: the user's own recipes (diary names say "Ghormeh sabzi · Mom's")
  await loadSupplements(); // 0.23.0: supplements sold in Denmark (names + what is in them) before anything is drawn
  await syncWidgetTaps().catch(() => {}); // glasses / supplements ticked off on the home-screen widget
  // 0.28.0: goals that follow the weight (calories only go down, protein both ways), before anything is drawn
  const followed = settings.onboarded ? await import('./follow.js').then(m => m.followWeight()).catch(() => ({})) : {};
  await refresh();
  $('#boot').remove();
  // 0.25.0: the food and exercise lists load after Progress is on the screen (a slow phone showed nothing for ~1.5 s)
  dataReady().then(async () => {
    await upgradeChainRows().catch(e => console.warn('chain fix', e)); // 0.21.0: old McDonald's / Burger King rows get their full numbers once
    import('./plan.js').then(m => m.prunePlans()).catch(() => {}); // 0.26.0: plans for days more than a week ago are dropped
    if (state.tab === 'progress' && state.needData && !document.querySelector('.sheet-wrap')) { state.needData = false; await refresh(); }
  }).catch(e => console.error(e));
  if ((await db.all('workouts')).some(w => !w.finished)) resumeRest(); else keepRest(); // restEnd is 0 here: clears a stale one
  registerSW();
  // a widget button that opened the app (#action=...): read (and take off the address) BEFORE the tour / Welcome add their
  // Android Back history entry, or that entry keeps the #action and Back runs the widget action a second time (0.29.0)
  const act = actionFromHash();
  const updated = settings.onboarded && settings.seenVersion !== APP_VERSION;
  // 0.29.0: a brand-new phone (never finished the Welcome) first gets the quick tour (js/tour.js, picture cards), then the
  // Welcome goals ("Your daily goals"). Existing users always have onboarded: true, so an update never shows it; tourSeen =
  // skipped or finished once (a phone closed during the Welcome only gets the Welcome again). A reload in the middle (the
  // tour's language choice) comes back on the same card: sessionStorage 'lifestyle.tour'. A tour that fails to load or
  // draw is passed over: the Welcome comes as before.
  if (!settings.onboarded) {
    let how = null;
    if (!settings.tourSeen) {
      try { const m = await import('./tour.js'); const s = m.tourStep(); how = await m.tour({ at: s && !s.replay ? s.at : 0 }); }
      catch (e) { console.error('tour', e); }
    }
    // 'outside' = a widget button closed the tour (it opens its own screen): like the old Welcome closed from outside, no goals
    // sheet on top of the widget's screen
    if (how === 'outside') await saveSettings({ onboarded: true });
    else await onboarding(how ? { after: how } : {});
    if (how === 'done' || how === 'skip') ['progress', 'food', 'train'].forEach(x => pulseLeft.add(x));
    await refresh();
  } else try { // the tour replayed from Settings was open when its language was changed: open it again on the same card
    const s = JSON.parse(sessionStorage.getItem('lifestyle.tour') || 'null');
    if (s && s.replay && !act) import('./tour.js').then(m => m.tour({ replay: true, at: s.at })).catch(() => {});
    else sessionStorage.removeItem('lifestyle.tour');
  } catch {}
  if (settings.seenVersion !== APP_VERSION) await saveSettings({ seenVersion: APP_VERSION });
  if (updated) toast(t('LifeStyle updated to version {v} ✓', { v: APP_VERSION }));
  const fText = followTexts({ ...followed, held: false }); // "it waits" is said after a weigh-in, not at every start
  if (fText.length) setTimeout(() => toast(fText.join(' ')), updated ? 4500 : 0);
  if (act) await runAction(act);
  // 0.20.2: a language change reloads the page; come back to Settings instead of Progress
  let back = null; try { back = sessionStorage.getItem('reopen'); sessionStorage.removeItem('reopen'); } catch {}
  if (back === 'settings' && !act) openSettings();
  else if (back && back.startsWith('tab:') && !act && ['food', 'train', 'tools'].includes(back.slice(4))) await go(back.slice(4)); // after an update loaded by itself
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  setTimeout(warmDrawings, 4000);
  setTimeout(() => autoBackup().catch(() => {}), 6000); // Android app 1.6+: weekly backup file, quietly

  setTimeout(() => loadShop(), 2500); // Danish shop products (barcode foods), ready before Add food is opened
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (updateOnReturn()) return;
    if (today() !== lastDay) { if (state.foodDate === lastDay) state.foodDate = today(); lastDay = today(); }
    syncWidgetTaps().catch(() => {}).then(refresh);
    setTimeout(() => autoBackup().catch(() => {}), 3000);
  });
}
const fullHeight = window.innerHeight;
window.addEventListener('resize', () => document.body.classList.toggle('typing', window.innerHeight < fullHeight * 0.75));
setInterval(() => { if (today() !== lastDay && !document.hidden) refresh(); }, 60000); // past midnight with the app open
setInterval(() => { if (!document.hidden && Date.now() - lastCheck > 6 * 3600000) { lastCheck = 0; checkForUpdate(); } }, 600000); // open for hours
console.info('LifeStyle', APP_VERSION);
boot();
