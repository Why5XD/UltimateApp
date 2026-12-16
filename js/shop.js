// Shopping list (owner 0.26.0: "made from your saved meals and planned days").
// Sources: the planned days (js/plan.js, today + the next 13 days; each can be left out) and saved meals × servings.
// Amounts of the same food are added up; own recipes are split into their raw ingredients; Persian / Peruvian dishes are
// listed as "dishes to cook"; takeaway, café drinks and quick adds are left out (they are not bought in a shop).
// kv 'shopList' (in backups): { skip: [dates left out], meals: {savedMealId: servings}, got: {foodKey: grams ticked}, own: [{id, text, got}] }
// A tick holds the amount it was made for: when more of that food is needed later, it is not ticked any more.
import { h, add, db, fmt, today, niceDate } from './core.js';
import { recipeOf } from './recipes.js';
import { data, dataReady, loadShop, foodName, portionText, foodIconUrl } from './data.js';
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
// Frida foods outside the everyday list: their food GROUP → the nearest everyday category; only when the group says
// nothing, the name. Whole words only ("steak" is not tea, "wholemeal" is not a meal, "sweetbread" is not a sweet).
const GROUPS = [
  ['meal', /\b(sandwich\w*|burgers?|hot ?dogs?|pizzas?|dish(es)?|meals?|soups?)\b/i],
  ['snack', /\b(cakes?|biscuits?|cookies?|sweets?|cand(y|ies)|confectioner\w*|chocolates?|snacks?|desserts?|ice cream|sugars?|jams?|honey|marmalades?|nuts?|seeds?|crisps)\b/i],
  ['drink', /\b(drinks?|juices?|beverages?|coffee|teas?|water|soda|beers?|wines?|spirits?|liqueurs?|lemonade|squash)\b/i],
  ['fish', /\b(fish\w*|seafood|shellfish|crustaceans?|molluscs?|roe|salmon|tuna|cod|herring|mackerel|shrimps?|prawns?|mussels?)\b/i],
  ['spread', /\b(cold cuts?|pâté|pate|spreads?|liver paste)\b/i],
  ['meat', /\b(beef|pork|veal|lamb|poultry|chicken|turkey|duck|meat|game|offal|sausages?|ham|bacon|mince)\b/i],
  ['dairy', /\b(milk|cheeses?|yog(h)?urts?|cream|eggs?|butter|dairy|skyr|quark)\b/i],
  ['carbs', /\b(potato(es)?|rice|pasta|noodles?)\b/i],
  ['bread', /\b(breads?|cereals?|grains?|groats?|flours?|muesli|oats?|rye|crispbreads?|rolls?|buns?)\b/i],
  ['veg', /\b(vegetables?|legumes?|beans?|lentils?|peas?|pulses?|mushrooms?|herbs?|onions?|cabbages?|salads?|tomato(es)?|carrots?)\b/i],
  ['fruit', /\bfruits?\b|berr(y|ies)\b|\b(apples?|bananas?|oranges?|melons?|grapes?|pears?|plums?)\b/i],
  ['fat', /\b(oils?|fats?|margarine|sauces?|dressings?|mayonnaise|spices?|condiments?|ketchup|mustard)\b/i],
];
const byRe = text => (text ? (GROUPS.find(([, re]) => re.test(text)) || [])[0] : undefined);
// Persian / Peruvian food: cooked dishes are "to cook"; breads, drinks and sweets are bought like any food
const COOKED = ['kebab', 'stew', 'rice', 'side', 'main', 'soup', 'starter', 'street'];
const isDish = f => (f.persian || f.cuisine === 'peruvian') && COOKED.includes(f.kind || 'main');
const catOf = f => {
  if (f.gone) return 'other';
  if (f.custom) return 'mine';
  if (f.shop) return 'shop';
  if (f.persian || f.cuisine === 'peruvian') return f.kind === 'bread' ? 'bread' : f.kind === 'drink' || (f.meals || []).includes('drink') ? 'drink' : 'snack';
  if (f.cat && ORDER.includes(f.cat)) return f.cat;
  return byRe(f.group) || byRe(f.en) || 'other';
};
const notBought = f => f.takeaway || f.coffee;

let st = null; // the list's saved choices (kept in memory while the sheet is open; every change is saved at once)
const load = async () => { const v = (await db.kv(KEY, {})) || {}; return { skip: v.skip || [], meals: v.meals || {}, got: v.got || {}, own: v.own || [] }; };
const save = () => db.setKv(KEY, st);

