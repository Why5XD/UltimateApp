// Food screen: daily calorie + macro tracking, food search, vitamins and minerals.
import { h, add, db, fmt, num, today, addDays, niceDate, settings, sumNutrients, entryNutrients } from './core.js';
import { data, searchFoods, searchShop, loadShop, foodName, foodAlt, fridaName, portionLabel, foodIconUrl, amountText, findByBarcode } from './data.js';
import { sheet, bar, field, numInput, toast, header, ring, confirmBox } from './ui.js';
import { refresh, state, openSettings } from './app.js';
import { scanFood, foodForm, editOwnFood } from './scan.js';
import { dayBonus, loadSportIcons, sportIcon, activityLabel } from './activity.js';
import { habitsCard, pillsOn, pillOf, activeHabits } from './habits.js';
import { quickAddSheet, mealOn, copyEntries, undoToast, savedMeals, saveMealSheet, savedMealRow } from './meals.js';

const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
// EU reference daily intakes for adults
const MICROS = [
  ['fibre', 'Fibre', 25], ['sugar', 'Sugars', 0], ['satFat', 'Saturated fat', 0], ['salt', 'Salt', 6],
  ['vitA', 'Vitamin A', 800], ['vitD', 'Vitamin D', 5], ['vitE', 'Vitamin E', 12], ['vitK', 'Vitamin K', 75], ['vitC', 'Vitamin C', 80],
  ['vitB1', 'Thiamin (B1)', 1.1], ['vitB2', 'Riboflavin (B2)', 1.4], ['niacin', 'Niacin (B3)', 16], ['vitB6', 'Vitamin B6', 1.4], ['folate', 'Folate', 200], ['vitB12', 'Vitamin B12', 2.5],
  ['calcium', 'Calcium', 800], ['iron', 'Iron', 14], ['magnesium', 'Magnesium', 375], ['zinc', 'Zinc', 10], ['potassium', 'Potassium', 2000], ['phosphorus', 'Phosphorus', 700], ['selenium', 'Selenium', 55], ['iodine', 'Iodine', 150],
];
const icon = f => { const u = f && foodIconUrl(f); return u ? h('img', { class: 'px', src: u, alt: '' }) : h('span', { class: 'px ph' }); };

// The meal that fits the time of day, so "Add food" usually needs no meal choice.
const mealNow = () => { const m = new Date().getHours() * 60 + new Date().getMinutes(); return m < 630 ? 'Breakfast' : m < 900 ? 'Lunch' : m < 1260 ? 'Dinner' : 'Snacks'; };

