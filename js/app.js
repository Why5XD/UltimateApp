// App shell: start-up, navigation, rest timer, level-up pop-ups, updates.
import { h, $, db, today, loadSettings, settings, totalXp, levelInfo, rankFor, APP_VERSION } from './core.js';
import { loadData, warmDrawings } from './data.js';
import { toast, systemPopup } from './ui.js';
import { statusView, onboarding } from './view-status.js';
import { foodView } from './view-food.js';
import { trainView } from './view-train.js';
import { progressView, systemView } from './view-more.js';

export const state = { tab: 'status', foodDate: today() };
const TABS = [
  { id: 'status', label: 'Status', icon: '<path d="M12 2 3 7v6c0 5 3.8 8.4 9 9 5.2-.6 9-4 9-9V7z"/><path d="m8 13 4-5 4 5-4 3z"/>', view: statusView },
  { id: 'food', label: 'Food', icon: '<path d="M12 7c-2-3-7-2-7 3 0 5 3 10 7 10s7-5 7-10c0-5-5-6-7-3z"/><path d="M12 7c0-2 1-4 3-5"/>', view: foodView },
  { id: 'train', label: 'Train', icon: '<path d="M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12"/>', view: trainView },
  { id: 'progress', label: 'Progress', icon: '<path d="M3 20h18M6 16l4-5 4 3 5-8"/>', view: progressView },
  { id: 'system', label: 'System', icon: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>', view: systemView },
];

let rendering = Promise.resolve();
export function refresh() { rendering = rendering.then(render).catch(e => { console.error(e); toast('Something went wrong showing this screen.', 'warn'); }); return rendering; }
export function go(tab) { state.tab = tab; window.scrollTo(0, 0); return refresh(); }

async function render() {
  const tab = TABS.find(t => t.id === state.tab);
  const y = window.scrollY;
  const root = h('div', { class: 'view' });
  await tab.view(root);
  $('#view').replaceChildren(root);
  $('#nav').replaceChildren(...TABS.map(t => h('button', { class: t.id === state.tab ? 'on' : '', onclick: () => go(t.id), 'aria-label': t.label, 'aria-current': t.id === state.tab ? 'page' : null },
    h('span', { html: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${t.icon}</svg>` }), t.label)));
  window.scrollTo(0, y);
  await checkLevelUp();
}

async function checkLevelUp() {
  const info = levelInfo(await totalXp());
  const seen = await db.kv('seenLevel', 1);
  if (info.level <= seen) return; // only celebrate a new highest level, not a level regained after edits
  await db.setKv('seenLevel', info.level);
  const was = rankFor(seen), now = rankFor(info.level);
  if (now.letter !== was.letter) await systemPopup('Rank up', [`You have advanced from Rank ${was.letter} to Rank ${now.letter}.`, `New title: ${now.title}`, `Level ${info.level}`]);
  else await systemPopup('Level up', [`You have reached level ${info.level}.`, 'Keep clearing your daily quests.']);
  refresh();
}

/* ---------- Rest timer ---------- */
let restEnd = 0, restTotal = 0, restTick;
export function startRest(seconds) {
  restTotal = seconds; restEnd = Date.now() + seconds * 1000;
  clearInterval(restTick); restTick = setInterval(drawRest, 250); drawRest();
}
function stopRest() { clearInterval(restTick); restEnd = 0; $('#rest').replaceChildren(); $('#rest').classList.remove('on'); }
function drawRest() {
  const left = Math.ceil((restEnd - Date.now()) / 1000), el = $('#rest');
  if (left <= 0) { stopRest(); if (navigator.vibrate) navigator.vibrate([200, 100, 200]); toast('Rest over. Next set.'); return; }
  el.classList.add('on');
  el.replaceChildren(
    h('div', { class: 'rest-bar' }, h('i', { style: { width: (left / restTotal) * 100 + '%' } })),
    h('div', { class: 'rest-row' },
      h('span', {}, 'REST'), h('b', {}, `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`),
      h('button', { class: 'chip', onclick: () => { restEnd += 15000; restTotal += 15; drawRest(); } }, '+15 s'),
      h('button', { class: 'chip', onclick: stopRest }, 'Skip')));
}

/* ---------- Offline + updates ---------- */
function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  navigator.serviceWorker.register('sw.js').then(reg => {
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      nw && nw.addEventListener('statechange', () => {
        if (nw.state === 'installed' && navigator.serviceWorker.controller) {
          const t = h('button', { class: 'toast update', onclick: () => location.reload() }, h('b', {}, '[SYSTEM] '), 'Update installed. Tap to reload.');
          $('#toasts').append(t);
        }
      });
    });
  }).catch(() => {});
}

async function boot() {
  try {
    await loadSettings();
    await loadData();
  } catch (e) {
    console.error(e);
    $('#view').replaceChildren(h('div', { class: 'empty' }, 'The app could not open its storage. If you are in a private/incognito tab, open it in a normal tab.'));
    return;
  }
  $('#boot').remove();
  await refresh();
  registerSW();
  if (!settings.onboarded) { await onboarding(); await refresh(); }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  setTimeout(warmDrawings, 4000);
  let lastDay = today();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (today() !== lastDay) { if (state.foodDate === lastDay) state.foodDate = today(); lastDay = today(); }
    refresh();
  });
}
const fullHeight = window.innerHeight;
const onResize = () => document.body.classList.toggle('typing', window.innerHeight < fullHeight * 0.75);
window.addEventListener('resize', onResize);
console.info('UltimateApp', APP_VERSION);
boot();
