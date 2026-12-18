// Water & supplements tracker (owner, 0.10.0): glasses of water toward a daily goal, creatine, vitamins and any
// number of the user's own items ("Fish oil", "Protein shake"...). Each one can be switched on or off.
// Small version on Progress (habitsMini, always today), full version on Food (habitsCard, the Food day), setup sheet
// (habitsSheet). Counts per day: habitLog store { date, c: { id: count } }. Pixel art: data/habit-icons.json.
import { h, db, fmt, num, today, settings, saveSettings } from './core.js';
import { sheet, toast, numInput, confirmBox } from './ui.js';
import { refresh } from './app.js';
import { native, pushWidgets } from './native.js';
import { t, tn, iso, normDigits } from './i18n.js';
import { data, dataReady, foodName } from './data.js';
import { daySweat, sweatWaterOn, sweatSheet, litresOf } from './sweat.js';
import { bodyNow, refKg } from './follow.js';

/* ---------- pixel art ---------- */
let icons = null;
const urls = new Map();
export const OWN_ICONS = [['pill', 'Pill'], ['drop', 'Oil drop'], ['shaker', 'Shaker'], ['heart', 'Heart'], ['star', 'Star'], ['leaf', 'Leaf'], ['tooth', 'Tooth'], ['vitamins', 'Pill bottle'], ['creatine', 'Tub']];
export async function loadHabitIcons() {
  const sp = loadSupplements(); // the product catalogue, needed wherever items are drawn (names, what is in them)
  if (!icons) { try { icons = (await (await fetch('data/habit-icons.json')).json()).icons; } catch { /* try again next time */ } }
  await sp;
}
// frac (0-1) = how full the water glass is; other icons ignore it.
export function habitIconUrl(name, frac = 1) {
  const d = icons && icons[name];
  if (!d) return '';
  // any water at all shows at least a little in the glass (with a big goal 1 glass would round down to empty)
  let lvl = d.fill ? Math.round(Math.max(0, Math.min(1, frac)) * 12) : 12;
  if (d.fill && frac > 0 && lvl === 0) lvl = 1;
  const key = name + ':' + lvl;
  if (urls.has(key)) return urls.get(key);
  const c = document.createElement('canvas'); c.width = c.height = 16;
  const g = c.getContext('2d');
  const wrows = d.fill ? d.rows.map((r, y) => (r.includes(d.fill) ? y : -1)).filter(y => y >= 0) : [];
  const n = Math.max(lvl ? 1 : 0, Math.round(lvl / 12 * wrows.length)), filled = new Set(wrows.slice(wrows.length - n)), top = n ? wrows[wrows.length - n] : -1;
  d.rows.forEach((row, y) => [...row].forEach((ch, x) => {
    let col = d.palette[ch];
    if (d.fill && ch === d.fill) col = y === top ? d.top : filled.has(y) ? d.water : d.empty;
    if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); }
  }));
  const u = c.toDataURL(); urls.set(key, u); return u;
}
const pic = (hb, n, cls) => {
  const done = n >= hb.goal, cup = isCup(hb);
  const u = habitIconUrl(hb.icon, hb.id === 'water' ? n / hb.goal : 1);
  // cups: grey until the first cup, never a tick (more cups are fine); ticked items: grey until done, then ✓
  const todo = cup ? n === 0 : hb.id !== 'water' && !done;
  return h('span', { class: 'hpic ' + cls + (todo ? ' todo' : '') + (done && !cup ? ' done' : '') },
    u ? h('img', { src: u, alt: '' }) : null, done && !isCount(hb) ? h('i', { class: 'hcheck', 'aria-hidden': 'true' }, '✓') : null);
};

/* ---------- data ---------- */
// What one dose of a supplement contains (owner 0.12.5: "this is my vitamin" — Solaray Multi-Vita-Min Spektro,
// label photographed 1 Dec 2026, "Næringsindhold 1 kapsel"; minerals matched to their names by the %RI column).
// Every time Vitamins is ticked (app or widget), one capsule is added to that day's Vitamins & minerals on Food.
// Keys = the food database's nutrient keys (same units); `extra` = nutrients the food database does not track.
export const PILLS = {
  spektro: {
    name: 'Solaray Spektro', short: 'Spektro', dose: '1 capsule', kind: 'multi', goal: 1,
    n: { vitA: 300, vitD: 10, vitE: 30, vitK: 25, vitC: 90, vitB1: 2.4, vitB2: 2.9, niacin: 10, vitB6: 3.0, folate: 230, vitB12: 10,
         calcium: 200, magnesium: 90, iron: 5.0, zinc: 4.0, selenium: 32 },
    extra: [['Biotin', 56, 'µg', 50], ['Pantothenic acid (B5)', 4.7, 'mg', 6], ['Copper', 0.5, 'mg', 1], ['Manganese', 1.6, 'mg', 2], ['Chromium', 63, 'µg', 40]],
  },
  // 0.20.0: the owner's own bottles, photographed 4 Dec 2026 (numbers copied in tools/supplements/labels.md).
  // Webber Naturals Multi for Men 50+: vitamin A = 275 µg retinol + 1000 µg beta-carotene ÷ 6 = 442 µg (the label's 49 %).
  'webber-men50': {
    name: 'Webber Naturals Multi Men 50+', short: 'Multi Men 50+', dose: '1 capsule', kind: 'multi', goal: 1,
    n: { vitA: 442, vitD: 25, vitE: 23, vitK: 60, vitC: 150, vitB1: 5, vitB2: 5, niacin: 32.5, vitB6: 10, folate: 250, vitB12: 20,
         calcium: 100, magnesium: 65, zinc: 15, potassium: 10, selenium: 60, iodine: 25 },
    extra: [['Biotin', 50, 'µg', 50], ['Pantothenic acid (B5)', 20, 'mg', 6], ['Copper', 0.75, 'mg', 1], ['Manganese', 1.5, 'mg', 2], ['Chromium', 100, 'µg', 40],
      ['Molybdenum', 20, 'µg', 50], ['Vanadium', 25, 'µg', 0], ['Choline', 5, 'mg', 0], ['Inositol', 12.5, 'mg', 0], ['Lutein', 500, 'µg', 0], ['Lycopene', 15, 'µg', 0]],
  },
  // One softgel = 900 mg omega-3 (600 EPA + 300 DHA); reference = EFSA's 250 mg EPA + DHA a day.
  'webber-omega3': {
    name: 'Webber Naturals Omega-3 900 mg', short: 'Omega-3', dose: '1 softgel', kind: 'other', item: 'Omega-3', icon: 'drop', goal: 1,
    n: {}, extra: [['Omega-3 (EPA + DHA)', 900, 'mg', 250], ['EPA', 600, 'mg', 0], ['DHA', 300, 'mg', 0]],
  },
  // 300 tablets = a 100-day supply (Costco), so 3 a day by default.
  'kirkland-gcm': {
    name: 'Kirkland Glucosamine Chondroitin & MSM', short: 'Glucosamine', dose: '1 tablet', kind: 'other', item: 'Glucosamine', icon: 'pill', goal: 3,
    n: {}, extra: [['Glucosamine sulfate', 500, 'mg', 0], ['Chondroitin sulfate', 400, 'mg', 0], ['MSM', 400, 'mg', 0]],
  },
};
/* ---------- supplements sold in Denmark (0.23.0, owner: "supplements you can buy in Denmark that have a barcode I can
   scan") ---------- */
