// Bundled offline data: foods (Frida), exercises + drawings, muscle map, pixel food icons.
import { db, settings } from './core.js';

export const data = { foods: [], foodByKey: new Map(), foodSource: '', units: {}, exercises: [], exById: new Map(), muscleMap: null, icons: null };

const getJson = async (url, fallback) => { try { const r = await fetch(url); if (!r.ok) throw 0; return await r.json(); } catch { return fallback; } };

/* ---------- Muscles ---------- */
export const BODY_PARTS = {
  Chest: ['chest'], Back: ['upper_back', 'lower_back', 'trapezius'], Shoulders: ['front_deltoids', 'back_deltoids'],
  Arms: ['biceps', 'triceps', 'forearm'], Legs: ['quadriceps', 'hamstring', 'gluteal', 'calves', 'adductor', 'abductors'], Core: ['abs', 'obliques'],
};
const MUSCLE_WORDS = [
  [/rear delt|posterior delt/, ['back_deltoids']], [/delt|shoulder/, ['front_deltoids', 'back_deltoids']],
  [/chest|pec/, ['chest']], [/oblique/, ['obliques']], [/abdom|abs|core/, ['abs']],
  [/bicep/, ['biceps']], [/tricep/, ['triceps']], [/forearm/, ['forearm']],
  [/lower back/, ['lower_back']], [/trap/, ['trapezius']], [/lat|middle back|back/, ['upper_back']],
  [/quad/, ['quadriceps']], [/hamstring/, ['hamstring']], [/glut/, ['gluteal']], [/cal(f|ves)/, ['calves']],
  [/adduct/, ['adductor']], [/abduct/, ['abductors']], [/neck/, ['neck']], [/arms/, ['biceps', 'triceps']],
];
export function muscleKeys(names) {
  const out = new Set();
  for (const raw of [].concat(names || [])) for (const part of String(raw || '').toLowerCase().split(',')) {
    const hit = MUSCLE_WORDS.find(([re]) => re.test(part));
    if (hit) hit[1].forEach(k => out.add(k));
  }
  return [...out];
}
export const MUSCLE_LABEL = { chest: 'Chest', abs: 'Abs', obliques: 'Obliques', biceps: 'Biceps', triceps: 'Triceps', forearm: 'Forearms', front_deltoids: 'Front delts', back_deltoids: 'Rear delts', upper_back: 'Upper back / lats', lower_back: 'Lower back', trapezius: 'Traps', quadriceps: 'Quads', hamstring: 'Hamstrings', gluteal: 'Glutes', calves: 'Calves', adductor: 'Adductors', abductors: 'Abductors', neck: 'Neck' };

function equipmentClass(s) {
  s = (s || '').toLowerCase();
  if (/cable/.test(s)) return 'Cable';
  if (/smith|machine/.test(s)) return 'Machine';
  if (/barbell|e-z|ez|bar\b/.test(s)) return 'Barbell';
  if (/dumb/.test(s)) return 'Dumbbell';
  if (/kettle/.test(s)) return 'Kettlebell';
  if (/band/.test(s)) return 'Bands';
  if (/body|none|^$/.test(s)) return 'Bodyweight';
  return 'Other';
}
const normName = s => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export async function loadData() {
  const [foods, drawn, extra, mm, icons, customFoods, customEx] = await Promise.all([
    getJson('data/foods/foods.json', { foods: [], units: {}, source: '' }),
    getJson('data/exercises/exercises-drawn.json', []),
    getJson('data/exercises/exercises-extra.json', []),
    getJson('data/muscle-map/muscle-map.json', null),
    getJson('data/food-icons.json', null),
    db.all('customFoods'), db.all('customExercises'),
  ]);
  data.foodSource = foods.source; data.units = foods.units;
  data.foods = foods.foods.map(f => ({ key: 'f:' + f.id, en: f.en, da: f.da, group: f.group, common: f.common, n: f.per100g, s: (f.en + ' | ' + f.da).toLowerCase() }));
  for (const c of customFoods) data.foods.push(customFoodRow(c));
  data.foodByKey = new Map(data.foods.map(f => [f.key, f]));
  data.muscleMap = mm; data.icons = icons;

  const list = [], seen = new Set();
  for (const e of drawn) {
    seen.add(normName(e.name));
    list.push({ id: 'd:' + e.id, name: e.name, primary: muscleKeys(e.primaryMuscle), secondary: muscleKeys(e.secondaryMuscles), equipment: equipmentClass((e.equipment || []).join(' ')), steps: e.steps, tips: e.tips, drawings: e.drawings.map(d => 'data/exercises/drawings/' + d) });
  }
  for (const e of extra) {
    if (seen.has(normName(e.name)) || e.category === 'stretching') continue;
    list.push({ id: 'x:' + e.id, name: e.name, primary: muscleKeys(e.primaryMuscles), secondary: muscleKeys(e.secondaryMuscles), equipment: equipmentClass(e.equipment), steps: e.instructions, tips: [], drawings: [] });
  }
  for (const c of customEx) list.push(customExRow(c));
  // drawn exercises first, then alphabetical
  list.sort((a, b) => (b.drawings.length > 0) - (a.drawings.length > 0) || a.name.localeCompare(b.name));
  data.exercises = list; data.exById = new Map(list.map(e => [e.id, e]));
}
export const customFoodRow = c => ({ key: 'c:' + c.id, en: c.name, da: c.name, group: 'My foods', common: true, custom: true, n: c.per100g, s: c.name.toLowerCase() });
export const customExRow = c => ({ id: 'c:' + c.id, name: c.name, primary: c.primary || [], secondary: [], equipment: c.equipment || 'Other', steps: [], tips: [], drawings: [], custom: true });

