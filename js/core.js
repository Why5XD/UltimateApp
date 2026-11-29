// Shared helpers: DOM, dates, local database, XP engine.
export const APP_VERSION = '0.4.1';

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
export const num = v => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : 0; };
export const fmt = (n, d = 0) => (Math.round(n * 10 ** d) / 10 ** d).toLocaleString('en-GB', { maximumFractionDigits: d });

/* ---------- Dates ---------- */
export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const today = () => iso(new Date());
export const parseIso = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parseIso(s); d.setDate(d.getDate() + n); return iso(d); };
export function niceDate(s) {
  const t = today();
  if (s === t) return 'Today';
  if (s === addDays(t, -1)) return 'Yesterday';
  if (s === addDays(t, 1)) return 'Tomorrow';
  return parseIso(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

/* ---------- Local database (IndexedDB) ----------
   All user data lives here, on the phone. App updates only replace code.
   RULE: never delete or rename a store; only add new ones in a higher version. */
const DB_NAME = 'ultimateapp';
const DB_VERSION = 1;
const STORES = ['kv', 'foodLog', 'customFoods', 'workouts', 'weights', 'xp', 'routines', 'customExercises'];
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
    };
    rq.onsuccess = () => res(rq.result);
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
    const out = { app: 'UltimateApp', format: 1, exported: new Date().toISOString(), stores: {} };
    for (const s of STORES) out.stores[s] = await this.all(s);
    return out;
  },
  async importAll(obj) {
    if (!obj || obj.app !== 'UltimateApp' || !obj.stores) throw new Error('This is not an UltimateApp backup file.');
    const d = await open();
    await new Promise((res, rej) => {
      const tx = d.transaction(STORES, 'readwrite');
      for (const s of STORES) {
        const os = tx.objectStore(s);
        os.clear();
        for (const row of obj.stores[s] || []) os.put(row);
      }
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
  },
};

/* ---------- Settings ---------- */
export const DEFAULTS = {
  name: 'Player', kcal: 2200, protein: 130, carbs: 250, fat: 70,
  rest: 90, lang: 'en', showRare: false, onboarded: false,
};
export let settings = { ...DEFAULTS };
export async function loadSettings() { settings = { ...DEFAULTS, ...(await db.kv('settings', {})) }; return settings; }
export async function saveSettings(patch) { Object.assign(settings, patch); await db.setKv('settings', settings); }

/* ---------- XP / levels / ranks ---------- */
export const xpForLevel = n => Math.round(40 * Math.pow(n, 1.15) + 60); // XP needed to go from level n to n+1
export function levelInfo(total) {
  let level = 1, left = total;
  while (left >= xpForLevel(level)) { left -= xpForLevel(level); level++; }
  return { level, into: left, need: xpForLevel(level), total };
}
export const RANKS = [
  { min: 1, letter: 'E', title: 'Unranked Rookie', color: '#8fa3c7' },
  { min: 8, letter: 'D', title: 'Initiate', color: '#5fd4ff' },
  { min: 18, letter: 'C', title: 'Striker', color: '#4ade80' },
  { min: 30, letter: 'B', title: 'Vanguard', color: '#8b7bff' },
  { min: 45, letter: 'A', title: 'Elite', color: '#ffc857' },
  { min: 65, letter: 'S', title: 'Apex', color: '#ff5d73' },
];
export const rankFor = level => [...RANKS].reverse().find(r => level >= r.min);
export const nextRank = level => RANKS.find(r => r.min > level);

// One row per ref: if a duplicate ever slips in, it is ignored rather than counted twice.
export async function xpRows() { const m = new Map(); for (const x of await db.all('xp')) if (!m.has(x.ref)) m.set(x.ref, x); return [...m.values()]; }
export async function totalXp() { return (await xpRows()).reduce((a, x) => a + x.amount, 0); }
let xpQueue = Promise.resolve();
const queued = fn => { const p = xpQueue.then(fn, fn); xpQueue = p.catch(() => {}); return p; };
async function awardNow(ref, amount, label, date) {
  if ((await db.by('xp', 'ref', ref)).length) return false;
  await db.put('xp', { ref, amount, label, date, ts: Date.now() });
  return true;
}
async function revokeNow(ref) {
  const rows = await db.by('xp', 'ref', ref);
  for (const r of rows) await db.del('xp', r.id);
  return rows.length > 0;
}
export const award = (ref, amount, label, date = today()) => queued(() => awardNow(ref, amount, label, date));
export const revoke = ref => queued(() => revokeNow(ref));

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

/* ---------- Daily quests ---------- */
export const QUESTS = [
  { key: 'log', xp: 30, title: 'Fuel log', desc: 'Log 3 foods', progress: c => [Math.min(c.entries, 3), 3] },
  { key: 'protein', xp: 40, title: 'Protein target', desc: 'Reach your protein goal', progress: c => [Math.min(Math.round(c.tot.protein || 0), settings.protein), settings.protein] },
  { key: 'kcal', xp: 40, title: 'Calorie discipline', desc: 'Land within 10% of your calorie goal', progress: c => [Math.round(c.tot.kcal || 0), settings.kcal], done: c => { const k = c.tot.kcal || 0; return k >= settings.kcal * 0.9 && k <= settings.kcal * 1.1; } },
  { key: 'train', xp: 60, title: 'Training', desc: 'Finish a workout', progress: c => [Math.min(c.workouts, 1), 1] },
  { key: 'weigh', xp: 15, title: 'Weigh-in', desc: 'Log your body weight', progress: c => [c.weighed ? 1 : 0, 1] },
];
export const DAILY_BONUS = 50;
export async function questState(date) {
  const entries = await db.by('foodLog', 'date', date);
  const workouts = (await db.by('workouts', 'date', date)).filter(w => w.finished).length;
  const weighed = !!(await db.get('weights', date));
  const ctx = { entries: entries.length, tot: sumNutrients(entries), workouts, weighed };
  const list = QUESTS.map(q => {
    const [cur, goal] = q.progress(ctx);
    const done = q.done ? q.done(ctx) : cur >= goal;
    return { ...q, cur, goal, done };
  });
  return { list, allDone: list.every(q => q.done), ctx };
}
// Makes XP match reality for that day: quests done -> XP given, undone -> XP taken back.
export const syncQuests = date => queued(async () => {
  const s = await questState(date);
  for (const q of s.list) {
    const ref = `q:${date}:${q.key}`;
    if (q.done) await awardNow(ref, q.xp, `Quest: ${q.title}`, date); else await revokeNow(ref);
  }
  const bref = `q:${date}:all`;
  if (s.allDone) await awardNow(bref, DAILY_BONUS, 'All daily quests cleared', date); else await revokeNow(bref);
  return s;
});
export async function streak() {
  const days = new Set((await xpRows()).filter(x => x.ref.startsWith('q:')).map(x => x.date));
  let d = today(), n = 0;
  if (!days.has(d)) d = addDays(d, -1); // today not done yet doesn't break the streak
  while (days.has(d)) { n++; d = addDays(d, -1); }
  return n;
}

/* ---------- Training maths ---------- */
export const est1rm = (w, r) => (r > 0 && w > 0 ? w * (1 + r / 30) : 0);
// Ranks sets: weighted sets by estimated 1-rep max; bodyweight sets (0 kg) by reps, always below weighted ones.
export const setScore = s => { const w = num(s.w), r = num(s.r); return w > 0 ? est1rm(w, r) : r / 1000; };
export function workoutVolume(w) {
  let v = 0, sets = 0;
  for (const it of w.items) for (const s of it.sets) if (s.done) { v += num(s.w) * num(s.r); sets++; }
  return { volume: v, sets };
}
export async function exerciseHistory(exId) {
  const ws = (await db.all('workouts')).filter(w => w.finished).sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
  const out = [];
  for (const w of ws) for (const it of w.items) if (it.exId === exId) {
    const sets = it.sets.filter(s => s.done);
    if (sets.length) out.push({ date: w.date, workoutId: w.id, sets, score: Math.max(...sets.map(setScore)), best: Math.max(...sets.map(s => est1rm(num(s.w), num(s.r)))), top: Math.max(...sets.map(s => num(s.w))), reps: Math.max(...sets.map(s => num(s.r))) });
  }
  return out;
}

export async function playerStats() {
  const ws = (await db.all('workouts')).filter(w => w.finished);
  const xp = await xpRows();
  let volume = 0; for (const w of ws) volume += workoutVolume(w).volume;
  const prs = xp.filter(x => x.ref.startsWith('pr:')).length;
  const q = k => xp.filter(x => x.ref.startsWith('q:') && x.ref.endsWith(':' + k)).length;
  const sk = await streak();
  return {
    STR: Math.round(10 + prs * 2 + Math.sqrt(volume) / 12),
    END: Math.round(10 + ws.length * 2),
    VIT: Math.round(10 + q('protein') * 2 + q('kcal') * 2 + q('log')),
    DIS: Math.round(10 + sk * 3 + q('all') * 2 + q('weigh')),
    workouts: ws.length, volume, prs, streak: sk,
  };
}
