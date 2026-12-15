// Shopping list (owner 0.26.0: "made from your saved meals and planned days").
// Sources: the planned days (js/plan.js, today + the next 13 days; each can be left out) and saved meals × servings.
// Amounts of the same food are added up; own recipes are split into their raw ingredients; Persian / Peruvian dishes are
// listed as "dishes to cook"; takeaway, café drinks and quick adds are left out (they are not bought in a shop).
// kv 'shopList' (in backups): { skip: [dates left out], meals: {savedMealId: servings}, got: {foodKey: true}, own: [{id, text, got}] }
import { h, add, db, fmt, today, niceDate } from './core.js';
import { data, dataReady, foodName, portionText, foodIconUrl } from './data.js';
import { sheet, toast } from './ui.js';
import { t, tn, lang } from './i18n.js';
import { planDays } from './plan.js';
import { savedMeals } from './meals.js';

const KEY = 'shopList';
// shop order: fresh things first, like walking through a Danish supermarket
const ORDER = ['veg', 'fruit', 'bread', 'meat', 'fish', 'dairy', 'spread', 'carbs', 'fat', 'snack', 'drink', 'meal', 'shop', 'mine', 'other'];
const EXTRA = { shop: () => t('Shop products'), mine: () => t('Your own foods'), other: () => t('Other') };
const catName = k => {
  if (EXTRA[k]) return EXTRA[k]();
  const c = data.categories.find(x => x.key === k);
  return !c ? t('Other') : lang() === 'fa' ? t(c.en) : lang() === 'da' ? c.da : c.en;
};
// Frida foods outside the everyday list: their food group → the nearest everyday category
const GROUPS = [
  ['meal', /sandwich|burger|hotdog|pizza|dish|meal|soup|salad bar/i],
  ['snack', /cake|biscuit|cookie|sweet|candy|confection|chocolate|snack|dessert|ice cream|sugar|jam|honey|marmalade|nut|seed/i],
  ['drink', /drink|juice|beverage|coffee|tea|water|soda|beer|wine|spirit|liqueur/i],
  ['fish', /fish|seafood|shellfish|crustace|mollus|roe/i],
  ['spread', /cold cut|pâté|pate|spread|liver paste/i],
  ['meat', /beef|pork|veal|lamb|poultry|chicken|turkey|duck|meat|game|offal|sausage/i],
  ['dairy', /milk|cheese|yog|cream|egg|butter|dairy|skyr|quark/i],
  ['carbs', /potato|rice|pasta|noodle/i],
  ['bread', /bread|cereal|grain|groat|flour|breakfast|muesli|oat|rye/i],
  ['veg', /vegetable|legume|bean|lentil|pea|pulse|mushroom|herb|onion|cabbage/i],
  ['fruit', /fruit|berr/i],
  ['fat', /oil|fat|margarine|sauce|dressing|mayonnaise|spice|condiment|ketchup|mustard/i],
];
const catOf = f => f.custom ? 'mine' : f.shop ? 'shop' : f.cat && ORDER.includes(f.cat) ? f.cat : (GROUPS.find(([, re]) => re.test(f.group || '') || re.test(f.en || '')) || ['other'])[0];
const isDish = f => f.persian || f.cuisine === 'peruvian';
const notBought = f => f.takeaway || f.coffee;

let st = null; // the list's saved choices (kept in memory while the sheet is open; every change is saved at once)
const load = async () => { const v = (await db.kv(KEY, {})) || {}; return { skip: v.skip || [], meals: v.meals || {}, got: v.got || {}, own: v.own || [] }; };
const save = () => db.setKv(KEY, st);

// grams of each food: Map key → {f, g}; dishes: Map key → {f, g}; left: counts of what was left out
export function shopItems(rows) {
  const items = new Map(), dishes = new Map(), left = { bought: 0, quick: 0, unknown: 0 };
  const put = (m, f, g) => { const o = m.get(f.key) || { f, g: 0 }; o.g += g; m.set(f.key, o); };
  const one = (key, g, depth = 0) => {
    if (key === 'q:quick') { left.quick++; return; }
    const f = data.foodByKey.get(key);
    if (!f) { left.unknown++; return; }
    if (notBought(f)) { left.bought++; return; }
    if (isDish(f)) { put(dishes, f, g); return; }
    const r = f.recipe;
    if (r && Array.isArray(r.items) && r.items.length && depth < 3) { // an own recipe → its raw ingredients
      const raw = r.items.reduce((s, x) => s + (+x.g || 0), 0), cooked = +r.cooked || raw;
      if (cooked > 0) { for (const x of r.items) one(x.key, (+x.g || 0) * g / cooked, depth + 1); return; }
    }
    put(items, f, g);
  };
  for (const e of rows) if (!e.habit) one(e.foodKey, +e.grams || 0);
  return { items, dishes, left };
}