// grams of each food: Map key → {f, g}; dishes: Map key → {f, g}; left: counts of what was left out
export function shopItems(rows) {
  const items = new Map(), dishes = new Map(), left = { bought: 0, quick: 0, unknown: 0 };
  const put = (m, f, g) => { const o = m.get(f.key) || { f, g: 0 }; o.g += g; m.set(f.key, o); };
  const one = (key, g, depth = 0, name = '') => {
    if (key === 'q:quick') { left.quick++; return; }
    const f = data.foodByKey.get(key);
    if (!f) { // an own food deleted since: listed by the name the plan kept (an unknown recipe part is only counted)
      if (name && depth === 0) put(items, { key: 'gone:' + name, en: name, da: name, fa: name, gone: true }, g); else left.unknown++;
      return;
    }
    if (notBought(f)) { left.bought++; return; }
    if (isDish(f)) { put(dishes, f, g); return; }
    const r = f.recipe;
    if (r && Array.isArray(r.items) && r.items.length && depth < 3) { // an own recipe → its raw ingredients
      const raw = r.items.reduce((s, x) => s + (+x.g || 0), 0), cooked = +r.cooked || raw;
      if (cooked > 0) { for (const x of r.items) one(x.key, (+x.g || 0) * g / cooked, depth + 1); return; }
    }
    put(items, f, g);
  };
  for (const e of rows) {
    if (e.habit) continue;
    // 0.27.0: planned with one of the user's own recipes ("Ghormeh sabzi · Mom's") → that recipe's raw ingredients
    const rc = e.recipe && recipeOf(e.foodKey, e.recipe.id);
    if (rc && rc.items.length && rc.cooked > 0) { for (const x of rc.items) one(x.key, x.g * (+e.grams || 0) / rc.cooked, 1, x.name || ''); continue; }
    one(e.foodKey, +e.grams || 0, 0, e.name || '');
  }
  return { items, dishes, left };
}

