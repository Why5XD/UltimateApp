// Food screen: daily calorie + macro tracking, food search, vitamins and minerals.
import { h, add, db, fmt, signed, num, numK, today, addDays, niceDate, dayInText, settings, DEFAULTS, sumNutrients, entryNutrients } from './core.js';
import { data, searchFoods, searchShop, loadShop, entryName, foodName, foodAlt, fridaName, portionLabel, portionText, foodIconUrl, amountText, findByBarcode, chainNote } from './data.js';
import { sheet, bar, field, numInput, toast, header, ring, confirmBox, card } from './ui.js';
import { refresh, state, openSettings } from './app.js';
import { scanFood, foodForm, editOwnFood } from './scan.js';
import { dayBonus, loadSportIcons, sportIcon, activityLabel } from './activity.js';
import { habitsCard, pillsOn, pillOf, pillOnDay, activeHabits, waterDay } from './habits.js';
import { daySweat, sweatSheet, sweatWaterOn, sweatSaltOn, litresOf } from './sweat.js';
import { wName } from './view-train.js';
import { quickAddSheet, mealOn, copyEntries, undoToast, savedMeals, saveMealSheet, savedMealRow } from './meals.js';
import { t, tn, tl, lang, sep, normDigits, iso, rtl } from './i18n.js';
import { planOn, isFuture, putEntry, saveEntry, delEntry, eatPlan, uneat } from './plan.js';
import { canHaveRecipes, recipesOf, recipeOf, pickOf, setPick, recipeEditor, matchRecipes, allRecipes, recipeHint } from './recipes.js';

const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
// EU reference daily intakes for adults
const MICROS = [
  ['fibre', 'Fibre', 25], ['sugar', 'Sugars', 0], ['satFat', 'Saturated fat', 0], ['salt', 'Salt', 6],
  ['vitA', 'Vitamin A', 800], ['vitD', 'Vitamin D', 5], ['vitE', 'Vitamin E', 12], ['vitK', 'Vitamin K', 75], ['vitC', 'Vitamin C', 80],
  ['vitB1', 'Thiamin (B1)', 1.1], ['vitB2', 'Riboflavin (B2)', 1.4], ['niacin', 'Niacin (B3)', 16], ['vitB6', 'Vitamin B6', 1.4], ['folate', 'Folate', 200], ['vitB12', 'Vitamin B12', 2.5],
  ['calcium', 'Calcium', 800], ['iron', 'Iron', 14], ['magnesium', 'Magnesium', 375], ['zinc', 'Zinc', 10], ['potassium', 'Potassium', 2000], ['phosphorus', 'Phosphorus', 700], ['selenium', 'Selenium', 55], ['iodine', 'Iodine', 150],
];
export const foodIcon = f => icon(f);
const icon = f => { const u = f && foodIconUrl(f); return u ? h('img', { class: 'px', src: u, alt: '' }) : h('span', { class: 'px ph' }); };

// The meal that fits the time of day, so "Add food" usually needs no meal choice.
const mealNow = () => { const m = new Date().getHours() * 60 + new Date().getMinutes(); return m < 630 ? 'Breakfast' : m < 900 ? 'Lunch' : m < 1260 ? 'Dinner' : 'Snacks'; };

export async function foodView(root) {
  const date = state.foodDate;
  const future = isFuture(date); // 0.26.0: a day after today = planning it (nothing counts until "✓ Ate it")
  const entries = await db.by('foodLog', 'date', date);
  const planned = await planOn(date);
  const tot = sumNutrients(future ? [...entries, ...planned] : entries);
  await loadSportIcons();
  const act = await dayBonus(date);
  const goal = settings.kcal + act.bonus; // activities and gym workouts earn half of what they burn
  const left = goal - (tot.kcal || 0);
  const startMeal = date === today() ? mealNow() : 'Breakfast';
  const habits = future ? null : await habitsCard(date); // water & supplements (null when none are switched on)
  const pills = await pillsOn(date); // supplements ticked off this day (counted in Vitamins & minerals)
  const sweat = future ? null : await sweatLine(date); // 0.28.0: sport, gym and sauna → extra water + salt
  const yest = Object.fromEntries(await Promise.all(MEALS.map(async m => [m, await mealOn(addDays(date, -1), m)]))); // for "Copy yesterday's"

  add(root,
    h('div', { class: 'daybar' },
      h('button', { class: 'daynav', 'aria-label': t('Previous day'), onclick: () => { state.foodDate = addDays(date, -1); refresh(); } }, '‹'),
      h('button', { class: 'daylabel', 'aria-label': date === today() ? t('Today') : t('Back to today'), onclick: () => { state.foodDate = today(); refresh(); } }, niceDate(date)),
      h('button', { class: 'daynav', 'aria-label': t('Next day'), onclick: () => { state.foodDate = addDays(date, 1); refresh(); } }, '›')),
    header(t('Food'), null, { gear: openSettings }),
    h('section', { class: 'card summary-card' },
      h('div', { class: 'summary' },
        ring((tot.kcal || 0) / goal, fmt(Math.abs(left)), left >= 0 ? t('kcal left') : t('kcal over')), // a planned day says what is left in the plan (the note below says it is a plan)
        h('div', { class: 'grow macros' },
          [['protein', t('Protein'), 'p'], ['carbs', t('Carbs'), 'c'], ['fat', t('Fat'), 'f'], ['fibre', t('Fibre'), 'fb']].map(([k, label, cls]) => [
            h('div', { class: 'mr' }, h('span', {}, label), h('b', { class: 'num' }, t('{n} / {goal} g', { n: fmt(tot[k] || 0), goal: fmt(settings[k] || DEFAULTS[k], 1) }))),
            bar(tot[k] || 0, settings[k] || DEFAULTS[k], cls)]))),
      h('div', { class: 'kcal-line' },
        h('span', {}, (future ? t('Planned') : t('Eaten')) + ' ', h('b', { class: 'num' }, fmt(tot.kcal || 0))),
        act.bonus ? h('button', { class: 'earned', onclick: () => earnedSheet(act, date) }, '🔥 ' + t('Earned') + ' ', h('b', { class: 'num' }, signed(act.bonus))) : null,
        h('span', {}, t('Goal') + ' ', h('b', { class: 'num' }, fmt(goal)))),
      future ? h('p', { class: 'muted small plan-note' }, t('Planning {day}. Nothing here counts until you tap ✓ Ate it on the day.', { day: dayInText(date).replace(/\.$/, '') }))
        : planned.length ? h('p', { class: 'muted small plan-note' }, t('📅 Still planned: {kcal} kcal. Tap ✓ Ate it when you eat it.', { kcal: fmt(Math.round(sumNutrients(planned).kcal || 0)) })) : null,
      sweat,
      h('div', { class: 'row gap add-row' },
        h('button', { class: 'btn primary grow', 'data-tour': 'food', onclick: () => searchSheet(startMeal, date) }, t('+ Add food')),
        h('button', { class: 'btn ghost', 'aria-label': t('Scan a barcode'), onclick: async () => { const f = await scanFood(); if (f) amountSheet({ food: f, meal: startMeal, date }); refresh(); } }, t('Scan')),
        future ? null : h('button', { class: 'btn ghost', 'aria-label': t('Photo of your food (AI)'), onclick: () => import('./ai-food.js').then(m => m.photoFood({ date, meal: startMeal })) }, t('📷 Photo'))),
      date === today() ? h('button', { class: 'link small fits-link', onclick: () => import('./fits.js').then(m => m.fitsSheet(date, startMeal)) }, t('🍽 What fits now? ›')) : null,
      h('button', { class: 'link small', onclick: () => microSheet(tot, date) }, pills.taken.length > 2 ? t('Vitamins & minerals · incl. {n} supplements ›', { n: pills.taken.length }) : pills.taken.length ? t('Vitamins & minerals · incl. {names} ›', { names: pills.taken.map(p => p.short).join(sep()) }) : t('Vitamins & minerals ›'))),
    habits,
    MEALS.map(meal => {
      const list = entries.filter(e => e.meal === meal), plist = planned.filter(e => e.meal === meal);
      const kc = sumNutrients(future ? [...list, ...plist] : list).kcal || 0;
      return h('section', { class: 'card meal' },
        h('div', { class: 'lbl' }, h('span', {}, t(meal)), h('small', { class: 'num' }, list.length || (future && plist.length) ? t('{n} kcal', { n: fmt(kc) }) : ''),
          h('button', { class: 'round add-meal', 'aria-label': future ? t('Plan food for {meal}', { meal: tl(meal) }) : t('Add food to {meal}', { meal: tl(meal) }), onclick: () => searchSheet(meal, date) }, '+')),
        list.length ? dishGroups(list).map(e => {
          if (e.parts) return dishRow(e, meal, date); // a photo meal: one line, tap = its parts
          const n = entryNutrients(e);
          return h('button', { class: 'row tap', onclick: () => (e.unit === 'quick' ? quickAddSheet({ entry: e }) : amountSheet({ entry: e })) },
            icon(data.foodByKey.get(e.foodKey) || { en: e.name, group: '' }),
            h('div', { class: 'grow' }, h('div', { class: 'nm' }, entryName(e)), h('div', { class: 'muted small' }, [amountText(e, e.grams), n.protein == null ? '' : t('protein {n} g', { n: fmt(n.protein) })].filter(Boolean).join(' · '))),
            h('b', { class: 'num kc' }, fmt(n.kcal || 0), h('small', { class: 'muted' }, ' ' + t('kcal'))));
        }) : null,
        plist.map(e => planRow(e, future)),
        !list.length && !plist.length ? h('p', { class: 'muted small empty-meal' }, future ? t('Nothing planned yet') : t('Nothing yet')) : null,
        !future && plist.length > 1 ? ateAllBtn(plist) : null,
        // one tap: the same as yesterday (empty meal), or keep this meal for later (saved meals in Add food)
        !list.length && !plist.length && yest[meal].length ? copyBtn(yest[meal], date, meal, 'link small') : null,
        [...list, ...(future ? plist : [])].filter(e => !e.habit).length > 1 ? h('button', { class: 'link small', onclick: () => saveMealSheet(future ? [...list, ...plist] : list, meal) }, t('★ Save as my meal')) : null);
    }),
    // 0.26.0: plan the next day + the shopping list from planned days and saved meals
    date >= today() ? card(t('Plan ahead'), null,
      h('div', { class: 'row gap btn-pair' },
        h('button', { class: 'btn ghost grow', onclick: () => switchDay(addDays(date, 1)) }, future ? t('📅 Plan the next day') : t('📅 Plan tomorrow')),
        h('button', { class: 'btn ghost grow', onclick: () => import('./shop.js').then(m => m.shopSheet()) }, t('🛒 Shopping list'))),
      future ? h('button', { class: 'link small', onclick: () => switchDay(today()) }, t('‹ Back to today')) : null) : null);
}
// These buttons are at the bottom and jump to the top of another day: the 2nd tap of a double tap would land on whatever is
// drawn there now (e.g. "Copy today's breakfast"), so taps are ignored for 450 ms after the switch (0.26.0 bug check).
let dayLock = 0;
document.addEventListener('click', e => { if (Date.now() < dayLock) { e.stopPropagation(); e.preventDefault(); } }, true);
function switchDay(d) { if (Date.now() < dayLock) return; dayLock = Date.now() + 450; state.foodDate = d; refresh(); scrollTo(0, 0); }

