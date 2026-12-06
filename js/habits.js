// Water & supplements tracker (owner, 0.10.0): glasses of water toward a daily goal, creatine, vitamins and any
// number of the user's own items ("Fish oil", "Protein shake"...). Each one can be switched on or off.
// Small version on Progress (habitsMini, always today), full version on Food (habitsCard, the Food day), setup sheet
// (habitsSheet). Counts per day: habitLog store { date, c: { id: count } }. Pixel art: data/habit-icons.json.
import { h, db, fmt, num, today, settings, saveSettings } from './core.js';
import { sheet, toast, numInput, confirmBox } from './ui.js';
import { refresh } from './app.js';
import { native, pushWidgets } from './native.js';
import { t, iso } from './i18n.js';
import { data, foodName } from './data.js';

/* ---------- pixel art ---------- */
let icons = null;
const urls = new Map();
export const OWN_ICONS = [['pill', 'Pill'], ['drop', 'Oil drop'], ['shaker', 'Shaker'], ['heart', 'Heart'], ['star', 'Star'], ['leaf', 'Leaf'], ['tooth', 'Tooth'], ['vitamins', 'Pill bottle'], ['creatine', 'Tub']];
export async function loadHabitIcons() {
  if (icons) return;
  try { icons = (await (await fetch('data/habit-icons.json')).json()).icons; } catch { /* try again next time */ }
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
    name: 'Solaray Spektro', short: 'Spektro', dose: '1 capsule', kind: 'multi',
    n: { vitA: 300, vitD: 10, vitE: 30, vitK: 25, vitC: 90, vitB1: 2.4, vitB2: 2.9, niacin: 10, vitB6: 3.0, folate: 230, vitB12: 10,
         calcium: 200, magnesium: 90, iron: 5.0, zinc: 4.0, selenium: 32 },
    extra: [['Biotin', 56, 'µg', 50], ['Pantothenic acid (B5)', 4.7, 'mg', 6], ['Copper', 0.5, 'mg', 1], ['Manganese', 1.6, 'mg', 2], ['Chromium', 63, 'µg', 40]],
  },
  // 0.20.0: the owner's own bottles, photographed 4 Dec 2026 (numbers copied in tools/supplements/labels.md).
  // Webber Naturals Multi for Men 50+: vitamin A = 275 µg retinol + 1000 µg beta-carotene ÷ 6 = 442 µg (the label's 49 %).
  'webber-men50': {
    name: 'Webber Naturals Multi Men 50+', short: 'Multi Men 50+', dose: '1 capsule', kind: 'multi',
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
const MULTIS = Object.keys(PILLS).filter(k => PILLS[k].kind === 'multi');
const READY = Object.keys(PILLS).filter(k => PILLS[k].kind === 'other');
// The Vitamins item counts as Spektro unless another multivitamin (or "nothing") was picked in the setup sheet;
// items added from "Ready-made supplements" carry their product in `contents`.
const pillKey = hb => (!hb ? undefined : hb.id === 'vitamins' ? (hb.contents === undefined ? 'spektro' : hb.contents) : hb.contents || undefined);
export const pillOf = hb => (pillKey(hb) ? PILLS[pillKey(hb)] || null : null);
// Supplements taken on a day, as nutrient totals: { n: {vitC: 90...}, extra: [[label, amount, unit, ref]], taken: [{name, count, dose}] }
// (the same extra from two products, e.g. biotin, is one line)
export async function pillsOn(date) {
  // 0.20.2: the product ticked that day is kept in the day's row (`p`), so picking another multivitamin today doesn't
  // change what an EARLIER day got (older rows without it use the current choice); today always follows the setting
  const row = await db.get('habitLog', date), c = (row && row.c) || {}, was = (row && date < today() && row.p) || {}, // today follows the setting (a wrong pick is corrected)
    out = { n: {}, extra: [], taken: [] }, ex = new Map();
  for (const hb of allHabits()) {
    const pill = hb.id in was ? PILLS[was[hb.id]] || null : pillOf(hb), k = c[hb.id] || 0;
    if (!pill || k <= 0) continue; // 0.20.2: a past day keeps what was ticked then, even when the item is switched off now
    out.taken.push({ name: iso(pill.name), short: iso(t(pill.short || pill.name)), count: k, dose: t(pill.dose) }); // translated for showing (the data stays English)
    for (const [key, v] of Object.entries(pill.n)) out.n[key] = (out.n[key] || 0) + v * k;
    for (const [label, v, unit, ref] of pill.extra) {
      const key = label + '|' + unit, cur = ex.get(key);
      if (cur) cur[1] += v * k; else ex.set(key, [t(label), v * k, unit, ref || 0]);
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
export const habitName = hb => (!hb ? '' : BUILT_NAMES[hb.id] === hb.name || (pillOf(hb) && pillOf(hb).item === hb.name) ? t(hb.name) : hb.name);
export const activeHabits = () => allHabits().filter(x => x.on);
// Water always counts glasses; tea and coffee count cups (mode 'count') or are ticked off (mode 'tick') — the user picks.
// Counted items go past their goal; ticked items stop at it.
export const isCount = hb => hb.id === 'water' || hb.mode === 'count';
const isCup = hb => hb.id !== 'water' && hb.mode === 'count';
const isDrink = hb => hb.id === 'tea' || hb.id === 'coffee'; // ticked off: "Had it", not "Taken"
const isOnce = hb => !isCount(hb) && hb.goal === 1;
export async function habitDay(date) { const r = await db.get('habitLog', date); return (r && r.c) || {}; }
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
  const c = await habitDay(date);
  const all = activeHabits().every(x => (c[x.id] || 0) >= x.goal);
  if (all && activeHabits().length > 1) toast(date === today() ? t('Everything ticked off for today ✨') : t('Everything ticked off ✨'));
  else if (hb.id === 'water') toast(t('💧 Water goal reached!'));
}

/* ---------- small version (Progress: always today) ---------- */
export async function habitsMini() {
  await loadHabitIcons();
  const list = activeHabits();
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
  const list = activeHabits();
  if (!list.length) return null;
  const c = await habitDay(date);
  return h('section', { class: 'card habits' },
    h('div', { class: 'lbl' }, h('span', {}, t('Water & supplements')), h('button', { class: 'link small hedit', onclick: () => habitsSheet() }, t('Edit'))),
    list.map(hb => {
      const n = c[hb.id] || 0, water = hb.id === 'water', cup = isCup(hb);
      return h('div', { class: 'hrow' },
        pic(hb, n, 'big'),
        h('div', { class: 'grow' }, h('b', {}, habitName(hb)), h('div', { class: 'muted small num' }, habitLine(hb, n, date)),
          drinkOf(hb) && !drinkOf(hb).black ? h('div', { class: 'muted small' }, t('{drink} · {kcal} kcal a cup, added to your food', { drink: foodName(drinkOf(hb)), kcal: cupKcal(drinkOf(hb)) })) : null,
          // the multivitamin counts in the day's Vitamins & minerals: say so where it is ticked
          pillOf(hb) && n ? h('div', { class: 'pill-added' }, n > 1 ? t('💊 {n} × {name} added to the vitamins', { n, name: iso(pillOf(hb).name) }) : t('💊 {name} added to the vitamins', { name: iso(pillOf(hb).name) })) : null),
        isOnce(hb)
          ? h('button', { class: 'btn ' + (n ? 'soft' : 'primary'), 'aria-pressed': n ? 'true' : 'false', 'aria-label': n ? t('{name}: taken, tap to undo', { name: habitName(hb) }) : t('{name}: take', { name: habitName(hb) }), onclick: () => tapHabit(date, hb) }, isDrink(hb) ? (n ? t('✓ Had it') : t('Had it')) : n ? t('✓ Taken') : t('Take'))
          : [h('button', { class: 'round', 'aria-label': water ? t('One glass less') : cup ? t('{name}: one cup less', { name: habitName(hb) }) : t('{name}: one less', { name: habitName(hb) }), disabled: !n, onclick: async () => { await bump(date, hb.id, -1); refresh(); } }, '−'),
            h('button', { class: 'round plus', 'aria-label': water ? t('Add a glass') : cup ? t('{name}: add a cup', { name: habitName(hb) }) : t('{name}: one more', { name: habitName(hb) }), disabled: !isCount(hb) && n >= hb.goal, onclick: () => tapHabit(date, hb) }, '+')]);
    }));
}

/* ---------- setup sheet ---------- */
export async function habitsSheet() {
  await loadHabitIcons();
  let list = allHabits().map(x => ({ ...x }));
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
      const toggle = h('input', { type: 'checkbox', checked: hb.on, 'aria-label': t('Track {name}', { name: habitName(hb) }), onchange: async e => { hb.on = e.target.checked; await save(); draw(); } });
      return h('div', { class: 'hset' + (hb.on ? ' on' : '') },
        h('label', { class: 'check-row' }, toggle, h('span', { class: 'hpic small' }, h('img', { src: habitIconUrl(hb.icon, 0.7), alt: '' })), h('b', { class: 'grow' }, habitName(hb)),
          own ? h('button', { class: 'hremove danger-text', 'aria-label': t('Remove {name}', { name: habitName(hb) }), onclick: async ev => { ev.preventDefault(); if (await confirmBox(t('Remove "{name}" from your list?', { name: habitName(hb) }), t('Remove'))) { list = list.filter(x => x !== hb); await save(); draw(); drawReady(); } } }, t('Remove')) : null),
        hb.on && hb.id === 'water' ? h('div', { class: 'hopts' },
          goalIn(hb, t('Glasses a day')),
          h('div', { class: 'hfield col' }, h('span', {}, t('Glass size')),
            h('div', { class: 'seg wrap2', role: 'group', 'aria-label': t('Glass size') },
              [250, 330, 500].map(ml => h('button', { class: hb.ml === ml ? 'on' : '', 'aria-pressed': hb.ml === ml ? 'true' : 'false', onclick: async () => { hb.ml = ml; await save(); draw(); } }, t('{n} ml', { n: ml }))),
              numInput([250, 330, 500].includes(hb.ml) ? '' : hb.ml, { inputMode: 'numeric', placeholder: t('ml'), 'aria-label': t('Other glass size in ml'), class: 'small-in' + ([250, 330, 500].includes(hb.ml) ? '' : ' on'), onchange: async e => {
                const v = Math.round(num(e.target.value));
                if (v >= 50 && v <= 2000) { hb.ml = v; await save(); draw(); } else { e.target.value = [250, 330, 500].includes(hb.ml) ? '' : hb.ml; toast(t('Glass size must be 50–2000 ml'), 'warn'); }
              } }))),
          h('p', { class: 'muted small' }, t('Goal: {l} litres a day.', { l: litres(hb.goal * hb.ml) }))) : null,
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
          hb.id === 'vitamins' ? h('div', { class: 'hfield col' }, h('span', {}, t('What\'s in it')),
            h('div', { class: 'seg wrap2', role: 'group', 'aria-label': t('What is in your vitamins') },
              [...MULTIS.map(k => [k, PILLS[k].name]), ['none', 'Nothing, just tick it']].map(([k, label]) => { const cur = hb.contents === undefined ? 'spektro' : hb.contents;
                return h('button', { class: cur === k ? 'on' : '', 'aria-pressed': cur === k ? 'true' : 'false', onclick: async () => { hb.contents = k; await save(); stampToday(hb.id); draw(); } }, k === 'none' ? t(label) : iso(label)); })),
            h('p', { class: 'muted small' }, pillOf(hb) ? t('Each capsule you tick off is added to the day\'s Vitamins & minerals on Food.') : t('Ticking it off only counts it.'))) : null,
          hb.id !== 'vitamins' && pillOf(hb) ? h('p', { class: 'muted small' }, t('{name}, {dose} each time. Every one you tick off is added to the day\'s Vitamins & minerals on Food.', { name: iso(pillOf(hb).name), dose: t(pillOf(hb).dose) })) : null) : null);
    }));

    // Ready-made supplements (0.20.0, the owner's bottles): one tap adds an item that knows what is in it
    const ready = h('div', { class: 'hadd' });
    const drawReady = () => {
      const left = READY.filter(k => !list.some(x => x.contents === k));
      ready.hidden = !left.length;
      ready.replaceChildren(h('b', {}, t('Ready-made supplements')),
        h('p', { class: 'muted small' }, t('Tap one to add it. What is in it counts in Vitamins & minerals on Food.')),
        ...left.map(k => { const p = PILLS[k];
          return h('button', { class: 'ready-pill', onclick: async () => {
            if (list.some(x => x.contents === k)) return;
            list.push({ id: 'p-' + k, name: p.item, on: true, goal: p.goal, icon: p.icon, contents: k });
            await save(); draw(); drawReady();
          } }, h('span', { class: 'hpic small' }, h('img', { src: habitIconUrl(p.icon), alt: '' })),
            h('span', { class: 'grow' }, h('b', {}, '+ ' + t(p.item)), h('span', { class: 'muted small block' }, `${p.name} · ${t(p.dose)}`)));
        }));
    };
    drawReady();

    // "Add your own" is built once, so typing a name survives switching other items on and off
    let icon = 'pill';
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
      name.value = ''; times.value = 1; icon = 'pill'; drawPick();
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
    b.append(body, h('button', { class: 'btn primary block', onclick: async () => { if ((await addTyped()) !== null) close(); } }, t('Done')));
  }, { onClose: () => { if (!settings.habitsSetUp) saveSettings({ habitsSetUp: true }); refresh(); } });
}

/* ---------- taps made on the home-screen widget (Android app 1.2+) ---------- */
// The widget logs taps on the phone itself (so it works without opening the app); the app adds them here.
// App 1.3+: peek first, then confirm each saved change (ackHabitTaps), so nothing is lost if the app closes halfway.
const okDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s);
export async function syncWidgetTaps() {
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
      await bump(date, id, d);
      if (twoStep) { try { native.ackHabitTaps(date, id, d); } catch { /* older app */ } }
      any = true;
    }
  }
  return any;
}