// "750 g · about 3 glasses", "1.2 kg", "≈ 2 packs (500 g)"
const gText = g => (g >= 1000 ? t('{n} kg', { n: fmt(Math.round(g / 100) / 10, 1) }) : t('{n} g', { n: fmt(g < 50 ? Math.round(g) : Math.round(g / 10) * 10) }));
function amountOf(f, g) {
  const base = gText(g);
  if (f.pack > 0 && f.pack < 20000) { const n = Math.ceil(g / f.pack - 0.05); return t('{amount} · {n} × pack ({pack})', { amount: base, n: fmt(Math.max(1, n)), pack: gText(f.pack) }); }
  const p = f.portion;
  if (p && p.g > 0 && !/\d\s*(g|ml|cl|dl|l)\b|portion|serving|plate|bowl/i.test(p.en || '')) { // "about 4 × piece"; a vague "1 portion" says nothing
    const n = Math.round(g / p.g * 2) / 2;
    if (n >= 0.5) return t('{amount} · about {n} × {portion}', { amount: base, n: fmt(n, 1), portion: portionText(p).replace(/^[1۱]\s+/, '') });
  }
  return base;
}
const dishAmount = amountOf; // grams (+ "about 4 × skewer" when the dish has a clear piece)
const iconOf = f => { const u = f && foodIconUrl(f); return u ? h('img', { class: 'px', src: u, alt: '' }) : h('span', { class: 'px ph' }); };