// "750 g · about 3 glasses", "1.2 kg", "≈ 2 packs (500 g)"
const gText = g => (g >= 1000 ? t('{n} kg', { n: fmt(Math.round(g / 100) / 10, 1) }) : t('{n} g', { n: fmt(g < 50 ? Math.round(g) : Math.round(g / 10) * 10) }));
function amountOf(f, g) {
  const base = gText(g);
  if (f.pack > 0 && f.pack < 20000) { const n = Math.ceil(g / f.pack - 0.05); return t('{amount} · {n} × pack ({pack})', { amount: base, n: fmt(Math.max(1, n)), pack: gText(f.pack) }); }
  const p = f.portion, lab = p ? portionText(p) : '';
  // "about 4 × piece": only for a label that is ONE clear thing ("1 piece", "1 glass"); not "½ melon", "10 mussels",
  // "for 1 slice", a weight, or a vague "1 portion"
  if (p && p.g > 0 && /^1 [a-z]/i.test(p.en || '') && /^[1۱]\s+[^\d۰-۹½¼¾⅓⅔(]/.test(lab) && !/\d\s*(g|ml|cl|dl|l)\b|portion|serving|plate|bowl/i.test(p.en)) {
    const n = Math.round(g / p.g * 2) / 2;
    if (n >= 0.5) return t('{amount} · about {n} × {portion}', { amount: base, n: fmt(n, 1), portion: lab.replace(/^[1۱]\s+/, '').replace(/\s*\(.*\)\s*$/, '') }); // "18 × stick", not "18 × stick (label)"
  }
  return base;
}
const dishAmount = amountOf; // grams (+ "about 4 × skewer" when the dish has a clear piece)
const iconOf = f => { const u = f && foodIconUrl(f); return u ? h('img', { class: 'px', src: u, alt: '' }) : h('span', { class: 'px ph' }); };

export async function shopSheet() {
  await dataReady();
  await loadShop(); // shop products (barcode foods) are loaded a few seconds after start: without them they were left out
  st = await load();
  const days = await planDays(today(), 14);
  const meals = await savedMeals();
  // forget servings of saved meals that were deleted, and days that are gone
  for (const id of Object.keys(st.meals)) if (!meals.some(m => String(m.id) === id)) delete st.meals[id];
  st.skip = st.skip.filter(d => days.some(([x]) => x === d));
  const rowsNow = () => {
    const rows = [];
    for (const [d, list] of days) if (!st.skip.includes(d)) rows.push(...list);
    for (const m of meals) { const n = +st.meals[m.id] || 0; for (let i = 0; i < n; i++) rows.push(...m.items); }
    return rows;
  };
  { // ticks of foods that are not on the list any more are forgotten (next week's milk starts unticked)
    const { items, dishes } = shopItems(rowsNow());
    for (const k of Object.keys(st.got)) if (!items.has(k) && !dishes.has(k)) delete st.got[k];
    save();
  }
  // ticked = ticked for at least the amount needed now
  const isGot = o => st.got[o.f.key] != null && o.g <= (+st.got[o.f.key] || 0) * 1.01 + 1;
  const toggle = o => { if (isGot(o)) delete st.got[o.f.key]; else st.got[o.f.key] = Math.ceil(o.g); save(); };
  sheet(t('Shopping list'), (b, close) => {
    const box = h('div', { class: 'shop' });
    add(b, box);
    const draw = () => {
      box.textContent = '';
      // what the list is made from
      const { items, dishes, left } = shopItems(rowsNow());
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
        const got = isGot(o);
        return h('button', { class: 'shop-row' + (got ? ' got' : ''), role: 'checkbox', 'aria-checked': String(got), onclick: () => { toggle(o); draw(); } },
          h('span', { class: 'box', 'aria-hidden': 'true' }, got ? '✓' : ''), iconOf(o.f),
          h('span', { class: 'grow' }, h(o.f.gone ? 'bdi' : 'span', { class: 'nm' }, name(o.f)), h('small', { class: 'muted' }, amountOf(o.f, o.g))));
      };
      const n = items.size + dishes.size;
      add(box, h('h3', {}, t('To buy')),
        !n ? h('p', { class: 'muted' }, t('Nothing on the list yet. Pick planned days or saved meals above.')) : null,
        ORDER.filter(c => groups.has(c)).map(c => [h('div', { class: 'shop-cat' }, catName(c)), ...groups.get(c).sort((a, b) => name(a.f).localeCompare(name(b.f))).map(itemRow)]),
        dishes.size ? [h('div', { class: 'shop-cat' }, t('Dishes to cook')), h('p', { class: 'muted small' }, t('Buy the ingredients for these from your own recipe.')),
          ...[...dishes.values()].map(o => { const got = isGot(o); return h('button', { class: 'shop-row' + (got ? ' got' : ''), role: 'checkbox', 'aria-checked': String(got), onclick: () => { toggle(o); draw(); } },
            h('span', { class: 'box', 'aria-hidden': 'true' }, got ? '✓' : ''), iconOf(o.f), h('span', { class: 'grow' }, h('span', { class: 'nm' }, name(o.f)), h('small', { class: 'muted' }, dishAmount(o.f, o.g)))); })] : null,
        left.bought || left.quick || left.unknown ? h('p', { class: 'muted small' }, [left.bought ? tn(left.bought, 'Left out: {n} takeaway or café item (not bought in a shop).', 'Left out: {n} takeaway or café items (not bought in a shop).') : '', left.quick ? tn(left.quick, 'Left out: {n} quick add (no food to buy).', 'Left out: {n} quick adds (no food to buy).') : '',
          left.unknown ? tn(left.unknown, 'Left out: {n} recipe ingredient that is no longer in your foods.', 'Left out: {n} recipe ingredients that are no longer in your foods.') : ''].filter(Boolean).join(' ')) : null);
      // your own items
      const txt = h('input', { type: 'text', maxLength: 60, placeholder: t('e.g. Toilet paper'), 'aria-label': t('Add your own item') });
      const addOwn = () => { const v = txt.value.trim(); if (!v) return; st.own.push({ id: 's' + Date.now().toString(36) + st.own.length, text: v, got: false }); save(); draw(); box.querySelector('.shop-own input')?.focus(); };
      txt.addEventListener('keydown', e => { if (e.key === 'Enter') addOwn(); });
      add(box, h('div', { class: 'shop-cat' }, t('Your own items')),
        st.own.map(o => h('div', { class: 'row shop-ownrow' },
          h('button', { class: 'shop-row grow' + (o.got ? ' got' : ''), role: 'checkbox', 'aria-checked': String(!!o.got), onclick: () => { o.got = !o.got; save(); draw(); } },
            h('span', { class: 'box', 'aria-hidden': 'true' }, o.got ? '✓' : ''), h('span', { class: 'grow' }, h('bdi', { class: 'nm' }, o.text))),
          h('button', { class: 'round', 'aria-label': t('Remove {name}', { name: o.text }), onclick: () => removeOwn([o]) }, '✕'))),
        h('div', { class: 'row gap shop-own' }, txt, h('button', { class: 'btn ghost', onclick: addOwn }, t('Add'))));
      // share / clear (no share button while there is nothing to share)
      const anyGot = [...items.values(), ...dishes.values()].some(isGot) || st.own.some(o => o.got);
      add(box, n || st.own.length || anyGot ? h('div', { class: 'row gap btn-pair shop-actions' },
        n || st.own.length ? h('button', { class: 'btn primary grow', onclick: () => share(groups, dishes) }, t('Share or copy the list')) : null,
        anyGot ? h('button', { class: 'btn ghost', onclick: () => { st.got = {}; st.own.forEach(o => { o.got = false; }); save(); draw(); } }, t('Untick all')) : null) : null,
        st.own.some(o => o.got) ? h('button', { class: 'link small', onclick: () => removeOwn(st.own.filter(o => o.got)) }, t('Remove ticked own items')) : null);
    };
    // typed items go at once, with Undo (a mis-tap on ✕ must not lose what was typed)
    const removeOwn = gone => {
      const before = st.own.slice();
      st.own = st.own.filter(o => !gone.includes(o)); save(); draw();
      toast(tn(gone.length, 'Removed {n} item', 'Removed {n} items'), '', { label: t('Undo'), fn: () => { st.own = before; save(); draw(); } });
    };
    // the plain-text list (only what is not ticked yet; everything when all is ticked)
    const share = async (groups, dishes) => {
      const lines = [t('Shopping list')];
      const sec = (title, list) => { if (list.length) lines.push('', title, ...list); };
      const open = o => !isGot(o);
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