/* ---------- planned food (0.26.0) ---------- */
// a planned row: tap = change the amount or remove it; "✓ Ate it" (on the day or later) moves it into the diary, with Undo
function planRow(e, future) {
  const n = entryNutrients(e);
  const ate = future ? null : h('button', { class: 'btn soft ate', 'aria-label': t('Ate {food}', { food: entryName(e) }), onclick: async ev => {
    ev.stopPropagation();
    if (ate.disabled) return; ate.disabled = true; // double tap = once
    const id = await eatPlan(e);
    if (id != null) toast(t('{food} · {kcal} kcal logged', { food: entryName(e), kcal: fmt(n.kcal || 0) }), '', { label: t('Undo'), fn: async () => { await uneat(id, e); refresh(); } });
    refresh();
  } }, t('✓ Ate it'));
  return h('div', { class: 'row food-row planned' },
    h('button', { class: 'row tap grow', onclick: () => (e.unit === 'quick' ? quickAddSheet({ entry: e }) : amountSheet({ entry: e })) },
      icon(data.foodByKey.get(e.foodKey) || { en: e.name, group: '' }),
      h('div', { class: 'grow' }, h('div', { class: 'nm' }, entryName(e)),
        h('div', { class: 'muted small' }, [e.dishName ? '🍽 ' + e.dishName : '', amountText(e, e.grams), future ? '' : t('{n} kcal', { n: fmt(n.kcal || 0) })].filter(Boolean).join(' · '))),
      future ? h('b', { class: 'num kc' }, fmt(n.kcal || 0), h('small', { class: 'muted' }, ' ' + t('kcal'))) : null),
    ate);
}
function ateAllBtn(plist) {
  let busy = false;
  return h('button', { class: 'link small', onclick: async () => {
    if (busy) return; busy = true;
    const done = [];
    for (const e of plist) { const id = await eatPlan(e); if (id != null) done.push([id, e]); }
    if (done.length) toast(tn(done.length, '{n} planned food logged', '{n} planned foods logged'), '', { label: t('Undo'), fn: async () => { for (const [id, e] of done) await uneat(id, e); refresh(); } });
    refresh();
  } }, tn(plist.length, '✓ Ate all planned ({n})', '✓ Ate all planned ({n})'));
}