export async function shopSheet() {
  await dataReady();
  st = await load();
  const days = await planDays(today(), 14);
  const meals = await savedMeals();
  // forget servings of saved meals that were deleted, and days that are gone
  for (const id of Object.keys(st.meals)) if (!meals.some(m => String(m.id) === id)) delete st.meals[id];
  st.skip = st.skip.filter(d => days.some(([x]) => x === d));
  sheet(t('Shopping list'), (b, close) => {
    const box = h('div', { class: 'shop' });
    add(b, box);
    const draw = () => {
      box.textContent = '';
      // what the list is made from
      const rows = [];
      for (const [d, list] of days) if (!st.skip.includes(d)) rows.push(...list);
      for (const m of meals) { const n = +st.meals[m.id] || 0; for (let i = 0; i < n; i++) rows.push(...m.items); }
      const { items, dishes, left } = shopItems(rows);
      const dayRow = ([d, list]) => {
        const on = !st.skip.includes(d), kc = Math.round(list.reduce((s, e) => s + (e.n && e.n.kcal || 0) * (e.unit === 'portion' ? e.grams / 100 : e.grams / 100), 0));
        return h('button', { class: 'shop-src' + (on ? ' on' : ''), role: 'switch', 'aria-checked': String(on), onclick: () => { st.skip = on ? [...st.skip, d] : st.skip.filter(x => x !== d); save(); draw(); } },
          h('span', { class: 'box', 'aria-hidden': 'true' }, on ? '✓' : ''),
          h('span', { class: 'grow' }, h('b', {}, d === today() ? t('Today (still planned)') : niceDate(d)), h('small', { class: 'muted' }, tn(list.length, '{n} food · {kcal} kcal', '{n} foods · {kcal} kcal', { kcal: fmt(kc) }))));
      };
      const mealRow = m => {
        const n = +st.meals[m.id] || 0;
        const set = v => { v = Math.max(0, Math.min(20, v)); if (v) st.meals[m.id] = v; else delete st.meals[m.id]; save(); draw(); };
        return h('div', { class: 'shop-meal' + (n ? ' on' : '') },
          h('span', { class: 'grow' }, h('bdi', { class: 'nm' }, m.name), h('small', { class: 'muted' }, n ? tn(n, '{n} time', '{n} times', { n }) : t('Not on the list'))),
          h('button', { class: 'round', 'aria-label': t('One less'), disabled: !n, onclick: () => set(n - 1) }, '−'),
          h('b', { class: 'num cnt' }, fmt(n)),
          h('button', { class: 'round', 'aria-label': t('One more'), onclick: () => set(n + 1) }, '+'));
      };
      add(box, h('h3', {}, t('Made from')),
        days.length ? days.map(dayRow) : h('p', { class: 'muted small' }, t('No planned days yet. On Food, tap 📅 Plan tomorrow and add what you will eat.')),
        meals.length ? [h('p', { class: 'muted small' }, t('Your saved meals: how many times will you make each one?')), ...meals.map(mealRow)] : null);
      // the list
      const groups = new Map();
      for (const o of items.values()) { const c = catOf(o.f); if (!groups.has(c)) groups.set(c, []); groups.get(c).push(o); }
      const name = f => foodName(f);
      const itemRow = o => {
        const got = !!st.got[o.f.key];
        return h('button', { class: 'shop-row' + (got ? ' got' : ''), role: 'checkbox', 'aria-checked': String(got), onclick: () => { if (got) delete st.got[o.f.key]; else st.got[o.f.key] = true; save(); draw(); } },
          h('span', { class: 'box', 'aria-hidden': 'true' }, got ? '✓' : ''), iconOf(o.f),
          h('span', { class: 'grow' }, h('span', { class: 'nm' }, name(o.f)), h('small', { class: 'muted' }, amountOf(o.f, o.g))));
      };
      const n = items.size + dishes.size;
      add(box, h('h3', {}, t('To buy')),
        !n ? h('p', { class: 'muted' }, t('Nothing on the list yet. Pick planned days or saved meals above.')) : null,
        ORDER.filter(c => groups.has(c)).map(c => [h('div', { class: 'shop-cat' }, catName(c)), ...groups.get(c).sort((a, b) => name(a.f).localeCompare(name(b.f))).map(itemRow)]),
        dishes.size ? [h('div', { class: 'shop-cat' }, t('Dishes to cook')), h('p', { class: 'muted small' }, t('Buy the ingredients for these from your own recipe.')),
          ...[...dishes.values()].map(o => { const got = !!st.got[o.f.key]; return h('button', { class: 'shop-row' + (got ? ' got' : ''), role: 'checkbox', 'aria-checked': String(got), onclick: () => { if (got) delete st.got[o.f.key]; else st.got[o.f.key] = true; save(); draw(); } },
            h('span', { class: 'box', 'aria-hidden': 'true' }, got ? '✓' : ''), iconOf(o.f), h('span', { class: 'grow' }, h('span', { class: 'nm' }, name(o.f)), h('small', { class: 'muted' }, dishAmount(o.f, o.g)))); })] : null,
        left.bought || left.quick ? h('p', { class: 'muted small' }, [left.bought ? tn(left.bought, 'Left out: {n} takeaway or café item (not bought in a shop).', 'Left out: {n} takeaway or café items (not bought in a shop).') : '', left.quick ? tn(left.quick, 'Left out: {n} quick add (no food to buy).', 'Left out: {n} quick adds (no food to buy).') : ''].filter(Boolean).join(' ')) : null);
      // your own items
      const txt = h('input', { type: 'text', maxLength: 60, placeholder: t('e.g. Toilet paper'), 'aria-label': t('Add your own item') });
      const addOwn = () => { const v = txt.value.trim(); if (!v) return; st.own.push({ id: 's' + Date.now().toString(36) + st.own.length, text: v, got: false }); save(); draw(); box.querySelector('.shop-own input')?.focus(); };
      txt.addEventListener('keydown', e => { if (e.key === 'Enter') addOwn(); });
      add(box, h('div', { class: 'shop-cat' }, t('Your own items')),
        st.own.map(o => h('div', { class: 'row shop-ownrow' },
          h('button', { class: 'shop-row grow' + (o.got ? ' got' : ''), role: 'checkbox', 'aria-checked': String(!!o.got), onclick: () => { o.got = !o.got; save(); draw(); } },
            h('span', { class: 'box', 'aria-hidden': 'true' }, o.got ? '✓' : ''), h('span', { class: 'grow' }, h('bdi', { class: 'nm' }, o.text))),
          h('button', { class: 'round', 'aria-label': t('Remove {name}', { name: o.text }), onclick: () => { st.own = st.own.filter(x => x !== o); save(); draw(); } }, '✕'))),
        h('div', { class: 'row gap shop-own' }, txt, h('button', { class: 'btn ghost', onclick: addOwn }, t('Add'))));
      // share / clear
      const anyGot = Object.keys(st.got).length || st.own.some(o => o.got);
      add(box, h('div', { class: 'row gap btn-pair shop-actions' },
        h('button', { class: 'btn primary grow', disabled: !n && !st.own.length, onclick: () => share(groups, dishes) }, t('Share or copy the list')),
        anyGot ? h('button', { class: 'btn ghost', onclick: () => { st.got = {}; st.own.forEach(o => { o.got = false; }); save(); draw(); } }, t('Untick all')) : null),
        st.own.some(o => o.got) ? h('button', { class: 'link small', onclick: () => { st.own = st.own.filter(o => !o.got); save(); draw(); } }, t('Remove ticked own items')) : null);
    };
    // the plain-text list (only what is not ticked yet; everything when all is ticked)
    const share = async (groups, dishes) => {
      const lines = [t('Shopping list')];
      const sec = (title, list) => { if (list.length) lines.push('', title, ...list); };
      const open = o => !st.got[o.f.key];
      const all = [...groups.values()].flat().concat([...dishes.values()], st.own);
      const keep = all.some(o => (o.f ? open(o) : !o.got)) ? (o => (o.f ? open(o) : !o.got)) : () => true;
      for (const c of ORDER) if (groups.has(c)) sec(catName(c), groups.get(c).filter(keep).map(o => '- ' + foodName(o.f) + ' · ' + amountOf(o.f, o.g)));
      sec(t('Dishes to cook'), [...dishes.values()].filter(keep).map(o => '- ' + foodName(o.f) + ' · ' + dishAmount(o.f, o.g)));
      sec(t('Your own items'), st.own.filter(keep).map(o => '- ' + o.text));
      const text = lines.join('\n').replace(/[⁦-⁩]/g, '');
      try { if (navigator.share) { await navigator.share({ title: t('Shopping list'), text }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
      if (await copyText(text)) toast(t('Shopping list copied. Paste it in a message or a notes app.'));
      else toast(t('Copying is not allowed here.'), 'warn');
    };
    draw();
  });
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* the old way below */ }
  try { const ta = h('textarea', { style: 'position:fixed;opacity:0;inset-inline-start:0;top:0' }); ta.value = text; document.body.append(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok; } catch (e) { return false; }
}