// data/supplements.json (tools/supplements/build.py): products with what ONE tick contains + their barcodes. They join
// PILLS (the 4 bottles above stay as they are; research barcodes for those bottles point at their built-in keys).
const PILL_CODES = new Map(); // barcode without leading zeros -> PILLS key
let suppP = null;
export function loadSupplements() {
  if (!suppP) suppP = fetch('data/supplements.json').then(r => (r.ok ? r.json() : Promise.reject(r.status))).then(j => {
    for (const [k, p] of Object.entries(j.products || {})) if (!PILLS[k]) PILLS[k] = { ...p, catalogue: true };
    for (const [c, k] of Object.entries(j.codes || {})) if (PILLS[k]) PILL_CODES.set(c, k);
  }).catch(() => { suppP = null; });
  return suppP;
}
export const pillForCode = code => PILL_CODES.get(normDigits(String(code)).replace(/\D/g, '').replace(/^0+/, '')) || null;
const OWN_PILLS = ['spektro', 'webber-men50', 'webber-omega3', 'kirkland-gcm']; // the owner's bottles: always offered first
const multis = () => Object.keys(PILLS).filter(k => PILLS[k].kind === 'multi');
const fold = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/å/g, 'a');
const wordsOf = s => fold(normDigits(s)).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
// every typed word must start a word of the product (brand, name, short name, item in English and in the app language)
export function searchPills(q, limit = 30) {
  const qw = wordsOf(q);
  if (!qw.length) return [];
  const hits = [];
  for (const [k, p] of Object.entries(PILLS)) {
    const ws = wordsOf([p.brand, p.name, p.short, p.item, t(p.item || ''), p.kind === 'multi' ? 'multivitamin multi ' + t('Multivitamin') : ''].join(' '));
    if (qw.every(w => ws.some(x => x.startsWith(w)))) hits.push(k);
  }
  return hits.sort((a, b) => (OWN_PILLS.includes(b) - OWN_PILLS.includes(a)) || PILLS[a].name.localeCompare(PILLS[b].name)).slice(0, limit);
}
// The built-in item a product goes into: a multivitamin is what the Vitamins item contains, a creatine product fills the
// built-in Creatine item; anything else is its own item.
const builtFor = (p, list) => (p.kind === 'multi' ? list.find(x => x.id === 'vitamins') : /^creatine$/i.test(p.item || '') ? list.find(x => x.id === 'creatine') : null);
const brandOf = p => p.brand || String(p.name || '').split(' ')[0];
// An item on the list that is "the same thing" as product k but another product (0.23.0 bug hunt: Matas Magnesium +
// Bodylab Magnesium gave two rows both called "Magnesium"; a typed "Magnesium" too)
const sameItem = (k, list) => {
  const p = PILLS[k], names = [p.item, t(p.item || '')].filter(Boolean).map(x => x.toLowerCase());
  return names.length ? list.find(x => !BUILT_IDS.includes(x.id) && x.contents !== k && (names.includes(String(x.name).toLowerCase()) || names.includes(habitName(x, false).toLowerCase()))) || null : null;
};
// Puts a product on the list (the list given, edited in place) and returns the item. `asBoth`: another product with the
// same item name stays, and both show their brand ("Magnesium · Bodylab"). `replace`: that item takes the new product.
function addPill(k, list, { replace = null, asBoth = null } = {}) {
  const p = PILLS[k];
  const built = builtFor(p, list);
  if (built) { built.on = true; built.contents = k; if (p.goal) built.goal = p.goal; return built; } // the product's own dose a day
  if (replace) { replace.contents = k; replace.on = true; replace.goal = p.goal || replace.goal || 1; if (replace.id.startsWith('p-') || replace.icon === 'pill') replace.icon = p.icon || replace.icon; replace.name = p.item || replace.name;
    if (list.some(x => x !== replace && pillOf(x) && x.name === replace.name)) replace.showBrand = true; else delete replace.showBrand; // still two of a kind: keep the brands
    return replace;
  }
  let it = list.find(x => x.contents === k);
  if (!it) {
    let id = 'p-' + k; if (list.some(x => x.id === id)) id += '-' + Date.now().toString(36); // the id may be taken by an item that changed product
    it = { id, name: p.item || p.short || p.name, on: true, goal: p.goal || 1, icon: p.icon || 'pill', contents: k }; list.push(it);
  }
  if (asBoth) { it.showBrand = true; if (pillOf(asBoth)) asBoth.showBrand = true; }
  it.on = true;
  return it;
}
// Two choices and a way out (✕ / Back = null): "Replace" or "Keep both"
function replaceBox(text) {
  return new Promise(res => {
    sheet(t('Confirm'), (b, c) => {
      b.append(h('p', { class: 'lead' }, text),
        h('div', { class: 'row gap', style: { flexWrap: 'wrap' } },
          h('button', { class: 'btn', onclick: () => { res('both'); c(); } }, t('Keep both')),
          h('button', { class: 'btn primary', onclick: () => { res('replace'); c(); } }, t('Replace'))));
    }, { onClose: () => res(null) });
  });
}
// Adds product k to the list (edited in place), asking first when an item of the same name already uses another
// product. Returns the item, or null when the question was closed.
async function placePill(k, list) {
  const p = PILLS[k], same = builtFor(p, list) ? null : sameItem(k, list);
  if (!same) return addPill(k, list);
  const was = pillOf(same) ? iso(pillOf(same).name) : habitName(same);
  const a = await replaceBox(t('You already have "{old}". Replace it with {name}?', { old: was, name: iso(p.name) }));
  if (!a) return null;
  if (a === 'replace') await keepPast(same.id, pillKey(same)); // earlier days keep what that item was then
  return a === 'replace' ? addPill(k, list, { replace: same }) : addPill(k, list, { asBoth: same });
}
const addedToast = p => toast(p.kind === 'multi' ? t('Your Vitamins are now {name} ✓', { name: iso(p.name) }) : t('{name} added to Water & supplements ✓', { name: iso(p.name) }));
// Scanned in Add food (js/scan.js): offer to put it in Water & supplements. The question says what really changes
// (0.23.0 bug hunt: "Add it?" silently swapped the Vitamins product, and a product already in use was asked again).
export async function offerSupplement(k) {
  const p = PILLS[k];
  if (!p) return false;
  const list = allHabits().map(x => ({ ...x }));
  const built = builtFor(p, list), inUse = built ? built.on && pillKey(built) === k : list.some(x => x.on && x.contents === k);
  if (inUse) { toast(t('{name} is already in Water & supplements. Tick it off on Food or Progress.', { name: iso(p.name) })); return true; }
  const old = built && built.on ? pillOf(built) : null;
  let it;
  if (old) {
    const q = built.id === 'vitamins' ? t('Your Vitamins are {old}. Use {name} instead?', { old: iso(old.name), name: iso(p.name) }) : t('Your Creatine is {old}. Use {name} instead?', { old: iso(old.name), name: iso(p.name) });
    if (!await confirmBox(q, t('Use it'), 'primary')) return false;
    it = addPill(k, list);
  } else if (!built && sameItem(k, list)) {
    it = await placePill(k, list);
    if (!it) return false;
  } else {
    if (!await confirmBox(t('{name} is a supplement. Add it to Water & supplements? Every one you tick off counts in the day\'s Vitamins & minerals.', { name: iso(p.name) }), t('Add'), 'primary')) return false;
    it = addPill(k, list);
  }
  await saveSettings({ habits: list, habitsSetUp: true });
  stampToday(it.id); pushWidgets();
  addedToast(p);
  refresh();
  return true;
}
// The Vitamins item counts as Spektro unless another multivitamin (or "nothing") was picked in the setup sheet;
// items added from "Ready-made supplements" carry their product in `contents`.
const pillKey = hb => (!hb ? undefined : hb.id === 'vitamins' ? (hb.contents === undefined ? 'spektro' : hb.contents) : hb.contents || undefined);
export const pillOf = hb => (pillKey(hb) ? PILLS[pillKey(hb)] || null : null);
// The product an item counted on a day: an earlier day keeps the product stamped in its row (`p`), today follows the setting
const dayPill = (hb, was) => (hb.id in was ? PILLS[was[hb.id]] || null : pillOf(hb));
const pastP = (row, date) => (row && date < today() && row.p) || {};
export async function pillOnDay(hb, date) { await loadSupplements(); return hb ? dayPill(hb, pastP(await db.get('habitLog', date), date)) : null; }
// Supplements taken on a day, as nutrient totals: { n: {vitC: 90...}, extra: [[label, amount, unit, ref]], taken: [{name, count, dose}] }
// (the same extra from two products, e.g. biotin, is one line)
export async function pillsOn(date) {
  await loadSupplements();
  // 0.20.2: the product ticked that day is kept in the day's row (`p`), so picking another multivitamin today doesn't
  // change what an EARLIER day got (older rows without it use the current choice); today always follows the setting
  const row = await db.get('habitLog', date), c = (row && row.c) || {}, was = pastP(row, date), // today follows the setting (a wrong pick is corrected)
    out = { n: {}, extra: [], taken: [] }, ex = new Map();
  // an item removed from the list since then still counts on the earlier days it was ticked (0.23.0 bug hunt)
  const items = [...allHabits()];
  for (const id of Object.keys(c)) if (id in was && !items.some(x => x.id === id)) items.push({ id, gone: true });
  for (const hb of items) {
    const pill = dayPill(hb, was), k = c[hb.id] || 0;
    if (!pill || k <= 0) continue; // 0.20.2: a past day keeps what was ticked then, even when the item is switched off now
    out.taken.push({ name: iso(pill.name), short: iso(t(pill.short || pill.name)), count: k, dose: t(pill.dose) }); // translated for showing (the data stays English)
    for (const [key, v] of Object.entries(pill.n)) out.n[key] = (out.n[key] || 0) + v * k;
    for (const [label, v, unit, ref] of pill.extra) {
      const key = label + '|' + unit, cur = ex.get(key);
      if (cur) cur[1] += v * k; else ex.set(key, [t(label), v * k, unit === 'billion CFU' ? t('billion CFU') : unit, ref || 0]);
    }
  }
  out.extra = [...ex.values()];
  return out;
}