/* ---------- dishes (0.19.0): a photo meal is saved as one line; the parts stay real diary rows ---------- */
// rows that share a `dish` id (2+ of them) become one { dish, name, parts } item, in the place of its first row
function dishGroups(list) {
  const count = new Map(); for (const e of list) if (e.dish) count.set(e.dish, (count.get(e.dish) || 0) + 1);
  const out = [], seen = new Map();
  for (const e of list) {
    if (!e.dish || count.get(e.dish) < 2) { out.push(e); continue; }
    if (!seen.has(e.dish)) { const g = { dish: e.dish, name: e.dishName || t('Meal from a photo'), parts: [] }; seen.set(e.dish, g); out.push(g); }
    seen.get(e.dish).parts.push(e);
  }
  return out;
}
function dishRow(g, meal, date) {
  const n = sumNutrients(g.parts);
  return h('button', { class: 'row tap dish-row', onclick: () => dishSheet(g, meal, date) },
    h('span', { class: 'px ph dish' }, '🍽'),
    h('div', { class: 'grow' }, h('div', { class: 'nm' }, g.name),
      h('div', { class: 'muted small' }, [tn(g.parts.length, '{n} food', '{n} foods'), n.protein == null ? '' : t('protein {n} g', { n: fmt(n.protein) })].filter(Boolean).join(' · '))),
    h('b', { class: 'num kc' }, fmt(n.kcal || 0), h('small', { class: 'muted' }, ' ' + t('kcal'))));
}
function dishSheet(g, meal, date) {
  const tot = sumNutrients(g.parts);
  sheet(g.name, (b, close) => {
    let busy = false;
    const nm = h('input', { type: 'text', value: g.name, maxLength: 60, 'aria-label': t('Name of the dish') });
    nm.addEventListener('change', async () => { const v = nm.value.trim(); if (!v) return; for (const e of g.parts) { e.dishName = v; await db.put('foodLog', e); } g.name = v; const tag = b.closest('.sheet')?.querySelector('.sheet-head .tag'); if (tag) tag.textContent = v; toast(t('Name saved')); refresh(); }); // 0.20.2: the title follows
    const once = fn => async () => { if (busy) return; busy = true; try { await fn(); } finally { busy = false; } };
    add(b,
      h('div', { class: 'preview five' }, ...[['kcal', t('kcal')], ['protein', t('Protein')], ['carbs', t('Carbs')], ['fat', t('Fat')], ['fibre', t('Fibre')]].map(([k, l]) => h('div', {}, h('b', {}, tot[k] == null ? '–' : fmt(tot[k], k === 'fibre' ? 1 : 0)), h('small', {}, k === 'kcal' ? l : l + ' (' + t('g') + ')')))),
      h('div', { class: 'row gap dish-micro' }, h('span', { class: 'grow' }),
        h('button', { class: 'link small', onclick: () => microSheet(tot, date, { dish: nm.value.trim() || g.name }) }, t('Vitamins & minerals ›'))),
      field(t('Name of the dish'), nm),
      h('div', { class: 'lbl' }, h('span', {}, t('What it is made of'))),
      g.parts.map(e => { const n = entryNutrients(e); return h('button', { class: 'row tap', onclick: () => { close(); (e.unit === 'quick' ? quickAddSheet({ entry: e }) : amountSheet({ entry: e })); } },
        icon(data.foodByKey.get(e.foodKey) || { en: e.name, group: '' }),
        h('div', { class: 'grow' }, h('div', { class: 'nm' }, entryName(e)), h('div', { class: 'muted small' }, [amountText(e, e.grams), n.protein == null ? '' : t('protein {n} g', { n: fmt(n.protein) })].filter(Boolean).join(' · '))),
        h('b', { class: 'num kc' }, fmt(n.kcal || 0), h('small', { class: 'muted' }, ' ' + t('kcal')))); }),
      h('p', { class: 'muted small' }, t('Tap a food to change its amount or remove it.')),
      h('button', { class: 'link', onclick: () => { close(); saveMealSheet(g.parts.map(e => ({ ...e, dishName: nm.value.trim() || g.name })), meal); } }, t('★ Save as my meal')),
      h('div', { class: 'row gap' },
        h('button', { class: 'btn danger', onclick: once(async () => {
          if (!await confirmBox(tn(g.parts.length, 'Remove "{name}" ({n} food, {kcal} kcal) from your diary?', 'Remove "{name}" ({n} foods, {kcal} kcal) from your diary?', { name: g.name, kcal: fmt(tot.kcal || 0) }), t('Remove'))) return;
          for (const e of g.parts) await db.del('foodLog', e.id);
          close(); toast(t('Removed from your diary')); refresh();
        }) }, t('Delete')),
        h('button', { class: 'btn ghost grow', onclick: once(async () => {
          for (const e of g.parts) { const { dish, dishName, ...rest } = e; await db.put('foodLog', rest); }
          close(); toast(t('The foods are now separate lines.')); refresh();
        }) }, t('Split into separate foods'))));
  });
}

// "💧 Sweat about 1.0 L · +4 glasses of water · salt limit 7.8 g ›" on days with sport, gym or sauna (tap = the details)
async function sweatLine(date) {
  const sw = await daySweat(date);
  if (sw.ml < 100) return null;
  const water = activeHabits().some(x => x.id === 'water') ? await waterDay(date) : null;
  const parts = [t('💧 Sweat about {l} L', { l: fmt(litresOf(sw.ml), 1) }),
    sweatWaterOn() ? (water ? (water.extra ? tn(water.extra, '+{n} glass of water', '+{n} glasses of water') : null) : t('drink that much extra')) : null,
    sweatSaltOn() && sw.salt.extra ? t('salt limit {g} g', { g: fmt(sw.saltLimit, 1) }) : null].filter(Boolean);
  return h('button', { class: 'link small sweat-link', onclick: () => sweatSheet(date) }, parts.join(' · ') + ' ›'); // the browser mirrors › in Persian (it points left there)
}

// What earned the extra calories today (activities + gym workouts).
function earnedSheet(act, date) {
  sheet(t('Calories earned'), b => add(b,
    h('p', { class: 'muted' }, t('Half of what you burned is added to your food budget. Burn estimates tend to run high, so this keeps you on the safe side.')),
    act.list.map(a => h('div', { class: 'row' }, sportIcon(a.sport), h('div', { class: 'grow' }, h('div', { class: 'nm' }, activityLabel(a)), h('div', { class: 'muted small' }, t('{n} kcal burned', { n: fmt(a.kcal) }))), h('b', { class: 'num kc' }, '+' + fmt(a.bonus)))),
    act.gym.map(w => h('div', { class: 'row' }, sportIcon('gym'), h('div', { class: 'grow' }, h('div', { class: 'nm' }, wName(w)), h('div', { class: 'muted small' }, t('{n} kcal burned (low estimate)', { n: fmt(w.kcal) }))), h('b', { class: 'num kc' }, '+' + fmt(w.bonus)))),
    h('div', { class: 'row' }, h('div', { class: 'grow nm' }, t('Total for {day}', { day: dayInText(date) })), h('b', { class: 'num kc' }, signed(act.bonus)))));
}

// Widget button "+ Food".
export function openAddFood() { searchSheet(mealNow(), today()); }

// Scan a barcode straight from a widget / shortcut.
export async function openScan() {
  const meal = mealNow(), date = today();
  const f = await scanFood();
  if (f) amountSheet({ food: f, meal, date });
}

// Browse → Peruvian food (0.23.0): headings per kind, in this order (tools/foods/peruvian.py KINDS)
const PU_KINDS = () => [['main', t('Main dishes')], ['soup', t('Soups')], ['starter', t('Ceviche & starters')], ['street', t('Street food & snacks')],
  ['side', t('Sides')], ['bread', t('Bread & pastries')], ['sweet', t('Sweets & desserts')], ['drink', t('Drinks')]];
// Browse → Takeaway (0.21.0: 90+ McDonald's items): headings per chain and section, in the data's order
const TK_TITLE = {
  burger: b => t('{brand} · burgers', { brand: b }), chicken: b => t('{brand} · chicken, fish & veggie', { brand: b }), menu: b => t('{brand} · menus', { brand: b }),
  sides: b => t('{brand} · fries, nuggets & dips', { brand: b }), sweet: b => t('{brand} · desserts & shakes', { brand: b }), drink: b => t('{brand} · coffee & drinks', { brand: b }),
  breakfast: b => t('{brand} · breakfast', { brand: b }),
  // 0.23.0: more chains (MAX, 7-Eleven, Circle K, pizza, sandwich, café and bakery chains)
  pizza: b => t('{brand} · pizza', { brand: b }), sandwich: b => t('{brand} · sandwiches & toasts', { brand: b }), hotdog: b => t('{brand} · hot dogs', { brand: b }),
  bakery: b => t('{brand} · bakery & cakes', { brand: b }), salad: b => t('{brand} · salads', { brand: b }), bowl: b => t('{brand} · bowls & meals', { brand: b }),
  sushi: b => t('{brand} · sushi', { brand: b }), wrap: b => t('{brand} · wraps', { brand: b }), snack: b => t('{brand} · snacks', { brand: b }),
};
function takeawayGroups(fs) {
  const groups = new Map();
  for (const f of fs) { const k = f.brand ? f.brand + '|' + (f.section || '') : '|'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(f); }
  // 0.23.0: a heading that fits what the chain sells (a bakery's sweets are no shakes, Subway's sides are sauces)
  const has = (list, re) => list.some(f => re.test(f.en));
  const fit = (brand, sec, list) => (sec === 'sweet' && !has(list, /shake/i) ? (has(list, /soft ice|sundae|flurry|ice cream/i) ? t('{brand} · ice cream & desserts', { brand }) : t('{brand} · cakes & sweets', { brand }))
    : sec === 'sides' && !has(list, /fries|nugget|rings|bites|wings|tenders|poppers/i) ? t('{brand} · sauces & extras', { brand }) : TK_TITLE[sec](brand));
  return [...groups].map(([k, list]) => { const [brand, sec] = k.split('|'); return [!brand ? t('Kebab, pizza, burgers & more (weighed by DTU)') : TK_TITLE[sec] ? fit(brand, sec, list) : brand, list]; });
}