export const foodName = f => (settings.lang === 'da' ? f.da : f.en);
export const foodAlt = f => (f.da === f.en ? '' : settings.lang === 'da' ? f.en : f.da);

export function searchFoods(q, limit = 60) {
  const toks = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!toks.length) return [];
  const res = [];
  for (const f of data.foods) {
    if (!settings.showRare && !f.common) continue;
    if (!toks.every(t => f.s.includes(t))) continue;
    const en = f.en.toLowerCase(), da = f.da.toLowerCase();
    let score = 0;
    if (en.startsWith(toks[0]) || da.startsWith(toks[0])) score += 50;
    if (/\braw\b|\brå\b/.test(f.s)) score += 8;
    if (f.custom) score += 30;
    score -= Math.min(en.length, 60) / 4;
    res.push([score, f]);
  }
  return res.sort((a, b) => b[0] - a[0]).slice(0, limit).map(r => r[1]);
}

export function searchExercises(q, part, equip, limit = 80) {
  const toks = q.toLowerCase().split(/\s+/).filter(Boolean);
  const want = part && part !== 'All' ? BODY_PARTS[part] : null;
  const out = [];
  for (const e of data.exercises) {
    if (want && !e.primary.some(m => want.includes(m))) continue;
    if (equip && equip !== 'All' && e.equipment !== equip) continue;
    const n = e.name.toLowerCase();
    if (!toks.every(t => n.includes(t))) continue;
    out.push(e);
  }
  if (toks.length) {
    const q = toks.join(' ');
    const rank = e => { const n = e.name.toLowerCase(); return (n === q ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : 3) * 1000 + (e.drawings.length ? 0 : 500) + n.length; };
    out.sort((a, b) => rank(a) - rank(b));
  }
  return out.slice(0, limit);
}

/* ---------- Pixel-art food icons ---------- */
const iconCache = new Map();
function iconNameFor(f) {
  const ic = data.icons; if (!ic) return null;
  const n = f.en.toLowerCase();
  for (const [word, name] of ic.keywords || []) if (n.includes(word)) return name;
  return (ic.groupMap || {})[f.group] || ic.default;
}
export function foodIconUrl(f) {
  const ic = data.icons; if (!ic) return '';
  let name = iconNameFor(f); if (!ic.icons[name]) name = ic.default;
  if (iconCache.has(name)) return iconCache.get(name);
  const def = ic.icons[name]; if (!def) return '';
  const size = ic.size || 16, c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  def.rows.forEach((row, y) => [...row].forEach((ch, x) => { const col = def.palette[ch]; if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); } }));
  const url = c.toDataURL(); iconCache.set(name, url); return url;
}

/* ---------- Muscle diagram (front + back) ---------- */
export function muscleSvg(primary = [], secondary = [], height = 150) {
  const mm = data.muscleMap; if (!mm) return '';
  const side = name => {
    let polys = '', maxX = 0, maxY = 0;
    for (const [m, shapes] of Object.entries(mm[name])) {
      const cls = primary.includes(m) ? 'hot' : secondary.includes(m) ? 'warm' : 'cold';
      for (const p of shapes) {
        const v = p.trim().split(/[\s,]+/).map(Number);
        for (let i = 0; i < v.length; i += 2) { maxX = Math.max(maxX, v[i]); maxY = Math.max(maxY, v[i + 1]); }
        polys += `<polygon class="${cls}" points="${p}"/>`;
      }
    }
    return `<svg class="mm" viewBox="-10 -10 ${maxX + 20} ${maxY + 20}" height="${height}" aria-hidden="true">${polys}</svg>`;
  };
  return side('front') + side('back');
}

// Quietly download all exercise drawings once so they work offline later.
export async function warmDrawings() {
  if (!('caches' in window) || !navigator.onLine) return;
  if (await db.kv('drawingsCached') === data.exercises.length) return;
  const urls = data.exercises.flatMap(e => e.drawings);
  try {
    const cache = await caches.open('ua-drawings');
    for (let i = 0; i < urls.length; i += 8) {
      await Promise.all(urls.slice(i, i + 8).map(async u => { if (!(await cache.match(u))) await cache.add(u); }));
    }
    await db.setKv('drawingsCached', data.exercises.length);
  } catch { /* try again next launch */ }
}