// Tea and coffee (0.19.1, owner's dad) were added after people had saved their list: they are added (switched off)
// to an older saved list here, so everyone sees them in the setup sheet.
const LATER_BUILT = [
  { id: 'tea', name: 'Tea', on: false, goal: 3, icon: 'tea', mode: 'count' },
  { id: 'coffee', name: 'Coffee', on: false, goal: 2, icon: 'coffee', mode: 'count' },
];
export const allHabits = () => {
  const l = settings.habits || [];
  const miss = LATER_BUILT.filter(b => !l.some(x => x.id === b.id));
  return miss.length ? [...l, ...miss.map(b => ({ ...b }))] : l;
};
// Built-in items keep their English name in settings (data); it is translated only when shown. Typed names stay as typed.
const BUILT_NAMES = { water: 'Water', creatine: 'Creatine', vitamins: 'Vitamins', tea: 'Tea', coffee: 'Coffee' };
export const BUILT_IDS = Object.keys(BUILT_NAMES);
// `showBrand`: two products of the same kind on the list are told apart by their brand ("Magnesium · Bodylab")
export const habitName = (hb, brand = true) => {
  if (!hb) return '';
  const pill = pillOf(hb);
  const twin = () => hb.showBrand || allHabits().some(x => x !== hb && x.id !== hb.id && x.name === hb.name && pillOf(x)); // (also lists saved before)
  if (BUILT_NAMES[hb.id] === hb.name || (pill && pill.item === hb.name)) return t(hb.name) + (brand && pill && !BUILT_NAMES[hb.id] && twin() ? ' · ' + iso(brandOf(pill)) : '');
  return hb.name;
};
export const activeHabits = () => allHabits().filter(x => x.on);
// Water always counts glasses; tea and coffee count cups (mode 'count') or are ticked off (mode 'tick') — the user picks.
// Counted items go past their goal; ticked items stop at it.
export const isCount = hb => hb.id === 'water' || hb.mode === 'count';
const isCup = hb => hb.id !== 'water' && hb.mode === 'count';
const isDrink = hb => hb.id === 'tea' || hb.id === 'coffee'; // ticked off: "Had it", not "Taken"
const isOnce = hb => !isCount(hb) && hb.goal === 1;
export async function habitDay(date) { const r = await db.get('habitLog', date); return (r && r.c) || {}; }