// Persian dishes and chain items (McDonald's, Burger King): the sources behind the numbers (owner wanted good sources, not guesses).
function sourcesSheet(f) {
  const v = { kcal: fmt(f.n.kcal), protein: fmt(f.n.protein || 0, 1), carbs: fmt(f.n.carbs || 0, 1), fat: fmt(f.n.fat || 0, 1), portion: portionText(f.portion), g: fmt(f.portion.g) };
  const like = (f.microFrom || []).map(k => data.foodByKey.get(k)).filter(Boolean).map(foodName);
  sheet(t('Sources'), b => add(b, h('h2', {}, foodName(f)),
    h('p', { class: 'muted' }, f.perPortion ? t('{kcal} kcal · protein {protein} g · carbs {carbs} g · fat {fat} g per portion ({portion}).', v)
      : t('{kcal} kcal · protein {protein} g · carbs {carbs} g · fat {fat} g per 100 g. A normal portion ({portion}) is about {g} g.', v)),
    f.chain ? h('p', {}, chainNote(f)) : f.note ? h('p', {}, f['note_' + lang()] || f.note) : null, // Danish / Persian versions since 0.17.1
    f.chain && like.length ? h('p', { class: 'muted small' }, t('Vitamins & minerals: estimated from similar food in the Danish food database ({foods}), scaled to these calories.', { foods: like.join(sep()) }))
      : f.microNote ? h('p', { class: 'muted small' }, t('Vitamins & minerals: {note}', { note: f['microNote_' + lang()] || f.microNote })) : null,
    h('ul', { class: 'steps' }, f.sources.map(u => h('li', {}, h('a', { href: u, target: '_blank', rel: 'noopener' }, u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 70)))))));
}

// Widget button "Last meal": log the most recently logged meal again, today.
export async function relogSheet(date = today(), startMeal = mealNow()) {
  const all = (await db.all('foodLog')).filter(e => !e.habit).sort((a, b) => b.id - a.id); // not the coffee tracker's cups
  if (!all.length) return toast(t('Nothing logged yet. Add some food first.'), 'warn');
  const lastMeal = all.filter(e => e.date === all[0].date && e.meal === all[0].meal).reverse();
  let meal = startMeal;
  sheet(t('Log again'), (b, close) => {
    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': t('Meal') });
    const btn = h('button', { class: 'btn primary block' });
    const draw = () => { seg.replaceChildren(...MEALS.map(m => h('button', { class: m === meal ? 'on' : '', 'aria-pressed': m === meal ? 'true' : 'false', onclick: () => { meal = m; draw(); } }, t(m)))); btn.textContent = t('Add all to {meal}', { meal: tl(meal) }); };
    draw();
    btn.onclick = async () => {
      if (btn.disabled) return; btn.disabled = true; // double tap = once
      await copyEntries(lastMeal, date, meal); // a photo dish stays ONE dish (new id), like "Copy yesterday"
      close(); toast(tn(lastMeal.length, 'Added {n} food to {meal}', 'Added {n} foods to {meal}', { meal: tl(meal) })); state.foodDate = date; refresh();
    };
    const kc = Math.round(sumNutrients(lastMeal).kcal || 0);
    add(b, h('p', { class: 'muted' }, t('{meal}, {day} · {kcal} kcal', { meal: t(all[0].meal), day: dayInText(all[0].date), kcal: fmt(kc) })),
      lastMeal.filter((e, i) => !e.dish || lastMeal.findIndex(x => x.dish === e.dish) === i).map(e => {
        const parts = e.dish ? lastMeal.filter(x => x.dish === e.dish) : [e];
        return h('div', { class: 'row' }, icon(data.foodByKey.get(e.foodKey) || { en: e.name, group: '' }),
          h('div', { class: 'grow' }, h('div', { class: 'nm' }, e.dish ? '🍽 ' + (e.dishName || t('Meal from a photo')) : entryName(e)),
            h('div', { class: 'muted small' }, e.dish ? tn(parts.length, '{n} food', '{n} foods') : amountText(e, e.grams))),
          h('b', { class: 'num kc' }, fmt(sumNutrients(parts).kcal || 0)));
      }),
      h('h3', {}, t('Add to')), seg, btn);
  });
}

async function recentFoods() {
  await loadShop(); // recent shop products (barcode foods) need their data
  const all = await db.all('foodLog');
  const seen = new Map();
  // 0.27.0: each own recipe is its own Recent row ("Ghormeh sabzi · Mom's"); a recipe deleted since counts as General
  for (const e of all.sort((a, b) => b.id - a.id)) {
    if (!data.foodByKey.has(e.foodKey)) continue;
    const rid = e.recipe && recipeOf(e.foodKey, e.recipe.id) ? e.recipe.id : '';
    const k = e.foodKey + '|' + rid;
    // 0.27.1: also the last amount per meal, so Add to Breakfast shows breakfast foods first with their breakfast amount
    let x = seen.get(k);
    if (!x) { if (seen.size >= 40) break; x = { key: e.foodKey, rid, grams: e.grams, byMeal: {} }; seen.set(k, x); }
    if (e.meal && !(e.meal in x.byMeal)) x.byMeal[e.meal] = e.grams;
  }
  return [...seen.values()].map(x => ({ f: data.foodByKey.get(x.key), grams: x.grams, rid: x.rid, byMeal: x.byMeal }));
}

// Recent for one meal (0.27.1): foods logged in that meal first (newest first, with that meal's last amount), then the rest; 15 rows
function recentOrder(recents, meal) {
  const inMeal = r => r.byMeal && r.byMeal[meal] != null;
  return [...recents.filter(inMeal).map(r => ({ ...r, grams: r.byMeal[meal] })), ...recents.filter(r => !inMeal(r))].slice(0, 15);
}