export async function foodView(root) {
  const date = state.foodDate;
  const entries = await db.by('foodLog', 'date', date);
  const tot = sumNutrients(entries);
  await loadSportIcons();
  const act = await dayBonus(date);
  const goal = settings.kcal + act.bonus; // activities and gym workouts earn half of what they burn
  const left = goal - (tot.kcal || 0);
  const startMeal = date === today() ? mealNow() : 'Breakfast';
  const habits = await habitsCard(date); // water & supplements (null when none are switched on)
  const pills = await pillsOn(date); // supplements ticked off this day (counted in Vitamins & minerals)
  const yest = Object.fromEntries(await Promise.all(MEALS.map(async m => [m, await mealOn(addDays(date, -1), m)]))); // for "Copy yesterday's"

  add(root,
    h('div', { class: 'daybar' },
      h('button', { class: 'daynav', 'aria-label': 'Previous day', onclick: () => { state.foodDate = addDays(date, -1); refresh(); } }, '‹'),
      h('button', { class: 'daylabel', 'aria-label': date === today() ? 'Today' : 'Back to today', onclick: () => { state.foodDate = today(); refresh(); } }, niceDate(date)),
      h('button', { class: 'daynav', 'aria-label': 'Next day', onclick: () => { state.foodDate = addDays(date, 1); refresh(); } }, '›')),
    header('Food', null, { gear: openSettings }),
    h('section', { class: 'card summary-card' },
      h('div', { class: 'summary' },
        ring((tot.kcal || 0) / goal, fmt(Math.abs(left)), left >= 0 ? 'kcal left' : 'kcal over'),
        h('div', { class: 'grow macros' },
          [['protein', 'Protein', 'p'], ['carbs', 'Carbs', 'c'], ['fat', 'Fat', 'f']].map(([k, label, cls]) => [
            h('div', { class: 'mr' }, h('span', {}, label), h('b', { class: 'num' }, `${fmt(tot[k] || 0)} / ${settings[k]} g`)),
            bar(tot[k] || 0, settings[k], cls)]))),
      h('div', { class: 'kcal-line' },
        h('span', {}, 'Eaten ', h('b', { class: 'num' }, fmt(tot.kcal || 0))),
        act.bonus ? h('button', { class: 'earned', onclick: () => earnedSheet(act, date) }, '🔥 Earned ', h('b', { class: 'num' }, '+' + fmt(act.bonus))) : null,
        h('span', {}, 'Goal ', h('b', { class: 'num' }, fmt(goal)))),
      h('div', { class: 'row gap' },
        h('button', { class: 'btn primary grow', onclick: () => searchSheet(startMeal, date) }, '+ Add food'),
        h('button', { class: 'btn ghost', 'aria-label': 'Scan a barcode', onclick: async () => { const f = await scanFood(); if (f) amountSheet({ food: f, meal: startMeal, date }); refresh(); } }, 'Scan')),
      h('button', { class: 'link small', onclick: () => microSheet(tot, date) }, pills.taken.length ? `Vitamins & minerals · incl. ${pills.taken.map(t => t.name.replace(/^Solaray /, '')).join(', ')} ›` : 'Vitamins & minerals ›')),
    habits,
    MEALS.map(meal => {
      const list = entries.filter(e => e.meal === meal);
      const kc = sumNutrients(list).kcal || 0;
      return h('section', { class: 'card meal' },
        h('div', { class: 'lbl' }, h('span', {}, meal), h('small', { class: 'num' }, list.length ? `${fmt(kc)} kcal` : ''),
          h('button', { class: 'round add-meal', 'aria-label': `Add food to ${meal}`, onclick: () => searchSheet(meal, date) }, '+')),
        list.length ? list.map(e => {
          const n = entryNutrients(e);
          return h('button', { class: 'row tap', onclick: () => (e.unit === 'quick' ? quickAddSheet({ entry: e }) : amountSheet({ entry: e })) },
            icon(data.foodByKey.get(e.foodKey) || { en: e.name, group: '' }),
            h('div', { class: 'grow' }, h('div', { class: 'nm' }, e.name), h('div', { class: 'muted small' }, [amountText(e, e.grams), n.protein == null ? '' : `protein ${fmt(n.protein)} g`].filter(Boolean).join(' · '))),
            h('b', { class: 'num kc' }, fmt(n.kcal || 0), h('small', { class: 'muted' }, ' kcal')));
        }) : h('p', { class: 'muted small empty-meal' }, 'Nothing yet'),
        // one tap: the same as yesterday (empty meal), or keep this meal for later (saved meals in Add food)
        !list.length && yest[meal].length ? copyBtn(yest[meal], date, meal, 'link small') : null,
        list.length > 1 ? h('button', { class: 'link small', onclick: () => saveMealSheet(list, meal) }, '★ Save as my meal') : null);
    }));
}

// What earned the extra calories today (activities + gym workouts).
function earnedSheet(act, date) {
  sheet('Calories earned', b => add(b,
    h('p', { class: 'muted' }, 'Half of what you burned is added to your food budget. Burn estimates tend to run high, so this keeps you on the safe side.'),
    act.list.map(a => h('div', { class: 'row' }, sportIcon(a.sport), h('div', { class: 'grow' }, h('div', { class: 'nm' }, activityLabel(a)), h('div', { class: 'muted small' }, `${fmt(a.kcal)} kcal burned`)), h('b', { class: 'num kc' }, '+' + fmt(a.bonus)))),
    act.gym.map(w => h('div', { class: 'row' }, sportIcon('gym'), h('div', { class: 'grow' }, h('div', { class: 'nm' }, w.name), h('div', { class: 'muted small' }, `${fmt(w.kcal)} kcal burned (low estimate)`)), h('b', { class: 'num kc' }, '+' + fmt(w.bonus)))),
    h('div', { class: 'row' }, h('div', { class: 'grow nm' }, `Total for ${niceDate(date).toLowerCase()}`), h('b', { class: 'num kc' }, '+' + fmt(act.bonus)))));
}