/* ---------- the water goal of a day (0.28.0) ---------- */
// From your weight (unless you typed your own goal): drinks of about 1.2 L (men) / 0.9 L (women) / 1.05 L (not known)
// + 10 ml per kg (EFSA's 2.5 / 2.0 L of water a day, of which ~75 % comes from drinks; a heavier body needs a little more,
// counted up to the weight of BMI 30). Plus the sweat of that day's sport, gym and sauna (see sweat.js).
export const baseWaterMl = (kg, pf = settings.profile) => Math.min(3000, ((pf && pf.sex === 'm' ? 1.2 : pf && pf.sex === 'f' ? 0.9 : 1.05) + 0.010 * refKg(kg, pf)) * 1000); // at most 3 L
// (EFSA bases its water advice on 1 ml per kcal; US advice is higher, about 3 L of drinks for men: EFSA / Nordic chosen)
export const autoWater = hb => !!hb && hb.auto !== false;
// { goal, base, extra (glasses for sweat), auto (goal from weight), kg, sweat, ml (glass) }
export async function waterDay(date, hb = allHabits().find(x => x.id === 'water')) {
  if (!hb) return null;
  const ml = hb.ml || 250;
  // that day's weight (the same weigh-ins as on that day, so a day keeps its goal after midnight); none yet → the set goal
  const kg = autoWater(hb) ? ((await bodyNow(date)) || {}).kg || 0 : 0;
  const base = kg ? Math.max(1, Math.min(50, Math.round(baseWaterMl(kg) / ml))) : hb.goal;
  const sweat = await daySweat(date);
  const extra = sweatWaterOn() ? Math.round(sweat.ml / ml) : 0;
  return { goal: Math.min(99, base + extra), base, extra, auto: !!kg, kg, sweat, ml }; // a day's count stops at 99
}
// The switched-on items with the water goal of that day
export async function dayHabits(date) {
  const list = activeHabits(), wd = list.some(x => x.id === 'water') ? await waterDay(date) : null;
  return { list: list.map(x => (x.id === 'water' && wd ? { ...x, goal: wd.goal } : x)), wd };
}
// Every change goes through one queue: read, decide and save happen one after another, so quick taps (or a widget
// sync at the same moment) can never work from an old count or overwrite each other.
let queue = Promise.resolve();
function change(date, id, decide) {
  const run = queue.then(async () => {
    const r = (await db.get('habitLog', date)) || { date, c: {} };
    const before = r.c[id] || 0;
    const after = Math.max(0, Math.min(99, Math.round(decide(before))));
    if (after !== before) {
      r.c[id] = after;
      const pk = pillKey(allHabits().find(x => x.id === id)); // which product was taken (see pillsOn)
      if (pk && (date >= today() || !(r.p && id in r.p))) r.p = { ...(r.p || {}), [id]: pk }; // today: always the current product
      await db.put('habitLog', r); pushWidgets();
    }
    return { before, after };
  });
  queue = run.catch(() => {});
  return run;
}
// An item gets another product ("Replace"): every earlier day it was ticked without a stamped product keeps what it was
// then ('none' = a typed item that counted no nutrients), so a typed "Magnesium" ticked last week doesn't gain the new
// product's nutrients afterwards
function keepPast(id, old) {
  const run = queue.then(async () => {
    for (const r of await db.all('habitLog')) {
      if (r.date < today() && r.c && r.c[id] > 0 && !(r.p && id in r.p)) { r.p = { ...(r.p || {}), [id]: old || 'none' }; await db.put('habitLog', r); }
    }
  });
  queue = run.catch(() => {});
  return run.catch(() => {});
}
// the product of an item was changed in the setup sheet: today's row takes it too (today follows the setting; earlier days don't)
function stampToday(id) {
  queue = queue.then(async () => {
    const r = await db.get('habitLog', today()), pk = pillKey(allHabits().find(x => x.id === id));
    if (r && r.c[id] > 0 && pk && (!r.p || r.p[id] !== pk)) { r.p = { ...(r.p || {}), [id]: pk }; await db.put('habitLog', r); }
  }).catch(() => {});
}
export const bump = async (date, id, delta) => { const hb = allHabits().find(x => x.id === id), r = await change(date, id, n => n + delta); if (hb) await syncDrink(date, hb, r.before, r.after); return r.after; };

/* ---------- coffee type (0.20.0, owner: "different coffee types like latte") ---------- */
// The Coffee item can be a café drink (latte, cappuccino...). Every cup counted then also logs one normal cup of that
// drink in the food diary (row marked habit: 'coffee'); one cup less takes the newest one off again. Black coffee
// (under 10 kcal a cup) is only counted here.
export const drinkOf = hb => {
  if (!hb || hb.id !== 'coffee' || !data.foodByKey) return null;
  return data.foodByKey.get('cf:' + (hb.drink || 'filter-coffee')) || null;
};
const cupKcal = f => Math.round((f.n.kcal || 0) * f.portion.g / 100);
const mealAt = date => { if (date !== today()) return 'Snacks'; const m = new Date().getHours() * 60 + new Date().getMinutes(); return m < 630 ? 'Breakfast' : m < 900 ? 'Lunch' : m < 1260 ? 'Dinner' : 'Snacks'; };
async function syncDrink(date, hb, before, after) {
  if (hb.id === 'coffee') await dataReady(); // 0.25.0: the café drinks are in the food list
  const f = drinkOf(hb);
  if (hb.id !== 'coffee' || after === before) return;
  if (after > before) { if (!f || f.black) return; } else {
    // one cup less: keep at most `after` café-drink rows (also after switching to black coffee, 0.20.1)
    const mine = (await db.by('foodLog', 'date', date)).filter(e => e.habit === 'coffee').sort((a, b) => b.id - a.id);
    for (const e of mine.slice(0, Math.max(0, mine.length - after))) await db.del('foodLog', e.id);
    return;
  }
  for (let i = before; i < after; i++) await db.put('foodLog', { date, meal: mealAt(date), foodKey: f.key, name: foodName(f), grams: f.portion.g, n: f.n, habit: 'coffee' });
}

const litres = ml => fmt(ml / 1000, 2).replace(/(\.\d)0$/, '$1');
export function habitLine(hb, n, date = today()) {
  const td = date === today();
  if (hb.id === 'water') {
    const v = { n, goal: hb.goal, l: litres(n * hb.ml), total: litres(hb.goal * hb.ml) };
    return hb.goal === 1 ? t('{n} of {goal} glass · {l} of {total} L', v) : t('{n} of {goal} glasses · {l} of {total} L', v);
  }
  if (isCup(hb)) return hb.goal === 1 ? t('{n} of {goal} cup', { n, goal: hb.goal }) : t('{n} of {goal} cups', { n, goal: hb.goal });
  if (hb.goal === 1 && isDrink(hb)) return n >= 1 ? (td ? t('Had it today') : t('Had it')) : (td ? t('Not had yet') : t('Not had'));
  if (hb.goal === 1) return n >= 1 ? (td ? t('Taken today') : t('Taken')) : (td ? t('Not taken yet') : t('Not taken'));
  return td ? t('{n} of {goal} today', { n, goal: hb.goal }) : t('{n} of {goal}', { n, goal: hb.goal });
}