function searchSheet(meal, date) {
  const da = lang() === 'da';
  let redrawList = null; // the list below shows "Copy yesterday's <meal>": redraw when the meal changes
  const mealSel = h('select', { class: 'meal-select', 'aria-label': t('Meal'), onchange: e => { meal = e.target.value; redrawList && redrawList(); } }, MEALS.map(m => h('option', { value: m, selected: m === meal }, t(m))));
  const planning = isFuture(date); // decided when the sheet opens: a plan made at 23:59 stays a plan after midnight
  sheet(h('span', { class: 'addto' }, (planning ? t('Plan for') : t('Add to')) + ' ', mealSel), async (b, close) => {
    let tab = 'recent', cat = data.categories[0] ? data.categories[0].key : '', pmeal = 'all';
    const yest = Object.fromEntries(await Promise.all(MEALS.map(async m => [m, await mealOn(addDays(date, -1), m)])));
    let meals = await savedMeals();
    const reloadMeals = async () => { meals = await savedMeals(); draw(); };
    const mealRows = () => meals.length ? [h('h3', {}, t('My meals')), meals.map(m => savedMealRow(m, () => date, () => meal, reloadMeals))] : null;
    const quickBtn = () => h('button', { class: 'menu-row', onclick: () => { close(); quickAddSheet({ date, meal }); } }, t('⚡  Quick add calories'));
    const q = h('input', { type: 'search', placeholder: t('Search food'), autocomplete: 'off' });
    const list = h('div', { class: 'results' });
    const recents = await recentFoods();
    // A food row: tap = choose the amount. In Recent the round + adds last time's amount in one tap.
    // r = one of the user's own recipes for this food (0.27.0): its name, its numbers, and the amount sheet opens on it
    const row = (f, grams, r) => {
      const nn = r ? r.n : f.n, shown = r ? `${foodName(f)} · ${iso(r.name)}` : foodName(f);
      const hint = r ? '' : recipeHint(f.key); // "2 own recipes"
      const quick = grams ? h('button', { class: 'addq', 'aria-label': t('Add {food}, {amount}', { food: shown, amount: amountText(f, grams) }), onclick: async e => {
        e.stopPropagation();
        if (quick.classList.contains('added')) return; // already added (Undo is in the message)
        quick.classList.add('added');
        const id = await putEntry({ date, meal, foodKey: f.key, name: foodName(f), grams, n: nn, ...(f.perPortion ? { unit: 'portion' } : {}), ...(planning ? { plan: true } : {}), ...(r ? { recipe: { id: r.id, name: r.name } } : {}) }); // a day after today: planned (0.26.0)
        quick.classList.add('added'); quick.textContent = '✓';
        toast(planning ? t('Planned {food} · {amount} for {meal}', { food: shown, amount: amountText(f, grams), meal: tl(meal) }) : t('Added {food} · {amount} to {meal}', { food: shown, amount: amountText(f, grams), meal: tl(meal) }), '', { label: t('Undo'), fn: async () => { await delEntry(id); quick.classList.remove('added'); quick.textContent = '+'; refresh(); } });
        refresh();
      } }, '+') : null;
      return h('div', { class: 'row food-row' },
        h('button', { class: 'row tap grow', onclick: () => amountSheet({ food: f, meal, date, grams, after: close, redraw: draw, recipeId: r ? r.id : grams ? 'g' : undefined }) },
          icon(f),
          h('div', { class: 'grow' }, h('div', { class: 'nm' }, shown),
            h('div', { class: 'muted small' }, grams ? [f.brand, t('{amount} · last time', { amount: amountText(f, grams) })].filter(Boolean).join(' · ')
              : [r ? t('Your recipe') : f.brand || foodAlt(f), pcf(nn), hint].filter(Boolean).join(' · '))),
          grams ? h('b', { class: 'num kc' }, fmt((nn.kcal || 0) * grams / 100), h('small', { class: 'muted' }, ' ' + t('kcal')))
            : h('b', { class: 'num kc' }, fmt(nn.kcal || 0), h('small', { class: 'muted' }, ' ' + (f.perPortion ? t('/portion') : t('/100 g'))))),
        quick);
    };
    const createBtn = () => h('button', { class: 'btn ghost block', onclick: () => foodForm({ start: { name: q.value.trim() } }, f => { draw(); if (f) amountSheet({ food: f, meal, date, after: close, redraw: draw }); }) }, t('+ Create my own food (type from the label)'));
    const tabs = h('div', { class: 'tabs', role: 'tablist' });
    const drawTabs = () => tabs.replaceChildren(...[['recent', t('Recent')], ['mine', t('My foods')], ['persian', t('Persian')], ['browse', t('Browse')]].map(([k, l]) =>
      h('button', { role: 'tab', class: k === tab ? 'on' : '', 'aria-selected': k === tab ? 'true' : 'false', onclick: () => { tab = k; drawTabs(); draw(); } }, l)));
    const draw = () => {
      const pmLeft = (list.querySelector('.pmeals') || {}).scrollLeft || 0; // keep the Persian filter row where it was
      list.replaceChildren();
      const text = q.value.trim();
      tabs.hidden = !!text;
      if (text) {
        const res = searchFoods(text, 60, true);
        const mineR = matchRecipes(text); // 0.27.0: the user's own recipes first ("mom" finds "Ghormeh sabzi · Mom's")
        if (mineR.length) add(list, h('h3', {}, t('My recipes')), mineR.slice(0, 12).map(({ f, r }) => row(f, 0, r)), res.length ? h('h3', {}, t('Foods')) : null);
        add(list, res.map(f => row(f)));
        const shown = new Set(res.map(f => f.key));
        const more = searchFoods(text, res.length < 6 ? 25 : 40).filter(f => !shown.has(f.key));
        const shop = searchShop(text, res.length + more.length < 6 ? 40 : 25);
        if (!res.length && !more.length && !shop.length && !mineR.length) add(list, h('div', { class: 'empty' }, data.shop.length ? t('Nothing found for "{text}". Try another word, scan the barcode, or create it below.', { text }) : t('Nothing found for "{text}" yet. Shop products are still loading: try again in a moment, or scan the barcode.', { text })));
        if (more.length) add(list, h('h3', {}, res.length ? t('More from all {n} foods', { n: fmt(data.foods.length) }) : t('From all foods')), more.map(f => row(f)));
        if (shop.length) add(list, h('h3', {}, t('From the shops · {n} products with barcodes', { n: fmt(data.shop.length) })), shop.map(f => row(f, 0)));
        add(list, createBtn());
        return;
      }
      if (tab === 'recent') {
        add(list, yest[meal].length ? copyBtn(yest[meal], date, meal, 'menu-row', close) : null, quickBtn(), mealRows());
        if (!recents.length) add(list, h('div', { class: 'empty' }, t('Foods you log show up here, ready to add again with one tap.')));
        else add(list, h('button', { class: 'menu-row', onclick: () => { close(); relogSheet(date, meal); } }, t('↻  Log your last meal again')),
          meals.length ? h('h3', {}, t('Foods')) : null,
          recentOrder(recents, meal).map(r => ({ ...r, f: data.foodByKey.get(r.f.key) })).filter(r => r.f).map(r => row(r.f, r.grams, r.rid ? recipeOf(r.f.key, r.rid) : null)), // the CURRENT food (an own food may have been changed or deleted meanwhile)
          h('p', { class: 'muted small center' }, t('The + adds the same amount as last time. Tap a name to change the amount.')));
      } else if (tab === 'mine') {
        const mine = data.foods.filter(f => f.custom), recs = allRecipes();
        add(list, mealRows(), recs.length ? [h('h3', {}, t('My recipes')), recs.map(({ f, r }) => row(f, 0, r))] : null, meals.length || recs.length ? h('h3', {}, t('My foods')) : null);
        add(list, mine.length ? mine.map(f => row(f)) : h('div', { class: 'empty' }, t('Foods you scan or type in from a label are kept here.')), createBtn());
      } else if (tab === 'persian') {
        // meal filters (owner 0.12.3): a dish can be in several; inside a filter the dishes keep their sections
        const MEALS = [['all', t('All')], ['breakfast', t('Breakfast')], ['main', t('Lunch & dinner')], ['side', t('Starters & sides')], ['dessert', t('Desserts')],
          ['snack', t('Snacks & tea time')], ['drink', t('Drinks')], ['festive', t('Delicacies & festive')]];
        const KINDS = [['kebab', t('Kebabs, meat & fish')], ['stew', t('Stews & soups')], ['rice', t('Rice (polo)')], ['side', t('Starters, sides & breakfast')], ['bread', t('Bread')], ['sweet', t('Sweets, snacks & drinks')]];
        const pe = data.everyday.filter(f => f.persian && (pmeal === 'all' || f.meals.includes(pmeal)));
        const chips = h('div', { class: 'chips scroll pmeals', role: 'group', 'aria-label': t('Show Persian dishes for') }, MEALS.map(([k, l]) =>
          h('button', { class: 'chip' + (k === pmeal ? ' on' : ''), 'aria-pressed': k === pmeal ? 'true' : 'false', onclick: () => { pmeal = k; draw(); } }, l)));
        add(list, chips, pe.length ? KINDS.map(([k, title]) => { const fs = pe.filter(f => f.kind === k); return fs.length ? [h('h3', {}, title), fs.map(f => row(f))] : null; })
          : h('div', { class: 'empty' }, data.everyday.some(f => f.persian) ? t('Nothing here yet.') : t('Persian dishes could not be loaded. Check the internet once, then they stay on the phone.')),
          h('p', { class: 'muted small center' }, pmeal === 'festive' ? t('Nowruz, Yalda, weddings and nazri favourites.') : t('Per 100 g as eaten. Tap a dish: it opens on a normal portion, with its sources.')));
        requestAnimationFrame(() => { chips.scrollLeft = pmLeft; });
      } else {
        add(list, h('div', { class: 'chips scroll' }, data.categories.map(c => h('button', { class: 'chip' + (c.key === cat ? ' on' : ''), onclick: () => { cat = c.key; draw(); } }, lang() === 'fa' ? t(c.en) : da ? c.da : c.en))),
          cat === 'takeaway' ? takeawayGroups(data.everyday.filter(f => f.cat === cat)).map(([title, fs]) => [h('h3', {}, title), fs.map(f => row(f))])
            : cat === 'peruvian' ? PU_KINDS().map(([k, title]) => { const fs = data.everyday.filter(f => f.cat === cat && f.kind === k); return fs.length ? [h('h3', {}, title), fs.map(f => row(f))] : null; })
            : data.everyday.filter(f => f.cat === cat).map(f => row(f)),
          h('p', { class: 'muted small center' }, t('These are everyday foods. Search to find any of the {n} foods in the Danish food database.', { n: fmt(data.foods.length) })));
      }
    };
    redrawList = draw;
    q.addEventListener('input', draw);
    const scan = h('button', { class: 'scanbtn', 'aria-label': t('Scan a barcode'), onclick: async () => {
      const f = await scanFood();
      draw();
      if (f) amountSheet({ food: f, meal, date, after: close, redraw: draw });
    }, html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 8v8M10.5 8v8M14 8v8M17 8v8"/></svg><span>' + t('Scan') + '</span>' });
    drawTabs();
    const photo = isFuture(date) ? null : h('button', { class: 'scanbtn ghostish', 'aria-label': t('Photo of your food (AI)'), onclick: () => { close(); import('./ai-food.js').then(m => m.photoFood({ date, meal })); } }, '📷');
    add(b, h('div', { class: 'searchrow' }, q, scan, photo), tabs, list); draw();
    loadShop().then(() => { if (q.value.trim()) draw(); }); // shop products: search them as soon as they are loaded
  }, { full: true });
}

// A logged food's name in the CURRENT language when the app knows the food (own foods keep what was typed)
// quick adds saved with the default name show it in the current language (the name was stored in the language used then)


// "Copy yesterday's lunch (3 foods · 640 kcal)": one tap copies them, with Undo. On an older day it is "the day before" (0.20.1).
function copyBtn(list, date, meal, cls = 'menu-row', after) {
  let busy = false;
  const y = date === today(), vars = { meal: tl(meal) };
  if (date === addDays(today(), 1)) { // planning tomorrow: the day before is today (0.26.0)
    const kc = fmt(Math.round(sumNutrients(list).kcal || 0));
    return h('button', { class: cls, onclick: async () => {
      if (busy) return; busy = true;
      const ids = await copyEntries(list, date, meal);
      after && after();
      undoToast(tn(list.length, 'Planned {n} food from today\'s {meal}', 'Planned {n} foods from today\'s {meal}', vars), ids); refresh();
    } }, tn(list.length, '⧉ Copy today\'s {meal} ({n} food · {kcal} kcal)', '⧉ Copy today\'s {meal} ({n} foods · {kcal} kcal)', { meal: t(meal).toLowerCase(), kcal: kc }));
  }
  return h('button', { class: cls, onclick: async () => {
    if (busy) return; busy = true;
    const ids = await copyEntries(list, date, meal);
    after && after();
    undoToast(y ? tn(list.length, 'Copied {n} food from yesterday to {meal}', 'Copied {n} foods from yesterday to {meal}', vars)
      : tn(list.length, 'Copied {n} food from the day before to {meal}', 'Copied {n} foods from the day before to {meal}', vars), ids); refresh();
  } }, y ? tn(list.length, '⧉ Copy yesterday\'s {meal} ({n} food · {kcal} kcal)', '⧉ Copy yesterday\'s {meal} ({n} foods · {kcal} kcal)', { meal: t(meal).toLowerCase(), kcal: fmt(Math.round(sumNutrients(list).kcal || 0)) })
    : tn(list.length, '⧉ Copy {meal} from the day before ({n} food · {kcal} kcal)', '⧉ Copy {meal} from the day before ({n} foods · {kcal} kcal)', { meal: t(meal).toLowerCase(), kcal: fmt(Math.round(sumNutrients(list).kcal || 0)) }));
}

// "P 8.2 · C 14 · F 1.1"; a missing value is "–" (no data, not zero); all missing (chain items with only kcal) = ''
const pcf = n => ['protein', 'carbs', 'fat'].every(k => n[k] == null) ? '' : t('P {p} · C {c} · F {f}', { p: n.protein == null ? '–' : fmt(n.protein, 1), c: n.carbs == null ? '–' : fmt(n.carbs, 1), f: n.fat == null ? '–' : fmt(n.fat, 1) });

// same numbers? (an entry read back from the database is never the same object as the recipe's)
const sameN = (a, b) => { if (!a || !b) return a === b; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (Math.abs((a[k] ?? -1) - (b[k] ?? -1)) > 1e-6) return false; return true; };

export function amountSheet({ food, entry, meal, date, grams, after, redraw, recipeId }) {
  const f = food || data.foodByKey.get(entry.foodKey) || { en: entry.name, da: entry.name, n: entry.n, group: '', custom: /^c:/.test(entry.foodKey) }; // a deleted own food: no "Data:" line
  // chain items without a published weight are counted in portions (stored as grams = portions × 100)
  const pp = !!(f.perPortion || (entry && entry.unit === 'portion'));
  // 0.27.0 My recipes: "General" (the app's numbers) or one of the user's own recipes for this food. A new entry starts on the
  // version used last time (or the one tapped in the list); an entry keeps the numbers it was logged with until another
  // version is picked.
  const versions = canHaveRecipes(f) && !pp && (!entry || (!entry.unit && !entry.habit));
  const entryVer = entry ? (entry.recipe ? entry.recipe.id : 'g') : null;
  let ver = !versions ? (entryVer || 'g') : entry ? entryVer : recipeId === 'g' ? 'g' : recipeId && recipeOf(f.key, recipeId) ? recipeId : recipeOf(f.key, pickOf(f.key)) ? pickOf(f.key) : 'g';
  const nOfVer = id => (entry && id === entryVer ? entry.n : id === 'g' ? f.n : (recipeOf(f.key, id) || {}).n || f.n);
  const verName = id => (id === 'g' ? '' : (recipeOf(f.key, id) || {}).name || (entry && entry.recipe && entry.recipe.id === id ? entry.recipe.name : ''));
  let per = entry ? entry.n : nOfVer(ver);
  const planning = entry ? !!entry.plan : isFuture(date); // 0.26.0: a planned row, or adding to a day after today
  sheet(entry ? (entry.plan ? t('Planned food') : t('Edit entry')) : t('Amount'), (b, close) => {
    const start = entry ? entry.grams : grams || (f.portion ? f.portion.g : 100);
    const g = numInput(pp ? String(Math.round(start / 100 * 1000) / 1000) : start); // plain number: fmt() is for showing only (⅛ pizza = 0.125)
    // 0.27.1: the keyboard's Done / Enter key adds (the Add button is under the keyboard on most phones)
    g.enterKeyHint = 'done';
    g.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); save(); } });
    // 0.27.1: an entry can move to another meal (+ Add food picks the meal from the clock; fixing it was delete + add again)
    let toMeal = entry ? entry.meal : meal;
    const mealSel = entry && !entry.dish && MEALS.includes(entry.meal) ? h('select', { onchange: e => { toMeal = e.target.value; } }, MEALS.map(m => h('option', { value: m, selected: m === entry.meal }, t(m)))) : null;
    const out = h('div', { class: 'preview five' });
    // 0.20.2: only the chip that matches the amount in the box is highlighted (all of them were "on")
    const chip = (v, label) => h('button', { class: 'chip', 'data-v': v, onclick: () => { g.value = v; upd(); } }, label);
    const upd = () => {
      const cur = pp ? num(g.value) : numK(g.value);
      let lit = false; // only ONE chip is "on", even when two give the same amount ("1 piece (100 g)" and "100 g")
      for (const c of b.querySelectorAll('.chip[data-v]')) { const on = !lit && Math.abs(Number(c.dataset.v) - cur) < 1e-9; c.classList.toggle('on', on); lit ||= on; }
      const k = Math.max(0, cur) / (pp ? 1 : 100);
      out.replaceChildren(...[['kcal', t('kcal'), ''], ['protein', t('Protein'), t('g')], ['carbs', t('Carbs'), t('g')], ['fat', t('Fat'), t('g')], ['fibre', t('Fibre'), t('g')]].map(([key, label, u]) => h('div', {}, h('b', {}, per[key] == null ? '–' : fmt(per[key] * k, key === 'kcal' ? 0 : 1) + u), h('span', {}, label))));
    };
    g.addEventListener('input', upd);
    let busy = false; // a quick double tap must not log the food twice
    const save = async () => {
      if (busy) return;
      const v = pp ? num(g.value) : numK(g.value); // grams: "1,200" / "1.200" = 1200 g, not 1.2
      const typo = !/^\s*\d+([.,' ]\d+)*\s*$/.test(normDigits(g.value)); // 0.20.2: "12abc" / "1e3" were taken as 12 / 1000 g
      // 0.23.0: down to 0.1 portion (one slice of a whole Domino's pizza is ⅛)
      if (typo || (pp ? !(v >= 0.1 && v <= 20) : !(v >= 1 && v <= 5000))) return toast(pp ? t('Enter between 0.1 and 20 portions.') : t('Enter an amount between 1 and 5000 g.'), 'warn');
      const grams = pp ? Math.round(v * 1000) / 10 : v; // ⅛ portion = 12.5 (grams = portions × 100)
      busy = true;
      const rec = ver !== 'g' ? { recipe: { id: ver, name: verName(ver) } } : {}; // also when the food can't show versions: the entry keeps its recipe
      if (entry) { const { recipe, ...rest } = entry; await saveEntry({ ...rest, grams, n: per, ...rec, meal: toMeal }); }
      else await putEntry({ date, meal, foodKey: f.key, name: foodName(f), grams, n: per, ...(pp ? { unit: 'portion' } : {}), ...(planning ? { plan: true } : {}), ...rec });
      if (versions) await setPick(f.key, ver); // the next time this food opens on the same version
      close(); after && after(); if (!entry) toast(planning ? t('Planned for {meal}, {day}', { meal: tl(meal), day: dayInText(date) }) : t('Added to {meal}', { meal: tl(meal) })); refresh();
    };
    const nameEl = h('div', { class: 'nm' }), kcEl = h('div', { class: 'muted small' }), srcEl = h('div', { class: 'muted small' });
    // 0.22.0: fibre / vitamins the label or database lacks are borrowed from a similar food: say so, and from which
    const estEl = f.est && f.est.length && data.foodByKey.get(f.likeKey) ? h('div', { class: 'muted small' }, (f.est.includes('fibre') ? t('Fibre, vitamins & minerals estimated from a similar food: {food}.', { food: foodName(data.foodByKey.get(f.likeKey)) }) : t('Vitamins & minerals estimated from a similar food: {food}.', { food: foodName(data.foodByKey.get(f.likeKey)) }))) : null;
    const srcBtn = (f.persian || f.chain || f.cuisine) && f.sources.length ? h('button', { class: 'link', onclick: () => sourcesSheet(f) }, t('Where these numbers come from ›')) : null;
    const verBox = h('div', { class: 'versions-box' }), recChips = h('span', { class: 'rc-chips' }), packChips = h('span', { class: 'rc-chips' });
    let lock = 0; // a double tap on a version must not also hit "+ Add recipe" when the row is redrawn
    const head = () => {
      const r = ver === 'g' ? null : recipeOf(f.key, ver);
      nameEl.textContent = entry && ver === entryVer ? entryName(entry) : ver === 'g' ? foodName(f) : `${foodName(f)} · ${iso(verName(ver))}`;
      kcEl.textContent = pp ? t('{n} kcal per portion', { n: fmt(per.kcal || 0) }) : t('{n} kcal per 100 g', { n: fmt(per.kcal || 0) });
      srcEl.textContent = ver === 'g' ? (f.n ? t('Data: {source}', { source: fridaName(f) }) : '') : t('Data: your own recipe');
      const show = (el, on) => { if (el) el.style.display = on ? '' : 'none'; }; // .link sets display, so [hidden] alone did not hide it
      show(srcEl, !!srcEl.textContent); show(estEl, ver === 'g'); show(srcBtn, ver === 'g');
      if (!versions) return;
      const vs = [['g', t('General|recipe')], ...recipesOf(f.key).map(x => [x.id, x.name])];
      if (entryVer && entryVer !== 'g' && !vs.some(([id]) => id === entryVer)) vs.push([entryVer, verName(entryVer)]); // a recipe deleted since: the entry still shows it
      const pick = id => { if (Date.now() < lock) return; lock = Date.now() + 350; ver = id; per = nOfVer(id); head(); upd(); };
      verBox.replaceChildren(...[
        h('h3', { class: 'ver-h' }, t('Which recipe?')),
        h('div', { class: 'chips ver-chips', role: 'group', 'aria-label': t('Which recipe?') },
          vs.map(([id, label]) => h('button', { class: 'chip' + (id === ver ? ' on' : ''), 'aria-pressed': id === ver ? 'true' : 'false', 'data-ver': id, onclick: () => pick(id) }, id === 'g' ? label : iso(label))),
          h('button', { class: 'chip add-rc', onclick: () => { if (Date.now() < lock) return; recipeEditor(f, null, rec => { if (rec) { ver = rec.id; per = rec.n; } head(); upd(); redraw && redraw(); refresh(); }); } }, t('+ Add recipe'))),
        r ? h('div', { class: 'rc-info' },
          h('span', { class: 'muted small' }, tn(r.items.length, 'Your recipe: {n} ingredient · {g} g when ready', 'Your recipe: {n} ingredients · {g} g when ready', { g: fmt(r.cooked) })
            + (r.est && r.est.includes('fibre') ? ' · ' + t('fibre and some vitamins borrowed from the general {food}', { food: foodName(f) }) : r.est && r.est.length ? ' · ' + t('some vitamins borrowed from the general {food}', { food: foodName(f) }) : '')),
          entry && ver === entryVer && !sameN(entry.n, r.n) ? h('span', { class: 'muted small' }, ' ' + t('(this entry keeps the numbers it was logged with)')) : null,
          h('button', { class: 'link', onclick: () => recipeEditor(f, r, rec => { if (rec) { per = rec.n; if (entry && ver === entryVer) entry = { ...entry, n: rec.n, recipe: { id: rec.id, name: rec.name } }; } else if (entry && r.id === entryVer) { per = entry.n; } /* deleted from an entry: the entry keeps its numbers */ else { ver = 'g'; per = nOfVer('g'); } head(); upd(); redraw && redraw(); refresh(); }) }, t('Edit recipe ›')))
          : ver !== 'g' ? h('p', { class: 'muted small' }, t('This recipe was deleted. The entry keeps its numbers.')) : null,
      ].filter(Boolean));
      // ½ / whole recipe chips follow the chosen recipe
      packChips.style.display = r && r.cooked && f.recipe ? 'none' : ''; // a Tools recipe-builder food has its own ½ / whole chips: not both
      recChips.replaceChildren(...(r && r.cooked ? [[0.5, t('½ recipe')], [1, t('Whole recipe')]].filter(([k]) => Math.round(r.cooked * k) <= 5000).map(([k, label]) => chip(Math.round(r.cooked * k), t('{label} ({n} g)', { label, n: fmt(Math.round(r.cooked * k)) }))) : []));
    };
    add(b, 
      h('div', { class: 'row' }, icon(f), h('div', { class: 'grow' }, nameEl, kcEl, srcEl, estEl, srcBtn,
        // shop products come from volunteers: if the label says something else, save a corrected copy (found first next time)
        f.shop && !entry ? h('button', { class: 'link small', onclick: () => { close(); const back = row => { redraw && redraw(); if (row) amountSheet({ food: row, meal, date, after, redraw }); }; const mine = findByBarcode(f.barcode); if (mine) return editOwnFood(mine, back); /* already corrected once: change that copy */ foodForm({ start: { name: f.en, brand: f.brand, per100g: { ...(f.label || f.n) }, pack: f.pack, portion: f.portion, like: f.likeKey || (f.like ? 'f:' + f.like : '') }, barcode: f.barcode, note: t('Fix any number that differs from the label (per 100 g), then save. Next time this barcode is scanned, your version is used.') }, back); } }, t('Numbers wrong? Save my own copy ›')) : null)),
      versions ? verBox : null,
      field(pp ? t('Amount (portions)') : t('Amount (grams)'), g),
      mealSel ? field(t('Meal'), mealSel) : null,
      pp ? h('div', { class: 'chips' }, (/pizza/i.test((f.portion && f.portion.en) || '') ? (/small/i.test(f.portion.en) ? [[0.167, t('1 slice (⅙)')], [0.333, t('2 slices (⅓)')]] : [[0.125, t('1 slice (⅛)')], [0.25, t('2 slices (¼)')]]).concat([[0.5, t('½ pizza')], [1, t('1 pizza')]]) // a whole pizza: small 6 slices, medium 8
        : [[0.5, t('½ portion')], [1, portionText(f.portion) || t('1 portion')], [1.5, t('1½ portions')], [2, t('2 portions')], [3, t('3 portions')]]).map(([v, l]) => chip(v, l))) :
      h('div', { class: 'chips' }, f.portion && f.portion.g ? chip(f.portion.g, portionLabel(f)) : null, recChips,
        f.pack ? add(packChips, (f.recipe ? [[0.5, t('½ recipe')], [1, t('Whole recipe')]] : [[0.5, t('½ package')], [1, t('1 package')]]).map(([k, label]) => chip(Math.round(f.pack * k), t('{label} ({n} g)', { label, n: fmt(f.pack * k) })))) : null,
        [50, 100, 150, 200, 250, 500].map(v => chip(v, t('{n} g', { n: v })))),
      out,
      f.custom && !entry ? h('button', { class: 'link', onclick: () => { close(); editOwnFood(f, row => { redraw && redraw(); if (row) amountSheet({ food: row, meal, date, grams: numK(g.value), after, redraw }); }); } }, t('Edit this food (name, icon, numbers, barcode) ›')) : null,
      h('div', { class: 'row gap' },
        entry ? h('button', { class: 'btn danger', onclick: async () => { const vars = { name: entryName(entry) || foodName(f), amount: amountText(entry.unit === 'portion' ? entry : f, entry.grams) }; if (!await confirmBox(entry.plan ? t('Remove {name} ({amount}) from the plan?', vars) : t('Remove {name} ({amount}) from your diary?', vars), t('Remove'))) return; await delEntry(entry.id); close(); toast(entry.plan ? t('Removed from the plan') : t('Removed from your diary')); refresh(); } }, t('Delete')) : null,
        h('button', { class: 'btn primary grow', onclick: save }, entry ? t('Save') : planning ? t('Plan it') : t('Add'))));
    head(); upd();
    setTimeout(() => { g.focus(); g.select(); }, 250);
  });
}