// Widget button "+ Food".
export function openAddFood() { searchSheet(mealNow(), today()); }

// Scan a barcode straight from a widget / shortcut.
export async function openScan() {
  const meal = mealNow(), date = today();
  const f = await scanFood();
  if (f) amountSheet({ food: f, meal, date });
}

// Persian dishes: the sources behind the numbers (owner wanted good sources, not guesses).
function sourcesSheet(f) {
  sheet('Sources', b => add(b, h('h2', {}, foodName(f)),
    h('p', { class: 'muted' }, `${fmt(f.n.kcal)} kcal · protein ${fmt(f.n.protein || 0, 1)} g · carbs ${fmt(f.n.carbs || 0, 1)} g · fat ${fmt(f.n.fat || 0, 1)} g per 100 g. A normal portion (${settings.lang === 'da' ? f.portion.da : f.portion.en}) is about ${fmt(f.portion.g)} g.`),
    f.note ? h('p', {}, f.note) : null,
    f.microNote ? h('p', { class: 'muted small' }, 'Vitamins & minerals: ' + f.microNote) : null,
    h('ul', { class: 'steps' }, f.sources.map(u => h('li', {}, h('a', { href: u, target: '_blank', rel: 'noopener' }, u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 70)))))));
}

// Widget button "Last meal": log the most recently logged meal again, today.
export async function relogSheet(date = today(), startMeal = mealNow()) {
  const all = (await db.all('foodLog')).sort((a, b) => b.id - a.id);
  if (!all.length) return toast('Nothing logged yet. Add some food first.', 'warn');
  const lastMeal = all.filter(e => e.date === all[0].date && e.meal === all[0].meal).reverse();
  let meal = startMeal;
  sheet('Log again', (b, close) => {
    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Meal' });
    const btn = h('button', { class: 'btn primary block' });
    const draw = () => { seg.replaceChildren(...MEALS.map(m => h('button', { class: m === meal ? 'on' : '', 'aria-pressed': m === meal ? 'true' : 'false', onclick: () => { meal = m; draw(); } }, m))); btn.textContent = `Add all to ${meal}`; };
    draw();
    btn.onclick = async () => {
      if (btn.disabled) return; btn.disabled = true; // double tap = once
      for (const e of lastMeal) await db.put('foodLog', { date, meal, foodKey: e.foodKey, name: e.name, grams: e.grams, n: e.n, ...(e.unit ? { unit: e.unit } : {}) });
      close(); toast(`Added ${lastMeal.length} food${lastMeal.length === 1 ? '' : 's'} to ${meal}`); state.foodDate = date; refresh();
    };
    const kc = Math.round(sumNutrients(lastMeal).kcal || 0);
    add(b, h('p', { class: 'muted' }, `${all[0].meal}, ${niceDate(all[0].date).toLowerCase()} · ${fmt(kc)} kcal`),
      lastMeal.map(e => h('div', { class: 'row' }, icon(data.foodByKey.get(e.foodKey) || { en: e.name, group: '' }),
        h('div', { class: 'grow' }, h('div', { class: 'nm' }, e.name), h('div', { class: 'muted small' }, amountText(e, e.grams))),
        h('b', { class: 'num kc' }, fmt(entryNutrients(e).kcal || 0)))),
      h('h3', {}, 'Add to'), seg, btn);
  });
}

async function recentFoods() {
  await loadShop(); // recent shop products (barcode foods) need their data
  const all = await db.all('foodLog');
  const seen = new Map();
  for (const e of all.sort((a, b) => b.id - a.id)) { if (!seen.has(e.foodKey) && data.foodByKey.has(e.foodKey)) seen.set(e.foodKey, e.grams); if (seen.size >= 15) break; }
  return [...seen].map(([k, grams]) => ({ f: data.foodByKey.get(k), grams }));
}

