// Shared helpers: DOM, dates, local database, settings, nutrition and training maths.
import { locale, normDigits, t as tr } from './i18n.js';
export const APP_VERSION = '0.23.0';
// Must match DRAW_VERSION in sw.js: bump both when exercise drawing files change (new cache = phones re-download them).
export const DRAW_VERSION = '3';

/* ---------- DOM ---------- */
export const $ = (s, r = document) => r.querySelector(s);
export function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (k in e && k !== 'list') e[k] = v;
    else e.setAttribute(k, v);
  }
  for (const c of kids.flat(Infinity)) {
    if (c == null || c === false) continue;
    e.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return e;
}
// Like element.append, but accepts nested arrays and skips empty values.
export function add(el, ...kids) {
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Whole numbers typed with a thousands separator ("2,500", "2.500", "2 500", "۲٬۵۰۰") → 2500, not 2.5.
// numK: amounts where a 3-digit group after "," or "." is a thousands separator (kcal, grams, package size): "1,200" = 1200
const THOUSANDS = /^[1-9]\d{0,2}([.,' ]\d{3})+$/;
export const numK = v => { const s = normDigits(v).trim().replace(/\s/g, ' '); return THOUSANDS.test(s) ? Number(s.replace(/[.,' ]/g, '')) : num(s); };
export const wholeNum = v => Math.round(numK(v));
export const num = v => { const n = parseFloat(normDigits(v).replace(',', '.')); return Number.isFinite(n) ? n : 0; }; // Persian digits too
export const fmt = (n, d = 0) => (Math.round(n * 10 ** d) / 10 ** d).toLocaleString(locale(), { maximumFractionDigits: d }); // for SHOWING only, never input values

// A change with its sign ("+1.2", "−0.7"), kept together left-to-right inside Persian text (LRI … PDI)
export const signed = (n, d = 0) => '\u2066' + (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n), d) + '\u2069';

/* ---------- Dates ---------- */
export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const today = () => iso(new Date());
export const parseIso = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parseIso(s); d.setDate(d.getDate() + n); return iso(d); };
export function niceDate(s) {
  const t = today();
  if (s === t) return tr('Today');
  if (s === addDays(t, -1)) return tr('Yesterday');
  if (s === addDays(t, 1)) return tr('Tomorrow');
  return parseIso(s).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' });
}
// niceDate inside a sentence: "today"/"i dag" in lower case, but English weekday + month names keep their capitals
export const dayInText = s => { const td = today(), rel = [td, addDays(td, -1), addDays(td, 1)].includes(s); return rel || !/^en/.test(locale()) ? niceDate(s).toLowerCase() : niceDate(s); };

/* ---------- Local database (IndexedDB) ----------
   All user data lives here, on the phone. App updates only replace code.
   RULE: never delete or rename a store; only add new ones in a higher version. */
const DB_NAME = 'ultimateapp'; // the app was called UltimateApp before; never rename (data lives here)
// backup files: 'LifeStyle' since 0.6.0, 'UltimateApp' before
export const BACKUP_APPS = ['LifeStyle', 'UltimateApp'];
const DB_VERSION = 3; // 2 (0.9.0): + activities · 3 (0.10.0): + habitLog (water & supplements)
const STORES = ['kv', 'foodLog', 'customFoods', 'workouts', 'weights', 'xp', 'routines', 'customExercises', 'activities', 'habitLog'];
let dbp;
function open() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const rq = indexedDB.open(DB_NAME, DB_VERSION);
    rq.onupgradeneeded = e => {
      const d = rq.result, old = e.oldVersion;
      if (old < 1) {
        d.createObjectStore('kv', { keyPath: 'key' });
        d.createObjectStore('foodLog', { keyPath: 'id', autoIncrement: true }).createIndex('date', 'date');
        d.createObjectStore('customFoods', { keyPath: 'id', autoIncrement: true });
        d.createObjectStore('workouts', { keyPath: 'id', autoIncrement: true }).createIndex('date', 'date');
        d.createObjectStore('weights', { keyPath: 'date' });
        const x = d.createObjectStore('xp', { keyPath: 'id', autoIncrement: true });
        x.createIndex('date', 'date'); x.createIndex('ref', 'ref');
        d.createObjectStore('routines', { keyPath: 'id', autoIncrement: true });
        d.createObjectStore('customExercises', { keyPath: 'id', autoIncrement: true });
      }
      if (old < 2) d.createObjectStore('activities', { keyPath: 'id', autoIncrement: true }).createIndex('date', 'date'); // sports: running, basketball...
      if (old < 3) d.createObjectStore('habitLog', { keyPath: 'date' }); // { date, c: { water: 5, creatine: 1, <own id>: n } }
    };
    rq.onsuccess = () => {
      // a newer version of the app opened in another tab wants to upgrade the database: let go and reload into it
      rq.result.onversionchange = () => { rq.result.close(); location.reload(); };
      res(rq.result);
    };
    // an older version is still open elsewhere (a Chrome tab + the installed app) and holds the database
    rq.onblocked = () => { const b = document.querySelector('#boot p'); if (b) b.textContent = tr('LifeStyle is updating. Close LifeStyle in your other Chrome tabs, then open it again.'); };
    rq.onerror = () => rej(rq.error);
  });
  return dbp;
}
const wrap = rq => new Promise((res, rej) => { rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); });
async function st(name, mode = 'readonly') { return (await open()).transaction(name, mode).objectStore(name); }
export const db = {
  async get(s, k) { return wrap((await st(s)).get(k)); },
  async all(s) { return wrap((await st(s)).getAll()); },
  async put(s, v) { return wrap((await st(s, 'readwrite')).put(v)); },
  async del(s, k) { return wrap((await st(s, 'readwrite')).delete(k)); },
  async by(s, index, value) { return wrap((await st(s)).index(index).getAll(value)); },
  async kv(key, fallback) { const r = await this.get('kv', key); return r ? r.value : fallback; },
  async setKv(key, value) { return this.put('kv', { key, value }); },
  async exportAll() {
    const out = { app: 'LifeStyle', format: 1, exported: new Date().toISOString(), stores: {} };
    for (const s of STORES) out.stores[s] = await this.all(s);
    return out;
  },
  async importAll(obj) {
    if (!obj || !BACKUP_APPS.includes(obj.app) || !obj.stores) throw new Error(tr('This is not a LifeStyle backup file.'));
    // Check the whole file BEFORE anything is cleared: a damaged backup must never wipe the phone's data.
    const KEYED = { kv: 'key', weights: 'date', habitLog: 'date' };
    const bad = new Error(tr('This backup file is damaged, so nothing was changed. Your data on this phone is untouched.'));
    // "stores" must be an object holding at least one of the app's lists, or every store would be cleared and left empty
    if (typeof obj.stores !== 'object' || Array.isArray(obj.stores) || !STORES.some(s => Array.isArray(obj.stores[s]))) throw bad;
    for (const s of STORES) {
      const rows = obj.stores[s];
      if (rows === undefined) continue; // older backups lack newer stores
      if (!Array.isArray(rows)) throw bad;
      for (const row of rows) {
        if (!row || typeof row !== 'object' || Array.isArray(row)) throw bad;
        if (KEYED[s] && (typeof row[KEYED[s]] !== 'string' || !row[KEYED[s]])) throw bad;
        if (!KEYED[s] && row.id !== undefined && !(Number.isFinite(row.id) || typeof row.id === 'string')) throw bad;
        // a workout without its list of exercises + sets would break every screen that adds up training
        if (s === 'workouts' && !(Array.isArray(row.items) && row.items.every(it => it && typeof it === 'object' && Array.isArray(it.sets)))) throw bad;
      }
    }
    const d = await open();
    await new Promise((res, rej) => {
      const tx = d.transaction(STORES, 'readwrite');
      tx.oncomplete = res; tx.onerror = () => rej(bad); tx.onabort = () => rej(bad);
      try {
        for (const s of STORES) {
          const os = tx.objectStore(s);
          os.clear();
          for (const row of obj.stores[s] || []) {
            // a restored backup is not an app update: don't show "updated to version X" after the reload
            if (s === 'kv' && row.key === 'settings' && row.value && typeof row.value === 'object') os.put({ ...row, value: { ...row.value, seenVersion: APP_VERSION } });
            else if (s === 'kv' && row.key === 'drawingsCached') continue; // old per-phone marker (now in localStorage)
            else os.put(row);
          }
        }
      } catch { try { tx.abort(); } catch { /* already finished */ } } // all-or-nothing: the clears are undone too
    });
  },
};

/* ---------- Settings ---------- */
export const DEFAULTS = {
  name: '', kcal: 2200, protein: 130, carbs: 250, fat: 70,
  fibre: 30, // 0.20.0: fibre is the 4th main number (owner: "fibre holds you not hungry"); Danish advice 25-35 g a day
  rest: 90, lang: 'en', showRare: false, onboarded: false,
  ui: 'en', // app language (0.16.0): 'en' | 'da' | 'fa' (Persian, right-to-left); `lang` = food names (Danish/English)
  theme: 'light', // 'light' | 'dark' | 'auto' (follow the phone)
  style: 'clean', // 'clean' | 'logbook'
  seenVersion: '', // last app version opened (shows "updated to ..." once after an update)
  // Water & supplements tracker (0.10.0). Each item can be switched on/off; "own" items are typed by the user.
  // goal = glasses (water) or times a day; ml = glass size. Counts per day live in the habitLog store.
  habits: [
    { id: 'water', name: 'Water', on: false, goal: 8, ml: 250, icon: 'glass' },
    { id: 'creatine', name: 'Creatine', on: false, goal: 1, icon: 'creatine' },
    { id: 'vitamins', name: 'Vitamins', on: false, goal: 1, icon: 'vitamins' },
  ],
  habitsSetUp: false, // the Progress screen offers to set the tracker up until this is true
};
export let settings = { ...DEFAULTS };
export async function loadSettings() { settings = { ...DEFAULTS, ...(await db.kv('settings', {})) }; return settings; }
export async function saveSettings(patch) { Object.assign(settings, patch); await db.setKv('settings', settings); }

/* ---------- Old game data ----------
   Versions up to 0.4.1 had XP, levels and daily quests. That was removed in 0.5.0. The "xp" store and
   the "seenLevel" key stay in the database (stores are never deleted) but are no longer used. */

/* ---------- Nutrition maths ---------- */
export const MACROS = ['kcal', 'protein', 'carbs', 'fat'];
export function entryNutrients(e) {
  const out = {};
  for (const [k, v] of Object.entries(e.n || {})) out[k] = v * e.grams / 100;
  return out;
}
export function sumNutrients(entries) {
  const t = {};
  for (const e of entries) for (const [k, v] of Object.entries(entryNutrients(e))) t[k] = (t[k] || 0) + v;
  return t;
}

/* ---------- Training maths ---------- */
// 1-rep max: average of Epley and Brzycki (the same as Tools → 1RM); 1 rep = the weight itself. Above 12 reps the formulas
// overshoot (60 kg × 20 counted as a 100 kg max), so such sets count as 12 reps (0.20.2: Progress used Epley only)
export const oneRm = (kg, r) => (r === 1 ? kg : (kg * (1 + r / 30) + kg * 36 / (37 - r)) / 2);
export const est1rm = (w, r) => (r > 0 && w > 0 ? oneRm(w, Math.min(Math.round(r), 12)) : 0);
// Ranks sets: weighted sets by estimated 1-rep max; bodyweight sets (0 kg) by reps, always below weighted ones.
// ranking a set ("new best"): the 1-rep max guess (reps capped at 12), and past 12 reps more reps at the same weight still
// count as better (60 kg × 18 beats 60 kg × 15; 0.20.2 cap made them equal) without changing any shown number
export const setScore = s => { const w = num(s.w), r = num(s.r); return w > 0 ? est1rm(w, r) + Math.max(0, Math.round(r) - 12) * 1e-3 : r / 1000; };
export function workoutVolume(w) {
  let v = 0, sets = 0;
  for (const it of w.items || []) for (const s of it.sets || []) if (s && s.done) { v += num(s.w) * num(s.r); sets++; }
  return { volume: v, sets };
}
export async function exerciseHistory(exId) {
  const ws = (await db.all('workouts')).filter(w => w.finished).sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
  const out = [];
  for (const w of ws) for (const it of w.items || []) if (it.exId === exId) {
    const sets = (it.sets || []).filter(s => s && s.done);
    if (sets.length) out.push({ date: w.date, workoutId: w.id, sets, score: Math.max(...sets.map(setScore)), best: Math.max(...sets.map(s => est1rm(num(s.w), num(s.r)))), top: Math.max(...sets.map(s => num(s.w))), reps: Math.max(...sets.map(s => num(s.r))) });
  }
  return out;
}