async function microSheet(food, date, { dish } = {}) {
  // food + the supplements ticked off that day (Vitamins = one Spektro capsule per tick, app or widget);
  // for one dish (photo meal) only that dish's foods, no supplements
  const pills = dish ? { n: {}, extra: [], taken: [] } : await pillsOn(date), tot = { ...food };
  for (const [k, v] of Object.entries(pills.n)) tot[k] = (tot[k] || 0) + v;
  const line = (label, v, unit, ref, cls = 'ok') => h('div', { class: 'micro' },
    h('div', { class: 'mrow' }, h('span', {}, label), h('b', { class: 'num' }, `${fmt(v, v < 10 ? 1 : 0)} ${unit}` + (ref ? ` · ${fmt(v / ref * 100)}%` : ''))),
    ref ? bar(v, ref, cls) : null);
  const vitHb = dish ? null : activeHabits().find(x => x.id === 'vitamins' && pillOf(x)), vit = vitHb ? await pillOnDay(vitHb, date) : null; // the product of that day
  const sw = dish ? null : await daySweat(date), saltRef = sw ? sw.saltLimit : 6; // 0.28.0: sweaty days allow more salt
  sheet(t('Vitamins & minerals'), b => {
    add(b, h('p', { class: 'muted' }, dish ? t('What "{name}" gives you, compared with the EU daily reference for adults. Foods with no data for a nutrient count as zero.', { name: dish }) : t('Totals for this day compared with the EU daily reference for adults. Foods with no data for a nutrient count as zero, so real intake can be higher.')),
      pills.taken.length ? h('p', { class: 'pill-note' }, t('💊 Includes {list}.', { list: pills.taken.map(p => `${p.count > 1 ? fmt(p.count) + ' × ' : ''}${p.name} (${p.dose})`).join(sep()) }))
        : vit ? h('p', { class: 'muted small' }, date === today() ? t('{name} not ticked off today yet. Tick Vitamins and it is added here.', { name: iso(vit.name) }) : t('{name} not ticked off this day yet. Tick Vitamins and it is added here.', { name: iso(vit.name) })) : null,
      MICROS.map(([k, label, ref]) => [line(t(label), tot[k] || 0, (data.units[k] || 'g').split(' ')[0], k === 'fibre' ? settings.fibre || DEFAULTS.fibre || 30 : k === 'salt' ? saltRef : ref, k === 'salt' ? 'f' : 'ok'), // fibre % of the user's goal, as in the Food summary
        k === 'salt' && sw && saltRef > 6 ? h('button', { class: 'link small sweat-link', onclick: () => sweatSheet(date) }, t('Salt limit {limit} g that day: 6 g + {extra} g for sweat ›', { limit: fmt(saltRef, 1), extra: fmt(sw.salt.extra, 1) })) : null]),
      pills.extra.length ? [h('h3', {}, t('Only from your supplements')), pills.extra.map(([label, v, unit, ref]) => line(label, v, unit, ref))] : null);
  }, { full: true });
}