function searchSheet(meal, date) {
  const da = settings.lang === 'da';
  let redrawList = null; // the list below shows "Copy yesterday's <meal>": redraw when the meal changes
  const mealSel = h('select', { class: 'meal-select', 'aria-label': 'Meal', onchange: e => { meal = e.target.value; redrawList && redrawList(); } }, MEALS.map(m => h('option', { value: m, selected: m === meal }, m)));
  sheet(h('span', { class: 'addto' }, 'Add to ', mealSel), async (b, close) => {
    let tab = 'recent', cat = data.categories[0] ? data.categories[0].key : '', pmeal = 'all';
    const yest = Object.fromEntries(await Promise.all(MEALS.map(async m => [m, await mealOn(addDays(date, -1), m)])));
    let meals = await savedMeals();
    const reloadMeals = async () => { meals = await savedMeals(); draw(); };
    const mealRows = () => meals.length ? [h('h3', {}, 'My meals'), meals.map(m => savedMealRow(m, () => date, () => meal, reloadMeals))] : null;
    const quickBtn = () => h('button', { class: 'menu-row', onclick: () => { close(); quickAddSheet({ date, meal }); } }, '⚡  Quick add calories');
    const q = h('input', { type: 'search', placeholder: 'Search food (English or Danish)', autocomplete: 'off' });
    const list = h('div', { class: 'results' });
    const recents = await recentFoods();
    const kcalFor = (f, g) => fmt((f.n.kcal || 0) * g / 100);
    // A food row: tap = choose the amount. In Recent the round + adds last time's amount in one tap.
    const row = (f, grams) => {
      const quick = grams ? h('button', { class: 'addq', 'aria-label': `Add ${foodName(f)}, ${amountText(f, grams)}`, onclick: async e => {
        e.stopPropagation();
        if (quick.classList.contains('added')) return; // already added (Undo is in the message)
        quick.classList.add('added');
        const id = await db.put('foodLog', { date, meal, foodKey: f.key, name: foodName(f), grams, n: f.n, ...(f.perPortion ? { unit: 'portion' } : {}) });
        quick.classList.add('added'); quick.textContent = '✓';
        toast(`Added ${foodName(f)} · ${amountText(f, grams)} to ${meal}`, '', { label: 'Undo', fn: async () => { await db.del('foodLog', id); quick.classList.remove('added'); quick.textContent = '+'; refresh(); } });
        refresh();
      } }, '+') : null;
      return h('div', { class: 'row food-row' },
        h('button', { class: 'row tap grow', onclick: () => amountSheet({ food: f, meal, date, grams, after: close, redraw: draw }) },
          icon(f),
          h('div', { class: 'grow' }, h('div', { class: 'nm' }, foodName(f)),
            h('div', { class: 'muted small' }, grams ? [f.brand, `${amountText(f, grams)} · last time`].filter(Boolean).join(' · ')
              : [f.brand || foodAlt(f), pcf(f.n)].filter(Boolean).join(' · '))),
          grams ? h('b', { class: 'num kc' }, kcalFor(f, grams), h('small', { class: 'muted' }, ' kcal'))
            : h('b', { class: 'num kc' }, fmt(f.n.kcal || 0), h('small', { class: 'muted' }, f.perPortion ? ' /portion' : ' /100 g'))),
        quick);
    };
    const createBtn = () => h('button', { class: 'add', onclick: () => foodForm({ start: { name: q.value.trim() } }, f => { draw(); if (f) amountSheet({ food: f, meal, date, after: close, redraw: draw }); }) }, '+ Create my own food (type from the label)');
    const tabs = h('div', { class: 'tabs', role: 'tablist' });
    const drawTabs = () => tabs.replaceChildren(...[['recent', 'Recent'], ['mine', 'My foods'], ['persian', 'Persian'], ['browse', 'Browse']].map(([k, l]) =>
      h('button', { role: 'tab', class: k === tab ? 'on' : '', 'aria-selected': k === tab ? 'true' : 'false', onclick: () => { tab = k; drawTabs(); draw(); } }, l)));
    const draw = () => {
      const pmLeft = (list.querySelector('.pmeals') || {}).scrollLeft || 0; // keep the Persian filter row where it was
      list.replaceChildren();
      const text = q.value.trim();
      tabs.hidden = !!text;
      if (text) {
        const res = searchFoods(text, 60, true);
        add(list, res.map(f => row(f)));
        const shown = new Set(res.map(f => f.key));
        const more = searchFoods(text, res.length < 6 ? 25 : 40).filter(f => !shown.has(f.key));
        const shop = searchShop(text, res.length + more.length < 6 ? 40 : 25);
        if (!res.length && !more.length && !shop.length) add(list, h('div', { class: 'empty' }, data.shop.length ? `Nothing found for "${text}". Try another word, scan the barcode, or create it below.` : `Nothing found for "${text}" yet. Shop products are still loading: try again in a moment, or scan the barcode.`));
        if (more.length) add(list, h('h3', {}, res.length ? `More from all ${fmt(data.foods.length)} foods` : 'From all foods'), more.map(f => row(f)));
        if (shop.length) add(list, h('h3', {}, `From the shops · ${fmt(data.shop.length)} products with barcodes`), shop.map(f => row(f, 0)));
        add(list, createBtn());
        return;
      }
      if (tab === 'recent') {
        add(list, yest[meal].length ? copyBtn(yest[meal], date, meal, 'menu-row', close) : null, quickBtn(), mealRows());
        if (!recents.length) add(list, h('div', { class: 'empty' }, 'Foods you log show up here, ready to add again with one tap.'));
        else add(list, h('button', { class: 'menu-row', onclick: () => { close(); relogSheet(date, meal); } }, '↻  Log your last meal again'),
          meals.length ? h('h3', {}, 'Foods') : null,
          recents.map(r => row(r.f, r.grams)),
          h('p', { class: 'muted small center' }, 'The + adds the same amount as last time. Tap a name to change the amount.'));
      } else if (tab === 'mine') {
        const mine = data.foods.filter(f => f.custom);
        add(list, mealRows(), meals.length ? h('h3', {}, 'My foods') : null);
        add(list, mine.length ? mine.map(f => row(f)) : h('div', { class: 'empty' }, 'Foods you scan or type in from a label are kept here.'), createBtn());
      } else if (tab === 'persian') {
        // meal filters (owner 0.12.3): a dish can be in several; inside a filter the dishes keep their sections
        const MEALS = [['all', 'All'], ['breakfast', 'Breakfast'], ['main', 'Lunch & dinner'], ['side', 'Starters & sides'], ['dessert', 'Desserts'],
          ['snack', 'Snacks & tea time'], ['drink', 'Drinks'], ['festive', 'Delicacies & festive']];
        const KINDS = [['kebab', 'Kebabs, meat & fish'], ['stew', 'Stews & soups'], ['rice', 'Rice (polo)'], ['side', 'Starters, sides & breakfast'], ['bread', 'Bread'], ['sweet', 'Sweets, snacks & drinks']];
        const pe = data.everyday.filter(f => f.persian && (pmeal === 'all' || f.meals.includes(pmeal)));
        const chips = h('div', { class: 'chips scroll pmeals', role: 'group', 'aria-label': 'Show Persian dishes for' }, MEALS.map(([k, l]) =>
          h('button', { class: 'chip' + (k === pmeal ? ' on' : ''), 'aria-pressed': k === pmeal ? 'true' : 'false', onclick: () => { pmeal = k; draw(); } }, l)));
        add(list, chips, pe.length ? KINDS.map(([k, title]) => { const fs = pe.filter(f => f.kind === k); return fs.length ? [h('h3', {}, title), fs.map(f => row(f))] : null; })
          : h('div', { class: 'empty' }, data.everyday.some(f => f.persian) ? 'Nothing here yet.' : 'Persian dishes could not be loaded. Check the internet once, then they stay on the phone.'),
          h('p', { class: 'muted small center' }, pmeal === 'festive' ? 'Nowruz, Yalda, weddings and nazri favourites.' : 'Per 100 g as eaten. Tap a dish: it opens on a normal portion, with its sources.'));
        requestAnimationFrame(() => { chips.scrollLeft = pmLeft; });
      } else {
        add(list, h('div', { class: 'chips scroll' }, data.categories.map(c => h('button', { class: 'chip' + (c.key === cat ? ' on' : ''), onclick: () => { cat = c.key; draw(); } }, da ? c.da : c.en))),
          data.everyday.filter(f => f.cat === cat).map(f => row(f)),
          h('p', { class: 'muted small center' }, `These are everyday foods. Search to find any of the ${fmt(data.foods.length)} foods in the Danish food database.`));
      }
    };
    redrawList = draw;
    q.addEventListener('input', draw);
    const scan = h('button', { class: 'scanbtn', 'aria-label': 'Scan a barcode', onclick: async () => {
      const f = await scanFood();
      draw();
      if (f) amountSheet({ food: f, meal, date, after: close, redraw: draw });
    }, html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 8v8M10.5 8v8M14 8v8M17 8v8"/></svg><span>Scan</span>' });
    drawTabs();
    add(b, h('div', { class: 'searchrow' }, q, scan), tabs, list); draw();
    loadShop().then(() => { if (q.value.trim()) draw(); }); // shop products: search them as soon as they are loaded
  }, { full: true });
}

// "Copy yesterday's lunch (3 foods · 640 kcal)": one tap copies them, with Undo
function copyBtn(list, date, meal, cls = 'menu-row', after) {
  let busy = false;
  return h('button', { class: cls, onclick: async () => {
    if (busy) return; busy = true;
    const ids = await copyEntries(list, date, meal);
    after && after(); undoToast(`Copied ${list.length} food${list.length === 1 ? '' : 's'} from yesterday to ${meal}`, ids); refresh();
  } }, `⧉ Copy yesterday's ${meal.toLowerCase()} (${list.length} food${list.length === 1 ? '' : 's'} · ${fmt(Math.round(sumNutrients(list).kcal || 0))} kcal)`);
}

// "P 8.2 · C 14 · F 1.1"; a missing value is "–" (no data, not zero); all missing (chain items with only kcal) = ''
const pcf = n => ['protein', 'carbs', 'fat'].every(k => n[k] == null) ? '' : `P ${n.protein == null ? '–' : fmt(n.protein, 1)} · C ${n.carbs == null ? '–' : fmt(n.carbs, 1)} · F ${n.fat == null ? '–' : fmt(n.fat, 1)}`;

function amountSheet({ food, entry, meal, date, grams, after, redraw }) {
  const f = food || data.foodByKey.get(entry.foodKey) || { en: entry.name, da: entry.name, n: entry.n, group: '' };
  const per = entry ? entry.n : f.n;
  // chain items without a published weight are counted in portions (stored as grams = portions × 100)
  const pp = !!(f.perPortion || (entry && entry.unit === 'portion'));
  sheet(entry ? 'Edit entry' : 'Amount', (b, close) => {
    const start = entry ? entry.grams : grams || (f.portion ? f.portion.g : 100);
    const g = numInput(pp ? fmt(start / 100, 2) : start);
    const out = h('div', { class: 'preview' });
    const upd = () => {
      const k = Math.max(0, num(g.value)) / (pp ? 1 : 100);
      out.replaceChildren(...[['kcal', 'kcal', ''], ['protein', 'Protein', 'g'], ['carbs', 'Carbs', 'g'], ['fat', 'Fat', 'g']].map(([key, label, u]) => h('div', {}, h('b', {}, per[key] == null ? '–' : fmt(per[key] * k, key === 'kcal' ? 0 : 1) + u), h('span', {}, label))));
    };
    g.addEventListener('input', upd);
    let busy = false; // a quick double tap must not log the food twice
    const save = async () => {
      if (busy) return;
      const v = num(g.value);
      if (pp ? !(v >= 0.25 && v <= 20) : !(v >= 1 && v <= 5000)) return toast(pp ? 'Enter between ¼ and 20 portions.' : 'Enter an amount between 1 and 5000 g.', 'warn');
      const grams = pp ? Math.round(v * 100) : v;
      busy = true;
      if (entry) await db.put('foodLog', { ...entry, grams });
      else await db.put('foodLog', { date, meal, foodKey: f.key, name: foodName(f), grams, n: per, ...(pp ? { unit: 'portion' } : {}) });
      close(); after && after(); if (!entry) toast(`Added to ${meal}`); refresh();
    };
    add(b, 
      h('div', { class: 'row' }, icon(f), h('div', { class: 'grow' }, h('div', { class: 'nm' }, entry ? entry.name : foodName(f)), h('div', { class: 'muted small' }, pp ? `${fmt(per.kcal || 0)} kcal per portion` : `${fmt(per.kcal || 0)} kcal per 100 g`), f.n ? h('div', { class: 'muted small' }, 'Data: ' + fridaName(f)) : null, f.persian && f.sources.length ? h('button', { class: 'link', onclick: () => sourcesSheet(f) }, 'Where these numbers come from ›') : null,
        // shop products come from volunteers: if the label says something else, save a corrected copy (found first next time)
        f.shop && !entry ? h('button', { class: 'link small', onclick: () => { close(); const back = row => { redraw && redraw(); if (row) amountSheet({ food: row, meal, date, after, redraw }); }; const mine = findByBarcode(f.barcode); if (mine) return editOwnFood(mine, back); /* already corrected once: change that copy */ foodForm({ start: { name: f.en, brand: f.brand, per100g: { ...f.n }, pack: f.pack }, barcode: f.barcode, note: 'Fix any number that differs from the label (per 100 g), then save. Next time this barcode is scanned, your version is used.' }, back); } }, 'Numbers wrong? Save my own copy ›') : null)),
      field(pp ? 'Amount (portions)' : 'Amount (grams)', g),
      pp ? h('div', { class: 'chips' }, [[0.5, '½ portion'], [1, (settings.lang === 'da' ? f.portion?.da : f.portion?.en) || '1 portion'], [1.5, '1½ portions'], [2, '2 portions'], [3, '3 portions']].map(([v, l]) => h('button', { class: 'chip' + (v === start / 100 ? ' on' : ''), onclick: () => { g.value = v; upd(); } }, l))) :
      h('div', { class: 'chips' }, f.portion && f.portion.g ? h('button', { class: 'chip on', onclick: () => { g.value = f.portion.g; upd(); } }, portionLabel(f)) : null,
        f.pack ? [[0.5, '½ package'], [1, '1 package']].map(([k, label]) => h('button', { class: 'chip on', onclick: () => { g.value = Math.round(f.pack * k); upd(); } }, `${label} (${fmt(f.pack * k)} g)`)) : null,
        [50, 100, 150, 200, 250, 500].map(v => h('button', { class: 'chip', onclick: () => { g.value = v; upd(); } }, v + ' g'))),
      out,
      f.custom && !entry ? h('button', { class: 'link', onclick: () => { close(); editOwnFood(f, row => { redraw && redraw(); if (row) amountSheet({ food: row, meal, date, grams: num(g.value), after, redraw }); }); } }, 'Edit this food (name, icon, numbers, barcode) ›') : null,
      h('div', { class: 'row gap' },
        entry ? h('button', { class: 'btn danger', onclick: async () => { if (!await confirmBox(`Remove ${entry.name || foodName(f)} (${amountText(entry.unit === 'portion' ? entry : f, entry.grams)}) from your diary?`, 'Remove')) return; await db.del('foodLog', entry.id); close(); toast('Removed from your diary'); refresh(); } }, 'Delete') : null,
        h('button', { class: 'btn primary grow', onclick: save }, entry ? 'Save' : 'Add')));
    upd();
    setTimeout(() => { g.focus(); g.select(); }, 250);
  });
}

async function microSheet(food, date) {
  // food + the supplements ticked off that day (Vitamins = one Spektro capsule per tick, app or widget)
  const pills = await pillsOn(date), tot = { ...food };
  for (const [k, v] of Object.entries(pills.n)) tot[k] = (tot[k] || 0) + v;
  const line = (label, v, unit, ref) => h('div', { class: 'micro' },
    h('div', { class: 'mrow' }, h('span', {}, label), h('b', {}, `${fmt(v, v < 10 ? 1 : 0)} ${unit}` + (ref ? ` · ${fmt(v / ref * 100)}%` : ''))),
    ref ? bar(v, ref, label === 'Salt' ? 'f' : 'ok') : null);
  const vit = activeHabits().find(x => pillOf(x));
  sheet('Vitamins & minerals', b => {
    add(b, h('p', { class: 'muted' }, 'Totals for this day compared with the EU daily reference for adults. Foods with no data for a nutrient count as zero, so real intake can be higher.'),
      pills.taken.length ? h('p', { class: 'pill-note' }, '💊 Includes ' + pills.taken.map(t => `${t.count > 1 ? t.count + ' × ' : ''}${t.name} (${t.dose})`).join(', ') + '.')
        : vit ? h('p', { class: 'muted small' }, `${pillOf(vit).name} not ticked off ${date === today() ? 'today' : 'this day'} yet. Tick Vitamins and it is added here.`) : null,
      MICROS.map(([k, label, ref]) => line(label, tot[k] || 0, (data.units[k] || 'g').split(' ')[0], ref)),
      pills.extra.length ? [h('h3', {}, 'Only from your supplements'), pills.extra.map(([label, v, unit, ref]) => line(label, v, unit, ref))] : null);
  }, { full: true });
}
