// Bundled offline data: foods (Frida), exercises + drawings, muscle map, pixel food icons.
import { db, settings, DRAW_VERSION, fmt } from './core.js';
import { t, tn, lang, locale, normDigits, iso } from './i18n.js';

export const data = { foods: [], foodByKey: new Map(), everyday: [], categories: [], foodSource: '', units: {}, exercises: [], exById: new Map(), muscleMap: null, icons: null, versions: [], famOf: new Map() };

const getJson = async (url, fallback) => { try { const r = await fetch(url); if (!r.ok) throw 0; return await r.json(); } catch { return fallback; } };

/* ---------- Muscles ---------- */
export const BODY_PARTS = {
  Chest: ['chest'], Back: ['upper_back', 'lower_back', 'trapezius'], Shoulders: ['front_deltoids', 'back_deltoids'],
  // 0.25.0 (owner): Arms split into Biceps / Triceps / Forearms so the muscle is quicker to find
  Biceps: ['biceps'], Triceps: ['triceps'], Forearms: ['forearm'], Legs: ['quadriceps', 'hamstring', 'gluteal', 'calves', 'adductor', 'abductors'], Core: ['abs', 'obliques'],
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

let more = [], versions = { families: [], dup: {} };
// 0.25.0 faster start-up: Progress is drawn from the user's own data first; the big food and exercise lists (~4 MB of JSON)
// are read right after (dataReady()). Every other screen, sheet and widget action waits for them (app.js render / runAction).
let readyP = null;
export function dataReady() { return readyP || (readyP = loadData().then(() => { data.loaded = true; })); }
export async function loadData() {
  const [foods, everyday, takeaway, persian, coffee, peruvian, drawn, extra, mm, icons, customFoods, customEx, extraDrawings, aliases] = await Promise.all([
    getJson('data/foods/foods.json', { foods: [], units: {}, source: '' }),
    getJson('data/foods/everyday.json', { foods: [], categories: [] }),
    getJson('data/foods/takeaway.json', { items: [] }), // weighed Danish takeaway + chain items (tools/foods/takeaway.py)
    getJson('data/foods/persian.json', { items: [] }), // popular Persian dishes with sources (tools/foods/persian.py)
    getJson('data/foods/coffee.json', { items: [] }), // café drinks: recipe maths + chain averages (tools/foods/coffee.py)
    getJson('data/foods/peruvian.json', { items: [] }), // 0.23.0: Peruvian dishes with sources (tools/foods/peruvian.py)
    getJson('data/exercises/exercises-drawn.json', []),
    getJson('data/exercises/exercises-extra.json', []),
    getJson('data/muscle-map/muscle-map.json', null),
    getJson('data/food-icons.json', null),
    db.all('customFoods'), db.all('customExercises'),
    getJson('data/exercises/extra-drawings.json', {}), // Everkinetic drawings matched by hand to exercises-extra (tools/exercises)
    getJson('data/exercises/aliases.json', {}), // extra exercises that are the same as a drawn one under another name
    getJson('data/exercises/exercises-more.json', []), // 0.24.0: common versions that were missing (tools/exercises/versions.py)
    getJson('data/exercises/versions.json', { families: [], dup: {} }), // 0.24.0: families of versions (straight bar / V-bar / rope ...)
    getJson('data/foods/like-map.json', {}), // 0.22.0: food → similar Frida food that lends missing fibre/vitamins (tools/foods/like_fill.py)
  ]).then(r => (likeMap = r.pop(), versions = r.pop(), more = r.pop(), r));
  data.foodSource = foods.source; data.units = foods.units;
  data.foods = foods.foods.map(f => ({ key: 'f:' + f.id, en: f.en, da: f.da, group: f.group, common: f.common, n: f.per100g, s: (f.en + ' | ' + f.da).toLowerCase() }));
  for (const c of customFoods) data.foods.push(customFoodRow(c));
  data.foodByKey = new Map(data.foods.map(f => [f.key, f]));
  // Everyday foods: friendly names, a category and a typical portion on top of the Frida values.
  data.categories = everyday.categories;
  data.everyday = [];
  for (const e of everyday.foods) {
    const f = data.foodByKey.get('f:' + e.id);
    if (!f) continue;
    Object.assign(f, { everyday: true, rank: data.everyday.length, niceDa: e.da, niceEn: e.en, cat: e.cat, portion: e.portion, kw: e.kw || '' });
    f.s += ' | ' + (e.da + ' | ' + e.en + ' | ' + (e.kw || '')).toLowerCase();
    data.everyday.push(f);
  }
  // Takeaway & fast food (DTU-weighed dürüm, pizza, kebab mix..., chain burgers): first in their own category.
  // per "portion": values are for ONE portion (chains that publish no weight); the amount is counted in portions.
  if (takeaway.items.length && !data.categories.some(c => c.key === 'takeaway')) data.categories.splice(0, 0, { key: 'takeaway', da: 'Takeaway & fastfood', en: 'Takeaway & fast food' });
  for (const t of takeaway.items) {
    const kw = [t.place, t.kw, 'takeaway fastfood fast food'].filter(Boolean).join(' ');
    // 0.21.0 chain items (tools/foods/chains-dk.json): full numbers per portion, `how` = where they come from (sources sheet),
    // `section` = heading in Browse, `oldG` = the weight an item had while it was counted in grams (old diary rows),
    // `old` = no longer sold (kept so old diary rows still find it; only found by searching)
    const f = { key: 'tk:' + t.id, en: t.en, da: t.da, niceEn: t.en, niceDa: t.da, group: 'Takeaway', common: true, everyday: !t.old, takeaway: true,
      cat: 'takeaway', brand: t.brand || '', place: t.place, n: t.n, perPortion: t.per === 'portion', measured: t.confidence === 'measured',
      portion: t.per === 'portion' ? { da: t.portion.da, en: t.portion.en, g: 100 } : t.portion, kw, rank: data.everyday.length,
      chain: !!t.how, how: t.how || '', icon: t.icon || '', country: t.country || '', sources: t.sources || [], section: t.section || '', weight: t.weight || 0, microFrom: t.microFrom || [], oldG: t.oldG || 0,
      s: (t.en + ' | ' + t.da + ' | ' + kw).toLowerCase() };
    data.foods.push(f); data.foodByKey.set(f.key, f); if (!t.old) data.everyday.push(f);
  }
  // Persian dishes (owner, 0.12.0): own tab in Add food + a Browse category. Per 100 g as eaten, typical portion.
  if (persian.items.length && !data.categories.some(c => c.key === 'persian')) data.categories.splice(1, 0, { key: 'persian', da: 'Persisk mad', en: 'Persian food' });
  for (const t of persian.items) {
    const f = { key: 'pe:' + t.id, en: t.en, da: t.da, fa: t.fa || '', niceEn: t.en, niceDa: t.da, group: 'Persian', common: true, everyday: true, persian: true,
      cat: 'persian', kind: t.kind || 'side', meals: t.meals || [], icon: t.icon || '', n: t.n, portion: t.portion, kw: t.kw || '', method: t.method || '', sources: t.sources || [], note: t.note || '', microNote: t.microNote || '', note_da: t.note_da, note_fa: t.note_fa, microNote_da: t.microNote_da, microNote_fa: t.microNote_fa, rank: data.everyday.length,
      s: (t.en + ' | ' + t.da + ' | ' + (t.kw || '')).toLowerCase() };
    data.foods.push(f); data.foodByKey.set(f.key, f); data.everyday.push(f);
  }
  // Coffee & café drinks (owner 0.20.0): latte, cappuccino... per 100 g with a normal cup as the portion.
  if (coffee.items.length && !data.categories.some(c => c.key === 'coffee')) data.categories.splice(2, 0, { key: 'coffee', da: 'Kaffe & cafédrikke', en: 'Coffee & café drinks' });
  for (const t of coffee.items) {
    const f = { key: 'cf:' + t.id, en: t.en, da: t.da, fa: lang() === 'fa' ? t.fa || '' : '', // Persian name only in the Persian app (like Frida foods)
      niceEn: t.en, niceDa: t.da, group: 'Coffee', common: true, everyday: true, coffee: true, black: !!t.black,
      cat: 'coffee', icon: /chocolate/.test(t.id) ? 'cocoa' : /chai/.test(t.id) ? 'tea' : 'coffee', n: t.n, portion: t.portion, kw: t.kw || '', note: t.note || '', recipe: t.recipe || '', sources: t.sources || [], rank: data.everyday.length,
      s: (t.en + ' | ' + t.da + ' | ' + (t.kw || '') + (lang() === 'fa' && t.fa ? ' | ' + normDigits(t.fa) : '')).toLowerCase() }; // لاته finds the latte
    data.foods.push(f); data.foodByKey.set(f.key, f); data.everyday.push(f);
  }
  // Peruvian dishes (owner 0.23.0): a Browse category with headings per kind; sourced like the Persian dishes (sources sheet).
  // Persian name in the Persian app (`fa`: transliteration + a short explanation), Danish name in the Danish app.
  if (peruvian.items.length && !data.categories.some(c => c.key === 'peruvian')) data.categories.splice(2, 0, { key: 'peruvian', da: 'Peruviansk mad', en: 'Peruvian food' });
  for (const t of peruvian.items) {
    const f = { key: 'pu:' + t.id, en: t.en, da: t.da, fa: t.fa || '', es: t.es || '', niceEn: t.en, niceDa: t.da, group: 'Peruvian', common: true, everyday: true, cuisine: 'peruvian',
      cat: 'peruvian', kind: t.kind || 'main', meals: t.meals || [], icon: t.icon || '', n: t.n, portion: t.portion, kw: t.kw || '', method: t.method || '', sources: t.sources || [],
      note: t.note || '', microNote: t.microNote || '', note_da: t.note_da, note_fa: t.note_fa, microNote_da: t.microNote_da, microNote_fa: t.microNote_fa, rank: data.everyday.length,
      s: (t.en + ' | ' + t.da + ' | ' + (t.kw || '')).toLowerCase() };
    data.foods.push(f); data.foodByKey.set(f.key, f); data.everyday.push(f);
  }
  // 0.23.0: list order without the 500+ chain items (they come after the plain food anyway): they pushed every café drink and
  // Persian dish 45 points down ("لاته" showed a Starbucks matcha latte before café latte)
  let r = 0;
  for (const f of data.everyday) f.rank = f.chain ? r : r++;
  data.muscleMap = mm; data.icons = icons;

  const list = [], seen = new Set(), byId = new Map();
  // Drawings that show another exercise: Tate Press reuses the band rear-fly drawing (0020); "Pullover On Stability Ball
  // With Weight" (0098) is really a lat pulldown behind the neck (picture audit 0.9.16). They get the muscle picture.
  const WRONG_DRAWING = new Set(['tate-press', 'pullover-stability-ball-weight']);
  const KEEP_LISTED = new Set(['pullover-stability-ball-weight']); // no twin with a picture: stays in the lists
  for (const e of drawn) {
    if (WRONG_DRAWING.has(e.id)) e.drawings = [];
    const row = { id: 'd:' + e.id, name: e.name, primary: muscleKeys(e.primaryMuscle), secondary: muscleKeys(e.secondaryMuscles), equipment: equipmentClass((e.equipment || []).join(' ')), steps: e.steps, tips: e.tips, drawings: e.drawings.map(d => 'data/exercises/drawings/' + d) };
    // The source data has a few ids twice (one copy without drawings): keep the copy that has drawings.
    const prev = byId.get(row.id);
    if (prev && prev.drawings.length >= row.drawings.length) continue;
    if (prev) list.splice(list.indexOf(prev), 1);
    byId.set(row.id, row);
    if (row.drawings.length) seen.add(normName(e.name));
    else if (!KEEP_LISTED.has(e.id)) {
      // no drawing at all: hidden from lists (the same exercise usually exists below with its own picture), but kept
      // so routines and workouts that saved this id still work (they show the muscle picture)
      row.hidden = true;
    }
    list.push(row);
  }
  for (const e of extra) {
    if (seen.has(normName(e.name)) || e.category === 'stretching') continue;
    // drawing matched from Everkinetic's unnamed groups; without one the muscle picture is shown (stick figures dropped, owner 0.9.6)
    const dr = (extraDrawings[e.id] || []).map(d => 'data/exercises/drawings/' + d);
    // same exercise as a drawn one under another name ("Barbell Curl" = "Biceps Curls with Barbell"): hidden from lists,
    // but kept (with the twin's drawing) so routines that saved it still work
    const twin = aliases[e.id] && byId.get('d:' + aliases[e.id]);
    list.push({ id: 'x:' + e.id, name: e.name, primary: muscleKeys(e.primaryMuscles), secondary: muscleKeys(e.secondaryMuscles), equipment: equipmentClass(e.equipment), steps: e.instructions, tips: [],
      drawings: dr.length ? dr : twin ? twin.drawings : [], hidden: !!twin && !dr.length, ...(twin ? { twin: twin.id } : {}) });
  }
  // 0.24.0 versions: added exercises borrow the drawing of the closest one (`from`), or show the muscle picture
  for (const e of more) {
    const from = e.from && byId.get(e.from) || list.find(x => x.id === e.from);
    const own = (extraDrawings[e.id] || []).map(d => 'data/exercises/drawings/' + d); // its own ChatGPT drawing (tools/exercises/make_version_prompts.py)
    list.push({ id: e.id, name: e.name, primary: e.primary || [], secondary: e.secondary || [], equipment: e.equipment || 'Other', steps: e.steps || [], tips: e.tips || [],
      ...(own.length ? { drawings: own } : { drawings: from ? from.drawings : [], ...(from ? { picFrom: from.id } : {}) }), added: true });
  }
  // the same exercise twice under two names: the dropped one is hidden from lists (kept for old routines, like the alias twins)
  for (const x of list) { const keep = versions.dup && versions.dup[x.id]; if (keep && !x.hidden) { x.hidden = true; x.twin = keep; } }
  for (const c of customEx) list.push(customExRow(c));
  // drawn exercises first, then alphabetical
  list.sort((a, b) => (b.drawings.length > 0) - (a.drawings.length > 0) || a.name.localeCompare(b.name));
  data.exercises = list; data.exById = new Map(list.map(e => [e.id, e]));
  data.versions = (versions.families || []).map(f => ({ ...f, members: f.members.filter(m => data.exById.has(m.id)) })).filter(f => f.members.length > 1);
  data.famOf = new Map(); for (const f of data.versions) for (const m of f.members) data.famOf.set(m.id, f);
  // 0.22.0: every food has fibre + vitamins & minerals (owner's rule). Database foods that miss some borrow them from the
  // similar food picked in like-map.json; own foods from the one saved with them (or picked now for older own foods).
  for (const [key, like] of Object.entries(likeMap)) { const f = data.foodByKey.get(key); if (f) fillFrom(f, data.foodByKey.get(like)); }
  for (const f of data.foods) if (f.custom) fillFrom(f, data.foodByKey.get(f.like) || likeFor(f.en, f.n));
  await loadLangData();
}

/* ---------- Every food has fibre + vitamins & minerals (0.22.0) ---------- */
// Owner: "every food in our database should have fibers and the vitamins besides the 3 big ones". Labels (shop products,
// own foods) and some database foods lack them; those are borrowed from a similar food in Frida (the Danish food database),
// scaled by calories (½-2×, as the takeaway dishes and the photo AI's estimates). Only MISSING values are filled; f.est lists
// them and f.likeKey says from which food (shown as "estimated" on the amount sheet). f.label keeps the food's own numbers
// ("Numbers wrong? Save my own copy" must not save the estimates as label values).
let likeMap = {};
export const MICRO_KEYS = ['vitA', 'vitD', 'vitE', 'vitK', 'vitB1', 'vitB2', 'niacin', 'vitB6', 'folate', 'vitB12', 'vitC', 'sodium', 'potassium', 'calcium', 'magnesium', 'iron', 'zinc', 'selenium', 'iodine', 'phosphorus'];
const NO_BORROW = new Set(['kcal', 'protein', 'carbs', 'fat', 'water', 'alcohol']);
export function borrowNutrients(n, like) {
  const out = { ...n }, est = [];
  if (!like || !like.n || !(n.kcal >= 0)) return { n: out, est };
  const r = like.n.kcal > 0 && n.kcal > 0 ? Math.min(2, Math.max(0.5, n.kcal / like.n.kcal)) : 1;
  for (const [k, v] of Object.entries(like.n)) {
    if (NO_BORROW.has(k) || typeof v !== 'number' || out[k] != null) continue;
    if (k === 'sodium' && out.salt != null) { out.sodium = Math.round(out.salt * 400); continue; } // the label's salt says it (mg)
    if (k === 'salt' && out.sodium != null) { out.salt = Math.round(out.sodium / 4) / 100; continue; }
    out[k] = Math.round(v * r * 1000) / 1000; est.push(k);
  }
  // never more fibre/sugar than carbs, saturated than all fat
  if (out.fibre != null && out.carbs != null && est.includes('fibre')) out.fibre = Math.min(out.fibre, Math.max(out.carbs, 0));
  if (out.sugar != null && out.carbs != null && est.includes('sugar')) out.sugar = Math.min(out.sugar, out.carbs);
  if (out.addedSugar != null && out.sugar != null) out.addedSugar = Math.min(out.addedSugar, out.sugar);
  if (out.satFat != null && out.fat != null && est.includes('satFat')) out.satFat = Math.min(out.satFat, out.fat);
  return { n: out, est };
}
// fills a food row in place (per-portion foods: scaled per 100 g of the like food by calories too, which is what counts)
export function fillFrom(f, like) {
  if (!f || !like || like === f || !f.n) return f;
  const { n, est } = borrowNutrients(f.n, like);
  if (est.length) { f.label = f.label || f.n; f.n = n; f.est = est; f.likeKey = like.key; }
  return f;
}
// picks the similar Frida food for an own food / AI label (the same idea as tools/foods/like_match.py, smaller):
// name search first, then the closest split of protein / carbs / fat and calories
let likePool = null;
// never a like food by macros alone (same list as tools/foods/like_match.py): infant milk for noodles, dried egg for seeds...
const BAD_LIKE = new Set(['Breast milk and  infant formula', 'Infant food', 'Dried egg', 'Offal and other organs', 'Offal and fish eggs', 'Marine mammals',
  'Yeast and baking powder', 'Bouillon, extracts and the like', 'Spices', 'Herbs', 'Salt', 'Seaweed and seaweed products', 'Whey and lactose',
  'Other aquatic animal products', 'Game', 'Game birds']);
const shares = n => { const p = n.protein || 0, c = n.carbs || 0, ft = n.fat || 0, e = 4 * p + 4 * c + 9 * ft; return e > 0 ? [4 * p / e, 4 * c / e, 9 * ft / e] : [0, 0, 0]; };
const likeDist = (a, b) => { const x = shares(a), y = shares(b); return Math.abs(x[0] - y[0]) + Math.abs(x[1] - y[1]) + Math.abs(x[2] - y[2]) + 0.5 * Math.abs(Math.log(((a.kcal || 0) + 15) / ((b.kcal || 0) + 15))); };
export function likeFor(name, n) {
  if (!n || !(n.kcal >= 0)) return null;
  likePool ||= data.foods.filter(f => /^f:/.test(f.key) && !f.est && f.n && f.n.kcal != null && f.n.fibre != null && !(f.n.alcohol > 0.5) && MICRO_KEYS.filter(k => f.n[k] != null).length >= 15);
  if (!likePool.length) return null;
  const fits = f => { const r = ((n.kcal || 0) + 15) / (f.n.kcal + 15); return r >= 0.5 && r <= 2 && likeDist(n, f.n) <= 0.6; };
  const words = String(name || '').split(/[^\p{L}]+/u).filter(w => w.length >= 4).sort((a, b) => b.length - a.length);
  for (const q of [name, ...words]) {
    if (!q) continue;
    const hit = searchFoods(q, 20, false, likePool).find(fits);
    if (hit) return hit;
  }
  // 0.23.0: a drink with (almost) no calories (BCAA water, energy drink) is like nothing by its macros: the closest one was
  // baby spinach (vitamin A, potassium) for NOCCO. It borrows nothing then; its own label vitamins stay.
  if (!(n.kcal >= 10)) return null;
  let best = null, bd = 1e9;
  for (const f of likePool) { if (BAD_LIKE.has(f.group) || f.common === false) continue; const d = likeDist(n, f.n); if (d < bd) { bd = d; best = f; } }
  return best;
}
// The user's own foods (typed in or scanned). Optional fields: brand, barcode, icon (pixel icon name), pack (grams).
export const customFoodRow = c => fillFrom({
  key: 'c:' + c.id, id: c.id, en: c.name, da: c.name, group: 'My foods', common: true, custom: true, everyday: true, cat: 'mine',
  n: c.per100g, like: c.like || '', brand: c.brand || '', barcode: c.barcode || '', icon: c.icon || '', pack: c.pack || 0, ...(c.portion && c.portion.g ? { portion: c.portion } : {}), ...(c.recipe ? { recipe: c.recipe } : {}),
  s: [c.name, c.brand || '', c.barcode || ''].join(' | ').toLowerCase(),
}, c.like && data.foodByKey && data.foodByKey.get(c.like)); // 0.22.0: fibre/vitamins the label lacks, from the similar food
// Same barcode written as 12 (UPC-A) or 13 (EAN-13) digits counts as the same product.
export const sameCode = (a, b) => !!a && !!b && a.replace(/^0+/, '') === b.replace(/^0+/, '');
// newest own copy first (a second "Numbers wrong?" copy must win over the first)
export const findByBarcode = code => data.foods.filter(f => f.custom && sameCode(f.barcode, code)).sort((a, b) => b.id - a.id)[0] || null;

/* ---------- Shop products (Open Food Facts, sold in Denmark; tools/foods/off_dk.py) ---------- */
// Loaded after the app has opened (about 1-2 MB), then kept. Searched in their own list ("From the shops") so the
// plain everyday foods still come first, and used by the barcode scanner without internet.
data.shop = [];
let shopP = null;
export function loadShop() {
  if (!shopP) shopP = getJson('data/foods/off-dk.json', { products: [] }).then(j => {
    data.shop = (j.products || []).map(p => {
      const n = { kcal: p.k, protein: p.p, carbs: p.cb, fat: p.f };
      if (p.su != null) n.sugar = p.su; if (p.sf != null) n.satFat = p.sf; if (p.fi != null) n.fibre = p.fi; if (p.sa != null) n.salt = p.sa;
      if (p.v) Object.assign(n, p.v); // 0.23.0: vitamins & minerals printed on the label (fortified drinks, cereals, plant milks)
      const extra = [p.b, ...(p.st || []), p.w].filter(Boolean).join(' '); // w: extra search words (0.23.0 sports products: "proteinbar")
      return { key: 'o:' + p.c, en: p.n, da: p.n, brand: p.b || '', stores: p.st || [], group: 'Shop product', common: true, shop: true, barcode: p.c,
        pack: p.pq || 0, portion: p.sq && p.sq < 400 ? { da: '1 portion', en: '1 serving', g: p.sq } : null /* 500 g crème fraîche is a pack, not a serving */, n, kw: extra, s: (p.n + ' | ' + extra).toLowerCase(), like: p.l };
    });
    // 0.22.0: fibre (when the label has none) + vitamins & minerals from the similar Frida food picked by like_fill.py
    for (const f of data.shop) if (f.like) fillFrom(f, data.foodByKey.get('f:' + f.like));
    for (const f of data.shop) if (!data.foodByKey.has(f.key)) data.foodByKey.set(f.key, f);
    data.shopByCode = new Map(data.shop.map(f => [f.barcode.replace(/^0+/, ''), f]));
    return data.shop;
  }).catch(() => { shopP = null; return []; });
  return shopP;
}
export const findShopBarcode = code => (data.shopByCode && data.shopByCode.get(String(code).replace(/^0+/, ''))) || null;
export const searchShop = (q, limit = 30) => searchFoods(q, limit, false, data.shop);
export const customExRow = c => ({ id: 'c:' + c.id, name: c.name, primary: c.primary || [], secondary: [], equipment: c.equipment || 'Other', steps: [], tips: [], drawings: [], custom: true, hidden: !!c.deleted });

// Persian UI: Persian dishes in Persian script; all other foods in English (the food databases have no Persian names)
// Translated data for the chosen language (0.17.0): exercise names + how-to steps (data/i18n/exercises-<lang>.json:
// {id: {n, s: [steps], t: [tips]}}) and Persian food names (data/i18n/foods-fa.json: {key: name}). The English name stays
// in nameEn and in the search text, so searching works in both languages.
async function loadLangData() {
  const code = lang();
  if (code === 'en') return;
  const ex = await getJson(`data/i18n/exercises-${code}.json`, {});
  for (const e of data.exercises) {
    const x = ex[e.id.replace(/^[dx]:/, '')] || ex[e.id];
    if (!x) continue;
    e.nameEn = e.name;
    if (x.n) e.name = x.n;
    if (Array.isArray(x.s) && x.s.length === (e.steps || []).length) e.steps = x.s;
    if (Array.isArray(x.t) && x.t.length === (e.tips || []).length) e.tips = x.t;
  }
  // hidden twins ("Barbell Curl" = "Biceps Curls with Barbell", only seen in old routines) borrow the twin's translation
  for (const e of data.exercises) {
    const tw = !e.nameEn && e.twin && data.exById.get(e.twin);
    if (tw && tw.nameEn) { e.nameEn = e.name; e.name = tw.name; e.steps = tw.steps; e.tips = tw.tips; }
  }
  // lists in the language's alphabetical order (drawn exercises first, as in loadData)
  const coll = new Intl.Collator(locale());
  data.exercises.sort((a, b) => (b.drawings.length > 0) - (a.drawings.length > 0) || coll.compare(a.name, b.name));
  if (code === 'fa') {
    const names = await getJson('data/i18n/foods-fa.json', {});
    for (const f of data.foods) { const n = names[f.key]; if (n && !f.fa) { f.fa = n; f.s += ' | ' + normDigits(n).toLowerCase(); } /* «۱٫۵٪» is found by 1.5 and ۱٫۵ */ }
    // 0.20.2: chain names typed the Persian way («بیگ مک», «برگر کینگ») find the chain items (their Persian names keep "Big Mac")
    for (const f of data.foods) {
      if (!f.takeaway) continue;
      const en = f.en.toLowerCase(), hit = FA_CHAIN.filter(([k]) => (k === 'max' ? f.key.startsWith('tk:max-') : en.includes(k))), add = hit.map(x => x[1]).join(' ');
      if (!add) continue;
      f.s += ' | ' + add; f.faChain = add; f.w = null; f.sf = null; f.ci = null;
      // 0.23.0: the chain's own name («برگر کینگ») only says which chain; a product name («بیگ مک», «ناگت») is a real match word
      f.faBrand = hit.filter(([k]) => FA_BRANDS.has(k)).map(x => x[1]).join(' '); f.faProd = hit.filter(([k]) => !FA_BRANDS.has(k)).map(x => x[1]).join(' ');
      if (!f.chain) f.kw = (f.kw || '') + ' ' + add; // weighed takeaway rows named after a chain dish
    }
  }
}
// One language for everything (0.17.0, owner: no separate food-names setting): Danish → Danish names, Persian → Persian names
// (data/i18n/foods-fa.json + Persian dishes; English when a food has none yet), English → English.
export const foodName = f => (lang() === 'fa' ? f.fa || f.niceEn || f.en : lang() === 'da' ? f.niceDa || f.da || f.en : f.niceEn || f.en);
// The name of a logged food in the CURRENT language (own foods keep their typed name; quick adds with the default name
// "Quick add" are shown in the current language — it was stored in the language used then)
export const QUICK_NAMES = ['Quick add', 'Hurtig tilføjelse', 'افزودن سریع'];
export const entryName = e => {
  if (e.foodKey === 'q:quick' && QUICK_NAMES.includes(e.name)) return t('Quick add');
  const fd = data.foodByKey.get(e.foodKey), base = fd && !fd.custom ? foodName(fd) : e.name;
  if (!e.recipe) return base;
  // 0.27.0: logged with one of the user's own recipes: "Ghormeh sabzi · Mom's" (a renamed recipe shows its new name)
  const r = ((data.recipes || {})[e.foodKey] || []).find(x => x.id === e.recipe.id);
  return `${base} · ${iso(r ? r.name : e.recipe.name || '')}`;
};
// Second line under a name: nothing (the whole app is in one language now)
export const foodAlt = () => '';
// The exact food in the Danish food database, shown so it is clear where the numbers come from.
export const fridaName = f => (f.custom ? t('Your own food') : f.persian ? (f.method === 'calculated from recipe' ? t('Persian dish · calculated from a traditional recipe') : t('Persian dish · from published nutrition data')) : f.cuisine === 'peruvian' ? (/^label/.test(f.method) ? t('Peruvian drink · from the product label') : /^measured/.test(f.method) ? t('Peruvian dish · from published nutrition data') : t('Peruvian dish · calculated from a traditional recipe')) : f.coffee ? t('Café recipe, checked against Starbucks and Coffee#1 nutrition sheets') : f.shop ? t('Open Food Facts (check against the label)') : f.takeaway ? (f.chain ? chainSource(f) : f.brand ? t('{brand} (official values)', { brand: f.brand }) : t('DTU, weighed Danish takeaway (2024)')) : lang() === 'da' ? f.da : lang() === 'fa' ? f.fa || f.en : f.en);
// Chain items (0.21.0): where the numbers come from, short ("Data:" line) and long (sources sheet). Country names are
// English keys translated at display (tools/i18n/dynamic.json).
const chainSource = f => (f.how === 'label' ? t('{brand} Denmark (product labels)', { brand: f.brand }) : /^dk/.test(f.how) ? t('{brand} Denmark (official values)', { brand: f.brand }) : f.how === 'official' ? t('{brand} {country} (official values)', { brand: f.brand, country: t(f.country) }) : t('{brand} (estimate)', { brand: f.brand }));
export const chainNote = f => {
  const v = { brand: f.brand, country: t(f.country || '') };
  return f.how === 'dk-menu' ? t('Numbers from {brand} Denmark. Its website shows them for whole menus, so this is the menu minus medium fries and a sugar-free drink.', v)
    : f.how === 'dk-meal' ? t('Numbers from {brand} Denmark for the whole menu: the burger, medium fries and a sugar-free drink. With a normal soft drink, add the drink separately.', v)
    : f.how === 'dk-size' ? t('Worked out from the numbers {brand} Denmark gives for the other sizes of this item.', v)
    : f.how === 'dk' ? t('Numbers from {brand} Denmark.', v)
    : f.how === 'label' ? t('Numbers from the labels of {brand} products sold in Denmark (Open Food Facts and Wolt), not from {brand} itself.', v)
    : f.how === 'official' ? t('Official {brand} numbers from {country} for the same product; no Danish numbers could be read for it.', v)
    : t('An estimate: no official numbers could be read for this item, so they come from nutrition sites and similar products.');
};
// 0.21.0 (owner: "it only added the kcals, no vitamins, no proteins"): McDonald's and Burger King items had only kcal, and a
// diary row / saved meal keeps its OWN copy of the numbers. Once (kv 'chainFix'), every kcal-only copy of a chain item gets
// the item's full numbers; items that were counted in grams before (McFeast, small/large fries, McFlurry) are now counted in
// portions, so their grams become portions (254 g of McFeast = 1 portion). Runs again after an older backup is restored
// (its kv has no 'chainFix'). Only when the chain items were loaded (offline first start: try again next time).
const CHAIN_FIX = 1;
export async function upgradeChainRows() {
  if (!data.foods.some(f => f.chain) || (await db.kv('chainFix', 0)) >= CHAIN_FIX) return 0;
  const fix = e => {
    const f = e && e.foodKey && data.foodByKey.get(e.foodKey);
    if (!f || !f.chain || !e.n || e.n.protein != null || f.n.protein == null) return null; // full copies stay as they are
    const out = { ...e, n: { ...f.n } };
    if (f.perPortion && e.unit !== 'portion') { out.grams = Math.max(1, Math.round(e.grams / (f.oldG || 100) * 100)); out.unit = 'portion'; }
    return out;
  };
  let n = 0;
  for (const e of await db.all('foodLog')) { const x = fix(e); if (x) { await db.put('foodLog', x); n++; } }
  const meals = await db.kv('savedMeals', []);
  if (Array.isArray(meals)) {
    let changed = false;
    const next = meals.map(m => (m && Array.isArray(m.items) ? { ...m, items: m.items.map(it => { const x = fix(it); if (x) changed = true; return x || it; }) } : m));
    if (changed) await db.setKv('savedMeals', next);
  }
  await db.setKv('chainFix', CHAIN_FIX);
  return n;
}
// Amount as people say it: "1.5 portions" for per-portion foods (grams = portions × 100), else grams.
// 0.23.0: portions as people say them: ⅛ (one slice of a whole pizza), ¼, ½, ¾, 1½...; else up to 2 decimals (0.25 showed "0.3")
const FRACS = [[0.125, '⅛'], [1 / 6, '⅙'], [0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾']];
export const portionNum = p => {
  const whole = Math.floor(p + 1e-6), rest = p - whole;
  if (rest < 0.005) return fmt(whole);
  const fr = FRACS.find(([v]) => Math.abs(rest - v) < 0.006);
  return fr ? (whole ? fmt(whole) : '') + fr[1] : fmt(p, 2);
};
export const amountText = (f, grams) => (f && f.unit === 'quick' ? t('quick add') : f && (f.perPortion || f.unit === 'portion') ? tn(grams <= 100 ? 1 : 2, '{n} portion', '{n} portions', { n: portionNum(grams / 100) }) : t('{n} g', { n: fmt(grams) }));
export const portionText = p => (!p ? '' : lang() === 'da' ? p.da || p.en : t(p.en)); // Persian: data/i18n/fa.json has the portion words
// "1 dip (28 g)" already says its weight: no second "(28 g)" (0.23.0)
export const portionLabel = f => { if (!f.portion) return ''; const l = portionText(f.portion); return f.perPortion ? l : !f.portion.g ? '' : /\d\s*(g|ml|cl)\b/i.test(f.portion.en || '') ? l : t('{label} ({n} g)', { label: l, n: fmt(f.portion.g, 1) }); };

// Food search. Whole-word matches beat partial ones ("cola" should not find "chocolate"),
// and foods whose name starts with the search word come first.
const stem = w => (w.length > 5 && w.endsWith('oes') ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w); // potatoes → potato
// ZWNJ (Persian half-space) joins one word: «سیب‌زمینی» (potato) is one word, not «سیب» (apple) + «زمینی»
const FA_CHAIN = [['mcdonald', 'مک‌دونالد مک‌دونالدز مکدونالد مک دونالد دونالدز'], ['big mac', 'بیگ‌مک بیگ مک'], ['mcchicken', 'مک‌چیکن مک چیکن'], ['mcnugget', 'ناگت'],
  ['filet-o-fish', 'فیله فیش'], ['mcwrap', 'مک‌رپ رپ'], ['burger king', 'برگرکینگ برگر کینگ'], ['whopper', 'واپر ووپر'], ['max', 'مکس'], ['mcflurry', 'مک‌فلوری'], ['quarter pounder', 'کوارتر پوندر'],
  // 0.23.0 chains
  ['subway', 'ساب‌وی سابوی ساب وی'], ['starbucks', 'استارباکس'], ['five guys', 'فایو گایز فایوگایز'], ["domino's", 'دومینوز دومینو'],
  ["carl's jr", 'کارلز جونیور کارلز'], ['circle k', 'سیرکل کی سیرکل‌کی'], ['7-eleven', 'سون الون سون‌الون سون ایلون'],
  ['lagkagehuset', 'لاگکاگه‌هوست لاگکاگه هوست'], ['emmerys', 'امریز']];
const FA_BRANDS = new Set(['mcdonald', 'burger king', 'max', 'subway', 'starbucks', 'five guys', "domino's", "carl's jr", 'circle k', '7-eleven', 'lagkagehuset', 'emmerys']);
// words in a chain's name that say nothing about the chain ("burger" in MAX Burgers / Burger King): typing them is not
// asking for that chain (searchFoods)
const BRAND_STOP = new Set(['burger', 'burgers', 's', 'jr', 'k', 'the', 'برگر', 'کی']);
// 0.23.0 (bug hunt): a chain's name is never a match word for its items ("burger" found Burger King's nuggets and soft ice,
// "veggie burger" MAX Burgers' nuggets). The other names tools/foods/takeaway.py adds to their kw (BRAND_WORDS) count as the
// chain too; typing one of them asks for that chain.
const BRAND_ALIAS = { "McDonald's": 'mcdonalds mcdonald mcd macdonalds mc donalds', 'Burger King': 'burgerking bk', 'MAX Burgers': 'max maxburgers',
  '7-Eleven': '7eleven seven eleven 7 eleven seveneleven', 'Circle K': 'circlek circle k', "Domino's": 'dominos domino', Subway: 'subway', Starbucks: 'starbucks',
  Lagkagehuset: 'lagkagehuset ole steen', 'Five Guys': 'fiveguys five guys', "Carl's Jr.": 'carls jr carlsjr carl junior', Emmerys: 'emmerys' };
// "(no coffee)" says what is NOT in it: "starbucks kaffe" found the cream Frappuccinos first
const NO_COFFEE = /\((?:no coffee|uden kaffe|بدون قهوه)\)|\b(?:no coffee|uden kaffe)\b|،?\s*بدون\s*قهوه/gi;
// match words of a chain item: names and kw without the chain's name; what a menu name has in brackets ("(medium fries,
// Coca-Cola Zero)") are side words that count little (a menu is not fries)
function chainWords(f) {
  const phrases = [f.brand, f.place].filter(Boolean).map(x => x.toLowerCase());
  const cut = x => { x = String(x || '').toLowerCase().replace(NO_COFFEE, ' '); for (const ph of phrases) x = x.split(ph).join(' '); return x; };
  const bw = new Set([...wordsOf(f.brand || ''), ...wordsOf(f.place || ''), ...wordsOf(BRAND_ALIAS[f.brand] || ''), ...wordsOf(f.faBrand || '')].map(fold).filter(w => !BRAND_STOP.has(w)));
  const parts = x => { const c = cut(x); return [wordsOf(c.replace(/\([^)]*\)/g, ' ')), wordsOf((c.match(/\([^)]*\)/g) || []).join(' '))]; };
  const [en, enSide] = parts(f.en), [da, daSide] = parts(f.da), [fa, faSide] = parts((f.fa || '').replace(/\s*\([^()]*\)\s*$/, '')); // Persian names end with "(Brand)"
  const kww = [...wordsOf(cut(f.kw)), ...wordsOf(f.faProd || '')].filter(w => !bw.has(fold(w)));
  f.w = [en, da, en, da, fa]; f.kww = kww; f.faw = fa; f.allW = [...en, ...da, ...fa, ...kww]; f.allF = f.allW.map(fold);
  f.sideF = [...enSide, ...daSide, ...faSide].map(fold);
  f.head = en.filter(w => /[a-zæøå]/.test(w)).pop() || '';
  f.nameW = [en, da, fa].map(ws => ws.join(' '));
  f.ci = { bw: [...bw] };
}
const isBrandOf = (bw, t) => !!t && !BRAND_STOP.has(t) && bw.some(w => w === t || (t.length >= 3 && w.length >= 3 && (w.startsWith(t) || t.startsWith(w))));
let allBrandW = null; // every chain's words (searchFoods: "starbucks cappuccino" found nothing → search "cappuccino")
const wordsOf = s => s.toLowerCase().replace(/\u200c/g, '').split(/[^\p{L}\p{N}%]+/u).filter(Boolean).map(stem);
// 0.23.0: Latin letters without their accents, so "pagen" finds Pågen, "smor" finds smør, "creme" finds crème
// (the photo AI and people on a non-Danish keyboard type them that way). Persian letters are left alone.
export const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/ß/g, 'ss').normalize('NFC');
// everydayOnly: search only the short everyday list (and the user's own foods).
export function searchFoods(q, limit = 60, everydayOnly = false, list = null) {
  const toks = normDigits(q).toLowerCase().replace(/\u200c/g, '').split(/[^\p{L}\p{N}%]+/u).filter(Boolean); // ignores commas and other punctuation
  if (!toks.length) return [];
  const stems = toks.map(stem);
  const ftoks = toks.map(fold), fstems = stems.map(fold);
  const joined = toks.length > 1 ? toks.join('') : ''; // «سیب زمینی» typed with a space = the one word «سیب‌زمینی»
  const res = [];
  for (const f of list || (everydayOnly ? data.everyday.concat(data.foods.filter(x => x.custom)) : data.foods)) {
    if (!everydayOnly && !settings.showRare && !f.common) continue;
    if (!toks.every((t, i) => f.s.includes(t) || (f.s.includes('\u200c') && f.s.replace(/\u200c/g, '').includes(t)) || (f.sf ??= fold(f.s)).includes(ftoks[i]))) continue;
    // name word lists; for everyday foods the friendly names come first and count most
    if (!f.w || (f.chain && !f.ci)) { if (f.chain) chainWords(f); else { f.w = (f.everyday && !f.custom ? [f.niceEn, f.niceDa, f.en, f.da] : [f.en, f.da]).map(wordsOf); f.kww = wordsOf(f.kw || ''); f.faw = wordsOf(f.fa || ''); f.w.push(f.faw); f.allW = [...f.w.flat(), ...f.kww]; f.allF = f.allW.map(fold); } }
    let score = 0, ok = true;
    const nice = f.everyday && !f.custom;
    const brandTok = f.chain ? stems.map((t, i) => isBrandOf(f.ci.bw, fstems[i]) || isBrandOf(f.ci.bw, ftoks[i])) : [], brandTyped = brandTok.some(Boolean);
    stems.forEach((t, i) => {
      if (!ok) return;
      // the chain's name typed ("starbucks", «مک‌دونالد»): it picks the chain, and is not a word of the product
      if (brandTok[i]) { score += 40; return; }
      const all = f.allW, ft = fstems[i], allF = f.allF;
      const exact = all.includes(t) || allF.includes(ft), prefix = all.some(w => w.startsWith(t)) || allF.some(w => w.startsWith(ft));
      // Danish joins words (letmælk, rugbrød), so a word ending in the search term is a good match,
      // as long as a real word sits in front of it ("ru" + "cola" is not one)
      const suffix = !exact && t.length > 2 && allF.some(w => w.endsWith(ft) && w.length - ft.length >= 3);
      // a short term found only in the middle of a word is noise ("cola" inside "chocolate")
      if (!exact && !prefix && !suffix && t.length < 5) ok = false;
      if (f.chain && !exact && !prefix && !suffix) {
        // a chain item: the word must be one of its own words (not only in the chain's name), or a side word of a menu
        if (f.sideF.some(w => w === ft || w.startsWith(ft))) { ok = true; score += 10; return; }
        // "burger king", «برگر کینگ», "max burger": "burger" is part of the chain's name typed with it
        if (brandTyped && BRAND_STOP.has(t) && f.s.includes(t)) { ok = true; return; }
        if (!(ft.length >= 5 && allF.some(w => w.includes(ft)))) { ok = false; return; }
      }
      score += exact ? 40 : suffix ? 32 : prefix ? 15 : 0;
      if (nice) {
        // the thing itself, not an ingredient: English puts it last ("Semi-skimmed milk"),
        // Danish first or at the end of a compound ("Mælk", "Letmælk")
        // (the head word comes from the name before any "(…)": "Dopiazeh aloo (… with fried onions)" is not an onion; 0.20.2)
        if (!f.head) f.head = wordsOf((f.niceEn || '').split('(')[0]).filter(w => /[a-zæøå]/.test(w)).pop() || '';
        const enHead = f.head, daHead = f.w[1][0] || '';
        // Persian names start with the thing itself («سیب سبز»)
        // "Rice, cooked" / "Potatoes, boiled": the food comes first (only when the comma follows 1-2 words: not "Shawarma plate with fries, salad…")
        const enFirst = /^[^,(]+,/.test(f.niceEn || '') && wordsOf(f.niceEn.split(',')[0]).length <= 2 ? f.w[0][0] : '';
        // a Persian DISH named after its first ingredient («شیر برنج», «ماست و موسیر», «مرغ ترش») is not that food (0.20.2)
        const faFirst = f.faw[0] === t && !(f.persian && f.faw.length > 1 && !['bread', 'kebab'].includes(f.kind)); // «نان بربری», «کباب کوبیده»: the dish type
        if (enFirst === t) score += 70; // "Rice, cooked" before "Pudding rice"
        else if (enHead === t || daHead === t || faFirst) score += 60;
        else if (t.length > 2 && daHead.endsWith(t) && daHead.length - t.length >= 3) score += 45;
        if (f.w[0].includes(t) || f.w[1].includes(t) || f.faw.includes(t)) score += 20;
        // the extra search words say what the food is, so they count a lot
        if (f.kww.includes(t)) score += 45; // (a chain's kw has no chain name in it: «برگر» from «برگر کینگ» says nothing about a Whopper)
      } else if (i === 0 && f.w.some(ws => ws[0] === t)) score += 60;
      else if (i === 0 && t.length > 2 && f.w.some(ws => ws[0] && ws[0].endsWith(t))) score += 30;
      else if (i === 0 && f.w.some(ws => ws[0] && ws[0].startsWith(t))) score += 20;
    });
    if (!ok) continue;
    if (joined && f.faw[0] === joined) score += 160; // worth as much as both words matching exactly in the name
    // 0.20.2: the search is the food's whole name ("tomato" → Tomato, «بادمجان» → eggplant, "butter" → Butter, not Peanut butter)
    const qn = stems.filter((t, i) => !(f.chain && (isBrandOf(f.ci.bw, t) || isBrandOf(f.ci.bw, ftoks[i])))).join(' '), nameW = (f.nameW ||= [wordsOf((f.niceEn || f.en || '').split('(')[0]), wordsOf((f.niceDa || f.da || '').split('(')[0]), wordsOf((f.fa || '').split(/[(،,]/)[0])].map(ws => ws.join(' ')));
    if (nameW.includes(qn) || (qn.includes(' ') && nameW.some(n => n.replace(/ /g, '') === qn.replace(/ /g, '')))) score += 100; // «سیب زمینی سرخ کرده» = «سیب‌زمینی سرخ‌کرده»
    if (!nice && /\braw\b|\brå\b|average values/.test(f.s)) score += 8;
    if (f.custom) score += 30;
    if (f.everyday) score += 25;
    if (f.measured) score += 2; // weighed by DTU beats an estimate with a similar name (kebab dürüm before chicken dürüm)
    // 0.23.0: a chain's item comes after the plain food unless the chain is typed too ("latte" → Caffe latte, then
    // Starbucks/MAX lattes; "starbucks latte" → Starbucks first). 500+ chain items used to push the plain ones down.
    // 0.23.0 bug hunt: more than the head-word bonus, so "wrap" / "ice cream" / "burger" show the plain food first
    if (f.chain && !brandTyped) score -= 130;
    // shorter names first; among everyday foods the list order (most common first) breaks ties
    score -= Math.min((nice ? f.niceEn : f.en).length, 60) / (nice ? 30 : 4);
    if (nice && !(f.cat === 'persian' && lang() === 'fa')) score -= f.rank * 0.1; // Persian UI: Persian dishes are not "last in the list"
    res.push([score, f]);
  }
  // 0.23.0: a chain + a product it doesn't sell ("starbucks cappuccino") found nothing at all: search for the product alone
  if (!res.length && !list && toks.length > 1) {
    allBrandW ||= [...new Set(data.foods.filter(x => x.chain).flatMap(x => { if (!x.ci) chainWords(x); return x.ci.bw; }))];
    const rest = toks.filter((t, i) => !isBrandOf(allBrandW, fstems[i]) && !isBrandOf(allBrandW, ftoks[i]));
    if (rest.length && rest.length < toks.length) return searchFoods(rest.join(' '), limit, everydayOnly, list);
  }
  return res.sort((a, b) => b[0] - a[0]).slice(0, limit).map(r => r[1]);
}

const squash = s => s.replace(/[\s\-_\u200c]/g, '');
export function searchExercises(q, part, equip, limit = 80) {
  const toks = normDigits(q).toLowerCase().split(/\s+/).filter(Boolean);
  const want = part && part !== 'All' ? BODY_PARTS[part] : null;
  const out = [];
  for (const e of data.exercises) {
    if (e.hidden) continue;
    if (want && !e.primary.some(m => want.includes(m))) continue;
    if (equip && equip !== 'All' && e.equipment !== equip) continue;
    const n = e.name.toLowerCase(), ne = (e.nameEn || '').toLowerCase(); // translated name or the English one
    // "deadlift" finds "Dead Lifts", "pulldown" finds "Pull Down": also compare without spaces and hyphens
    if (!toks.every(t => n.includes(t) || ne.includes(t) || squash(n).includes(squash(t)) || squash(ne).includes(squash(t)))) continue;
    out.push(e);
  }
  if (toks.length) {
    const q = squash(toks.join(' '));
    const r1 = s => { const n = squash(s.toLowerCase()); return n === q ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : 3; };
    // the better of the shown name and the English one ("bench press" in Danish ranks Bench Press first)
    const rank = e => Math.min(r1(e.name), e.nameEn ? r1(e.nameEn) : 9) * 1000 + (e.drawings.length ? 0 : 500) + e.name.length;
    out.sort((a, b) => rank(a) - rank(b));
  }
  return out.slice(0, limit);
}

/* ---------- Pixel-art food icons ---------- */
const iconCache = new Map();
export function iconNameFor(f, depth = 0) {
  const ic = data.icons; if (!ic) return null;
  if (f.icon && ic.icons[f.icon]) return f.icon; // chosen by the user for their own food
  const n = f.en.toLowerCase();
  for (const [word, name] of ic.keywords || []) if (n.includes(word)) return name;
  // 0.22.0: shop products / own foods have no food group: the similar food's picture fits (rye chips → crisps)
  const like = !depth && f.likeKey && data.foodByKey && data.foodByKey.get(f.likeKey);
  if (like && like !== f) return iconNameFor(like, 1);
  return (ic.groupMap || {})[f.group] || ic.default;
}
export function foodIconUrl(f) { return iconUrl(iconNameFor(f)); }
export function iconUrl(name) {
  const ic = data.icons; if (!ic) return '';
  if (!ic.icons[name]) name = ic.default;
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
  await dataReady(); // 0.25.0: the exercise list may still be loading (an empty list must never be marked "all downloaded")
  const urls = [...new Set(data.exercises.flatMap(e => e.drawings))];
  // "already downloaded?" key: changes when a drawing is added, renamed or replaced (DRAW_VERSION), not only the count
  let sum = 0; for (const u of urls) for (let i = 0; i < u.length; i++) sum = (sum * 31 + u.charCodeAt(i)) | 0;
  const key = `${DRAW_VERSION}:${urls.length}:${sum}`;
  // the marker lives in THIS browser (localStorage), not in the database: the database goes into backups, and a backup
  // restored on a new phone / in the Android app must not claim that the drawings are already downloaded there
  let mark = null; try { mark = localStorage.getItem('drawingsCached'); } catch { /* private mode: check the cache */ }
  const cache = await caches.open('ua-drawings-' + DRAW_VERSION).catch(() => null);
  if (!cache) return;
  if (mark === key && (await cache.keys()).length >= urls.length) return;
  try {
    // 4 at a time: leaves free connections for the update check and the user's own taps (0.25.0; was 8)
    for (let i = 0; i < urls.length; i += 4) {
      await Promise.all(urls.slice(i, i + 4).map(async u => { if (!(await cache.match(u))) await cache.add(u); }));
    }
    try { localStorage.setItem('drawingsCached', key); } catch { /* fine: the cache check above still works */ }
  } catch { /* try again next launch */ }
}

/* ---------- Exercise versions (0.24.0): families of the same movement ("Triceps pushdown": straight bar / V-bar / rope ...) ---------- */
const inLang = (o, en) => (lang() === 'fa' ? o.fa : lang() === 'da' ? o.da : '') || en;
export const familyName = f => inLang(f, f.name);
export const versionLabel = m => inLang(m, m.v);
// the other versions of an exercise (visible ones, in the family's order) → [{ ex, label }]
export function versionsOf(id) {
  const ex = data.exById.get(id), f = data.famOf.get(id) || (ex && ex.twin && data.famOf.get(ex.twin));
  if (!f) return null;
  return { family: f, list: f.members.map(m => ({ ex: data.exById.get(m.id), label: versionLabel(m), id: m.id })).filter(x => x.ex && !x.ex.hidden) };
}