// One tap: water +1 glass; a once-a-day item switches done/not done; "x times a day" items count up to their goal.
// The decision uses the count at the moment of saving, not the one on screen.
const onceLock = new Map(); // a once-a-day item toggles: a quick double tap must not tick it on and straight off again (0.20.1)
async function tapHabit(date, hb) {
  if (isOnce(hb)) { const k = date + '|' + hb.id; if (Date.now() - (onceLock.get(k) || 0) < 450) return; onceLock.set(k, Date.now()); }
  const { before, after } = await change(date, hb.id, n => (isCount(hb) ? n + 1 : isOnce(hb) ? (n >= 1 ? 0 : 1) : Math.min(hb.goal, n + 1)));
  await syncDrink(date, hb, before, after);
  if (after === before && !isCount(hb)) toast(date === today() ? t('{name}: all {goal} done for today.', { name: habitName(hb), goal: hb.goal }) : t('{name}: all {goal} done.', { name: habitName(hb), goal: hb.goal }));
  else if (after > before) celebrate(date, hb, after);
  refresh();
}
async function celebrate(date, hb, now) {
  if (now !== hb.goal) return;
  const c = await habitDay(date), { list } = await dayHabits(date);
  const all = list.every(x => (c[x.id] || 0) >= x.goal);
  if (all && list.length > 1) toast(date === today() ? t('Everything ticked off for today ✨') : t('Everything ticked off ✨'));
  else if (hb.id === 'water') toast(t('💧 Water goal reached!'));
}

/* ---------- small version (Progress: always today) ---------- */
export async function habitsMini() {
  await loadHabitIcons();
  const { list } = await dayHabits(today());
  if (!list.length) {
    if (settings.habitsSetUp) return null;
    return h('section', { class: 'card habit-setup' },
      h('div', { class: 'row gap' },
        h('span', { class: 'hpic mid' }, h('img', { src: habitIconUrl('glass', 0.6), alt: '' })),
        h('div', { class: 'grow' }, h('b', {}, t('Water & supplements')), h('p', { class: 'muted small' }, t('Count glasses of water and cups of tea or coffee, tick off creatine and vitamins, or add your own.'))),
        h('button', { class: 'btn soft', onclick: () => habitsSheet() }, t('Set up'))));
  }
  const c = await habitDay(today());
  return h('section', { class: 'card' },
    h('div', { class: 'lbl' }, h('span', {}, t('Water & supplements')), h('button', { class: 'link small hedit', onclick: () => habitsSheet() }, t('Edit'))),
    h('div', { class: 'htiles' }, list.map(hb => {
      const n = c[hb.id] || 0;
      const what = hb.id === 'water' ? t('Tap to add a glass') : isCup(hb) ? t('Tap to add a cup') : isOnce(hb) ? (n ? t('Tap to undo') : t('Tap to tick off')) : n >= hb.goal ? t('Done for today') : t('Tap to add one');
      // today() at the moment of the tap: a screen left open past midnight counts for the new day
      return h('button', { class: 'htile', 'aria-label': `${habitName(hb)}: ${habitLine(hb, n)}. ${what}`, onclick: () => tapHabit(today(), hb) },
        pic(hb, n, 'mid'), h('span', { class: 'hname' }, habitName(hb)),
        h('span', { class: 'hcount num' }, isOnce(hb) ? (n ? t('Done') : t('Tap')) : t('{n}/{goal}', { n, goal: hb.goal })));
    })));
}

/* ---------- full version (Food: the day being looked at) ---------- */
export async function habitsCard(date) {
  await loadHabitIcons();
  const { list, wd } = await dayHabits(date);
  if (!list.length) return null;
  const row = await db.get('habitLog', date), c = (row && row.c) || {}, was = pastP(row, date); // an earlier day names the product counted then
  return h('section', { class: 'card habits' },
    h('div', { class: 'lbl' }, h('span', {}, t('Water & supplements')), h('button', { class: 'link small hedit', onclick: () => habitsSheet() }, t('Edit'))),
    list.map(hb => {
      const n = c[hb.id] || 0, water = hb.id === 'water', cup = isCup(hb), pill = dayPill(hb, was);
      return h('div', { class: 'hrow' },
        pic(hb, n, 'big'),
        h('div', { class: 'grow' }, h('b', {}, habitName(hb)), h('div', { class: 'muted small num' }, habitLine(hb, n, date)),
          // 0.28.0: sport, gym and sauna add glasses to the day (tap = what was counted, water and salt)
          water && wd && wd.extra ? h('button', { class: 'link small sweat-link', onclick: () => sweatSheet(date) }, tn(wd.extra, '💧 +{n} glass for sweat ›', '💧 +{n} glasses for sweat ›')) : null,
          drinkOf(hb) && !drinkOf(hb).black ? h('div', { class: 'muted small' }, t('{drink} · {kcal} kcal a cup, added to your food', { drink: foodName(drinkOf(hb)), kcal: cupKcal(drinkOf(hb)) })) : null,
          // the multivitamin counts in the day's Vitamins & minerals: say so where it is ticked
          pill && n ? h('div', { class: 'pill-added' }, n > 1 ? t('💊 {n} × {name} added to the vitamins', { n, name: iso(pill.name) }) : t('💊 {name} added to the vitamins', { name: iso(pill.name) })) : null),
        isOnce(hb)
          ? h('button', { class: 'btn ' + (n ? 'soft' : 'primary'), 'aria-pressed': n ? 'true' : 'false', 'aria-label': n ? t('{name}: taken, tap to undo', { name: habitName(hb) }) : t('{name}: take', { name: habitName(hb) }), onclick: () => tapHabit(date, hb) }, isDrink(hb) ? (n ? t('✓ Had it') : t('Had it')) : n ? t('✓ Taken') : t('Take'))
          : [h('button', { class: 'round', 'aria-label': water ? t('One glass less') : cup ? t('{name}: one cup less', { name: habitName(hb) }) : t('{name}: one less', { name: habitName(hb) }), disabled: !n, onclick: async () => { await bump(date, hb.id, -1); refresh(); } }, '−'),
            h('button', { class: 'round plus', 'aria-label': water ? t('Add a glass') : cup ? t('{name}: add a cup', { name: habitName(hb) }) : t('{name}: one more', { name: habitName(hb) }), disabled: !isCount(hb) && n >= hb.goal, onclick: () => tapHabit(date, hb) }, '+')]);
    }));
}

/* ---------- setup sheet ---------- */
// A product name from Open Food Facts for the 24-character name box: brand + name when it fits, else the name, cut after a
// whole word (0.23.0 bug hunt: "Healthwell Omega-3 Fiske")
function shortName(brand, nm) {
  const full = [brand, nm].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  if (full.length <= 24) return full;
  let out = '';
  for (const w of String(nm || full).trim().split(/\s+/)) { const next = out ? out + ' ' + w : w; if (next.length > 24) break; out = next; }
  return out || full.slice(0, 24);
}
export async function habitsSheet() {
  await dataReady(); // coffee drink list
  await loadHabitIcons();
  let list = allHabits().map(x => ({ ...x }));
  const bNow = await bodyNow(); // the water goal can follow the weight (0.28.0)
  const save = async () => { await saveSettings({ habits: list.map(x => ({ ...x })), habitsSetUp: true }); pushWidgets(); };
  sheet(t('Water & supplements'), (b, close) => {
    const body = h('div', { class: 'hsetup' });
    const goalIn = (hb, label) => {
      const inp = numInput(hb.goal, { inputMode: 'numeric', 'aria-label': label, class: 'small-in', onchange: async e => {
        const v = Math.round(num(e.target.value));
        if (v >= 1 && v <= 50) { hb.goal = v; await save(); draw(); } else { e.target.value = hb.goal; toast(t('Use a number from 1 to 50'), 'warn'); }
      } });
      return h('label', { class: 'hfield' }, h('span', {}, label), inp);
    };
    const rows = h('div', {});
    const draw = () => rows.replaceChildren(...list.map(hb => {
      const own = !BUILT_IDS.includes(hb.id);
      const drink = hb.id === 'tea' || hb.id === 'coffee';
      const toggle = h('input', { type: 'checkbox', checked: hb.on, 'aria-label': t('Track {name}', { name: habitName(hb) }), onchange: async e => { hb.on = e.target.checked; await save(); draw(); drawReady(); } }); // search hides what is switched on
      return h('div', { class: 'hset' + (hb.on ? ' on' : '') },
        h('label', { class: 'check-row' }, toggle, h('span', { class: 'hpic small' }, h('img', { src: habitIconUrl(hb.icon, 0.7), alt: '' })), h('b', { class: 'grow' }, habitName(hb)),
          own ? h('button', { class: 'hremove danger-text', 'aria-label': t('Remove {name}', { name: habitName(hb) }), onclick: async ev => { ev.preventDefault(); if (await confirmBox(t('Remove "{name}" from your list?', { name: habitName(hb) }), t('Remove'))) { list = list.filter(x => x !== hb); await save(); draw(); drawReady(); } } }, t('Remove')) : null),
        hb.on && hb.id === 'water' ? h('div', { class: 'hopts' },
          // 0.28.0: the goal follows your weight (unless you type your own) and grows on sweaty days
          h('label', { class: 'check-row' }, h('input', { type: 'checkbox', checked: autoWater(hb), onchange: async e => {
            if (e.target.checked) hb.auto = true;
            else { hb.auto = false; if (bNow && (!hb.goal || hb.goal === 8)) hb.goal = Math.max(1, Math.min(50, Math.round(baseWaterMl(bNow.kg) / (hb.ml || 250)))); } // own goal: one typed before stays, else the same number
            await save(); draw(); } }),
            h('span', {}, h('b', {}, t('Goal from my weight')), h('br'), h('small', { class: 'muted' }, t('Updated every time you weigh in. All drinks count (water, tea, coffee, milk); food gives you about 0.7 L more. Untick it to type your own goal.')))),
          autoWater(hb) ? null : goalIn(hb, t('Glasses a day')),
          h('div', { class: 'hfield col' }, h('span', {}, t('Glass size')),
            h('div', { class: 'seg wrap2', role: 'group', 'aria-label': t('Glass size') },
              [250, 330, 500].map(ml => h('button', { class: hb.ml === ml ? 'on' : '', 'aria-pressed': hb.ml === ml ? 'true' : 'false', onclick: async () => { hb.ml = ml; await save(); draw(); } }, t('{n} ml', { n: ml }))),
              numInput([250, 330, 500].includes(hb.ml) ? '' : hb.ml, { inputMode: 'numeric', placeholder: t('ml'), 'aria-label': t('Other glass size in ml'), class: 'small-in' + ([250, 330, 500].includes(hb.ml) ? '' : ' on'), onchange: async e => {
                const v = Math.round(num(e.target.value));
                if (v >= 50 && v <= 2000) { hb.ml = v; await save(); draw(); } else { e.target.value = [250, 330, 500].includes(hb.ml) ? '' : hb.ml; toast(t('Glass size must be 50–2000 ml'), 'warn'); }
              } }))),
          (() => {
            if (!autoWater(hb)) return h('p', { class: 'muted small' }, t('Goal: {l} litres a day.', { l: litres(hb.goal * hb.ml) }));
            if (!bNow) return h('p', { class: 'muted small' }, tn(hb.goal, 'Weigh in on Progress and the goal follows your weight. Until then: {n} glass ({l} litres).', 'Weigh in on Progress and the goal follows your weight. Until then: {n} glasses ({l} litres).', { l: litres(hb.goal * hb.ml) }));
            const n = Math.max(1, Math.min(50, Math.round(baseWaterMl(bNow.kg) / (hb.ml || 250))));
            return h('p', { class: 'muted small' }, tn(n, 'At {kg} kg: {n} glass ({l} litres) a day.', 'At {kg} kg: {n} glasses ({l} litres) a day.', { kg: fmt(bNow.kg, 1), l: litres(n * hb.ml) }));
          })(),
          h('label', { class: 'check-row' }, h('input', { type: 'checkbox', checked: sweatWaterOn(), onchange: async e => { await saveSettings({ sweatWater: e.target.checked }); draw(); } }),
            h('span', {}, h('b', {}, t('More water on sweaty days')), h('br'), h('small', { class: 'muted' }, t('Sport, gym and sauna add glasses to that day, by minutes and how hard.')))),
          h('button', { class: 'link small', onclick: () => sweatSheet(today()) }, t('💧 How sweat is counted (water and salt) ›'))) : null,
        hb.on && drink ? h('div', { class: 'hopts' },
          h('div', { class: 'hfield col' }, h('span', {}, t('How do you want to track it?')),
            h('div', { class: 'seg wrap2', role: 'group', 'aria-label': t('How do you want to track it?') },
              [['count', 'Count cups'], ['tick', 'Just tick it off']].map(([k, label]) => { const cur = hb.mode === 'tick' ? 'tick' : 'count';
                return h('button', { class: cur === k ? 'on' : '', 'aria-pressed': cur === k ? 'true' : 'false', onclick: async () => {
                  if (cur === k) return;
                  hb.mode = k; if (k === 'tick') hb.goal = 1; // ticking is usually once a day; "Times a day" can change it
                  await save(); draw(); } }, t(label)); }))),
          hb.id === 'coffee' && data.foods ? h('label', { class: 'hfield col' }, h('span', {}, t('What do you usually drink?')),
            h('select', { 'aria-label': t('What do you usually drink?'), onchange: async e => { hb.drink = e.target.value; await save(); draw(); } },
              data.foods.filter(f => f.coffee).map(f => h('option', { value: f.key.slice(3), selected: f.key === 'cf:' + (hb.drink || 'filter-coffee') }, `${foodName(f)} · ${t('{kcal} kcal', { kcal: cupKcal(f) })}`)))) : null,
          hb.id === 'coffee' && drinkOf(hb) ? h('p', { class: 'muted small' }, drinkOf(hb).black ? t('Black coffee has almost no calories, so it is only counted here.') : t('Every cup also adds one {drink} (about {kcal} kcal) to your food diary. One cup less takes it off again.', { drink: foodName(drinkOf(hb)), kcal: cupKcal(drinkOf(hb)) })) : null,
          goalIn(hb, isCup(hb) ? t('Cups a day') : t('Times a day')),
          h('p', { class: 'muted small' }, isCup(hb) ? t('Tap + for every cup, like water. You can go past the goal.') : t('Tap to tick it off when you have had it.'))) : null,
        hb.on && hb.id !== 'water' && !drink ? h('div', { class: 'hopts' }, goalIn(hb, t('Times a day')),
          hb.id === 'vitamins' ? (() => {
            // the owner's two multivitamins as buttons (+ the chosen one from the list), every other one in a list (0.23.0)
            const cur = hb.contents === undefined ? 'spektro' : hb.contents;
            const btns = [...OWN_PILLS.filter(k => PILLS[k].kind === 'multi'), ...(PILLS[cur] && !OWN_PILLS.includes(cur) ? [cur] : []), 'none'];
            const others = multis().filter(k => !OWN_PILLS.includes(k)).sort((a, c) => PILLS[a].name.localeCompare(PILLS[c].name));
            const pick = async k => { hb.contents = k; if (PILLS[k]) hb.goal = PILLS[k].goal || 1; await save(); stampToday(hb.id); draw(); drawReady(); }; // the product's own dose a day
            return h('div', { class: 'hfield col' }, h('span', {}, t('What\'s in it')),
              h('div', { class: 'seg wrap2', role: 'group', 'aria-label': t('What is in your vitamins') },
                btns.map(k => h('button', { class: cur === k ? 'on' : '', 'aria-pressed': cur === k ? 'true' : 'false', onclick: () => { if (cur !== k) pick(k); } }, k === 'none' ? t('Nothing, just tick it') : iso(PILLS[k].name)))),
              others.length ? h('label', { class: 'hfield col' }, h('span', {}, t('Another multivitamin')),
                h('select', { 'aria-label': t('Another multivitamin'), onchange: e => { if (e.target.value) pick(e.target.value); } },
                  h('option', { value: '' }, t('Choose from {n} sold in Denmark…', { n: others.length })),
                  others.map(k => h('option', { value: k, selected: k === cur }, `${iso(PILLS[k].name)} · ${t(PILLS[k].dose)}`)))) : null,
              h('p', { class: 'muted small' }, pillOf(hb) ? t('{name}, {dose} each time. Every one you tick off is added to the day\'s Vitamins & minerals on Food.', { name: iso(pillOf(hb).name), dose: t(pillOf(hb).dose) }) : t('Ticking it off only counts it.')));
          })() : null,
          hb.id !== 'vitamins' && pillOf(hb) ? h('p', { class: 'muted small' }, t('{name}, {dose} each time. Every one you tick off is added to the day\'s Vitamins & minerals on Food.', { name: iso(pillOf(hb).name), dose: t(pillOf(hb).dose) })) : null) : null);
    }));

    // Ready-made supplements (0.20.0 the owner's bottles; 0.23.0 + products sold in Denmark): one tap adds an item that
    // knows what is in it. Search by name or brand, or scan the barcode on the bottle.
    const ready = h('div', { class: 'hadd' });
    const results = h('div', { class: 'ready-list' });
    let showAll = false;
    const pillBtn = k => { const p = PILLS[k], multi = p.kind === 'multi';
      return h('button', { class: 'ready-pill', onclick: async () => {
        const it = await placePill(k, list);
        if (!it) return;
        await save(); stampToday(it.id); draw(); drawReady();
        addedToast(p);
      } }, h('span', { class: 'hpic small' }, h('img', { src: habitIconUrl(p.icon || 'pill'), alt: '' })),
        h('span', { class: 'grow' }, h('b', {}, '+ ' + (multi ? t('Multivitamin') : t(p.item))), h('span', { class: 'muted small block' }, `${iso(p.name)} · ${t(p.dose)}`)));
    };
    // a multivitamin is "on the list" when it is what the switched-on Vitamins item contains (no contents = Spektro)
    const onList = k => { if (PILLS[k].kind === 'multi') { const v = list.find(x => x.id === 'vitamins'); return !!v && v.on && pillKey(v) === k; } return list.some(x => x.contents === k && x.on); };
    const find = h('input', { type: 'search', placeholder: t('Search: name or brand, e.g. D-vitamin, Magnesium'), 'aria-label': t('Search supplements'), autocomplete: 'off', oninput: () => drawResults() });
    const drawResults = () => {
      const q = find.value.trim();
      let keys;
      if (q) keys = searchPills(q, 40).filter(k => !onList(k));
      else if (showAll) keys = Object.keys(PILLS).filter(k => PILLS[k].kind !== 'multi' && !onList(k)).sort((a, c) => (t(PILLS[a].item || '').localeCompare(t(PILLS[c].item || ''))) || PILLS[a].name.localeCompare(PILLS[c].name));
      else keys = OWN_PILLS.filter(k => PILLS[k].kind !== 'multi' && !onList(k));
      const total = Object.keys(PILLS).filter(k => PILLS[k].kind !== 'multi' && !onList(k)).length;
      results.replaceChildren(...[...keys.map(pillBtn), // (replaceChildren would print null as text: leave empty slots out)
        q && !keys.length ? h('p', { class: 'muted small' }, t('Nothing found. Scan the barcode, or add it below under "Add your own".')) : null,
        !q && !showAll && total > keys.length ? h('button', { class: 'btn ghost block', onclick: () => { showAll = true; drawResults(); } }, t('Show all {n} supplements', { n: total })) : null].filter(Boolean));
    };
    const scanBtn = h('button', { class: 'btn soft block', onclick: async () => {
      const { scanSheet, lookupBarcode } = await import('./scan.js');
      const code = await scanSheet();
      if (!code) return;
      await loadSupplements();
      const k = pillForCode(code);
      if (k) {
        const it = await placePill(k, list);
        if (!it) return;
        await save(); stampToday(it.id); draw(); drawReady();
        return addedToast(PILLS[k]);
      }
      const { loadShop, findShopBarcode, findByBarcode, sameCode } = await import('./data.js');
      // an own food with this barcode is a food too (0.23.0 bug hunt); also one saved but not in the loaded list yet
      let f = findByBarcode(code) || (await db.all('customFoods')).filter(x => sameCode(x.barcode, code)).pop() || null;
      if (!f) { await loadShop(); f = findShopBarcode(code); }
      if (f) return toast(t('That barcode is a food ({name}), not a supplement. Scan it from Add food on the Food screen.', { name: f.en ? foodName(f) : f.name }), 'warn'); // (a raw own-food record has only its typed name)
      // unknown: the product name from Open Food Facts (online) goes into "Add your own", ready to add
      const r = await lookupBarcode(code).catch(() => ({}));
      // only into an empty box (or one the app filled before), cut at a whole word; Done doesn't add it unless it is changed
      if (r && r.off && r.off.name && (!name.value.trim() || name.value === prefill)) { prefill = shortName(r.off.brand, r.off.name); name.value = prefill; }
      toast(t('This supplement is not in the list yet. Add it below under "Add your own".'), 'warn');
      name.scrollIntoView({ block: 'center', behavior: 'smooth' }); name.focus();
    } }, t('📷 Scan the barcode'));
    const drawReady = () => {
      ready.replaceChildren(h('b', {}, t('Ready-made supplements')),
        h('p', { class: 'muted small' }, t('Tap one to add it. What is in it counts in Vitamins & minerals on Food.')),
        scanBtn, find, results);
      drawResults();
    };
    drawReady();

    // "Add your own" is built once, so typing a name survives switching other items on and off
    let icon = 'pill', prefill = null; // prefill = a name the app put in the box from Open Food Facts
    const name = h('input', { type: 'text', placeholder: t('e.g. Fish oil, Protein shake'), maxLength: 24, 'aria-label': t('Name') });
    const times = numInput(1, { inputMode: 'numeric', 'aria-label': t('Times a day'), class: 'small-in' });
    const pick = h('div', { class: 'hicons', role: 'group', 'aria-label': t('Picture') });
    const drawPick = () => pick.replaceChildren(...OWN_ICONS.map(([ic, label]) => h('button', { class: 'hicon' + (ic === icon ? ' on' : ''), 'aria-label': t(label), 'aria-pressed': ic === icon ? 'true' : 'false', onclick: () => { icon = ic; drawPick(); } },
      h('img', { src: habitIconUrl(ic), alt: '' }))));
    drawPick();
    const addTyped = async () => {
      const nm = name.value.trim();
      if (!nm) return false;
      if (list.some(x => x.name.toLowerCase() === nm.toLowerCase() || habitName(x).toLowerCase() === nm.toLowerCase())) { toast(t('"{name}" is already on the list', { name: nm }), 'warn'); return null; }
      const goal = Math.max(1, Math.min(50, Math.round(num(times.value)) || 1));
      list.push({ id: 'h' + Date.now().toString(36), name: nm, on: true, goal, icon });
      await save(); draw();
      name.value = ''; times.value = 1; icon = 'pill'; prefill = null; drawPick();
      return true;
    };
    const addBox = h('div', { class: 'hadd' },
      h('b', {}, t('Add your own')),
      h('label', { class: 'hfield' }, h('span', {}, t('Name')), name),
      h('label', { class: 'hfield' }, h('span', {}, t('Times a day')), times),
      h('div', { class: 'hfield col' }, h('span', {}, t('Picture')), pick),
      h('button', { class: 'btn primary block', onclick: async () => { const r = await addTyped(); if (r === false) { toast(t('Type a name first'), 'warn'); name.focus(); } } }, t('+ Add')));

    body.append(h('p', { class: 'muted small' }, t('Switch on what you want to track. It shows on the Progress and Food screens and in the "Water & supplements" home-screen widget.')), rows, ready, addBox);
    draw();
    // a typed name that was never added with "+ Add" is added on Done instead of being thrown away
    // (not a name the app filled in from a scan and the user never touched: that one waits for "+ Add")
    b.append(body, h('button', { class: 'btn primary block', onclick: async () => { if (prefill && name.value === prefill) return close(); if ((await addTyped()) !== null) close(); } }, t('Done')));
  }, { onClose: () => { if (!settings.habitsSetUp) saveSettings({ habitsSetUp: true }); refresh(); } });
}

/* ---------- taps made on the home-screen widget (Android app 1.2+) ---------- */
// The widget logs taps on the phone itself (so it works without opening the app); the app adds them here.
// App 1.3+: peek first, then confirm each saved change (ackHabitTaps), so nothing is lost if the app closes halfway.
const okDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s);
// One collection at a time (0.26.0): start-up and "came back to the app" can overlap (a café-drink coffee waits for the
// food list). Two at once both read the same unconfirmed taps and saved each one twice (and the widget's tap store went
// below zero). A second call now waits for the first and then finds only what is still unconfirmed.
let tapSync = Promise.resolve(false);
export function syncWidgetTaps() {
  const run = tapSync.then(collectWidgetTaps, collectWidgetTaps);
  tapSync = run.catch(() => false);
  return run;
}
async function collectWidgetTaps() {
  if (!native) return false;
  const twoStep = !!(native.peekHabitTaps && native.ackHabitTaps);
  if (!twoStep && !native.takeHabitTaps) return false;
  let raw; try { raw = twoStep ? native.peekHabitTaps() : native.takeHabitTaps(); } catch { return false; }
  let o; try { o = JSON.parse(raw || '{}'); } catch { return false; }
  if (!o || typeof o !== 'object') return false;
  let any = false;
  for (const [date, counts] of Object.entries(o)) {
    if (!okDate(date) || !counts || typeof counts !== 'object') continue;
    for (const [id, d] of Object.entries(counts)) {
      if (!Number.isInteger(d) || !d) continue;
      // the same queue as a tap in the app (also tea / coffee, app 1.8). Confirmed to the widget as soon as the count is
      // saved; only then a café-drink coffee logs its cups to Food (that can wait for the food list to load), so a widget
      // update sent meanwhile never shows the tap twice
      const hb = allHabits().find(x => x.id === id), r = await change(date, id, n => n + d);
      if (twoStep) { try { native.ackHabitTaps(date, id, d); } catch { /* older app */ } }
      if (hb) await syncDrink(date, hb, r.before, r.after);
      any = true;
    }
  }
  return any;
}
