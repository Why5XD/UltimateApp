// Food screen: daily calorie + macro tracking, food search, vitamins and minerals.
import { h, add, db, fmt, num, today, addDays, niceDate, settings, sumNutrients, entryNutrients } from './core.js';
import { data, searchFoods, foodName, foodAlt, fridaName, portionLabel, foodIconUrl } from './data.js';
import { sheet, bar, field, numInput, toast, header, ring } from './ui.js';
import { refresh, state, openSettings } from './app.js';
import { scanFood, foodForm, editOwnFood } from './scan.js';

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
  const left = settings.kcal - (tot.kcal || 0);
  
  add(root,
    header('Food', [
      h('button', { class: 'daynav', 'aria-label': 'Previous day', onclick: () => { state.foodDate = addDays(date, -1); refresh(); } }, '‹'),
      h('button', { class: 'daylabel', onclick: () => { state.foodDate = today(); refresh(); } }, niceDate(date)),
      h('button', { class: 'daynav', 'aria-label': 'Next day', onclick: () => { state.foodDate = addDays(date, 1); refresh(); } }, '›')], { gear: openSettings }),
    h('section', { class: 'card summary' },
      ring((tot.kcal || 0) / settings.kcal, fmt(Math.abs(left)), left >= 0 ? 'kcal left' : 'kcal over'),
      h('div', { class: 'grow macros' },
        [['protein', 'Protein', 'p'], ['carbs', 'Carbs', 'c'], ['fat', 'Fat', 'f']].map(([k, label, cls]) => [
          h('div', { class: 'mr' }, h('span', {}, label), h('b', { class: 'num' }, `${fmt(tot[k] || 0)} / ${settings[k]} g`)),
          bar(tot[k] || 0, settings[k], cls)]),
        h('div', { class: 'muted small' }, `${fmt(tot.kcal || 0)} of ${fmt(settings.kcal)} kcal eaten`),
        h('button', { class: 'link small', onclick: () => microSheet(tot) }, 'Vitamins & minerals ›'))),
    MEALS.map(meal => {
      const list = entries.filter(e => e.meal === meal);
      const kc = sumNutrients(list).kcal || 0;
      return h('section', { class: 'card meal' },
        h('div', { class: 'lbl' }, h('span', {}, meal), h('small', { class: 'num' }, list.length ? `${fmt(kc)} kcal` : ''),
          h('button', { class: 'round small', 'aria-label': `Add food to ${meal}`, onclick: () => searchSheet(meal, date) }, '+')),
        list.length ? list.map(e => {
          const n = entryNutrients(e);
          return h('button', { class: 'row tap', onclick: () => amountSheet({ entry: e }) },
            icon(data.foodByKey.get(e.foodKey) || { en: e.name, group: '' }),
            h('div', { class: 'grow' }, h('div', { class: 'nm' }, e.name), h('div', { class: 'muted small' }, `${fmt(e.grams)} g · P ${fmt(n.protein || 0)} · C ${fmt(n.carbs || 0)} · F ${fmt(n.fat || 0)}`)),
            h('b', { class: 'num kc' }, fmt(n.kcal || 0)));
        }) : h('p', { class: 'muted small empty-meal' }, 'Nothing yet'));
    }));
  root.fab = h('button', { class: 'fab', onclick: () => searchSheet(date === today() ? mealNow() : 'Breakfast', date) }, '＋ Add food');
}

// Widget button "+ Food".
export function openAddFood() { searchSheet(mealNow(), today()); }

// Scan a barcode straight from a widget / shortcut.
export async function openScan() {
  const meal = mealNow(), date = today();
  const f = await scanFood();
  if (f) amountSheet({ food: f, meal, date });
}

// Widget button "Last meal": log the most recently logged meal again, today.
export async function relogSheet() {
  const all = (await db.all('foodLog')).sort((a, b) => b.id - a.id);
  if (!all.length) return toast('Nothing logged yet. Add some food first.', 'warn');
  const lastMeal = all.filter(e => e.date === all[0].date && e.meal === all[0].meal).reverse();
  let meal = mealNow();
  sheet('Log again', (b, close) => {
    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Meal' });
    const btn = h('button', { class: 'btn primary block' });
    const draw = () => { seg.replaceChildren(...MEALS.map(m => h('button', { class: m === meal ? 'on' : '', 'aria-pressed': m === meal ? 'true' : 'false', onclick: () => { meal = m; draw(); } }, m))); btn.textContent = `Add all to ${meal}`; };
    draw();
    btn.onclick = async () => {
      for (const e of lastMeal) await db.put('foodLog', { date: today(), meal, foodKey: e.foodKey, name: e.name, grams: e.grams, n: e.n });
      close(); toast(`Added ${lastMeal.length} food${lastMeal.length === 1 ? '' : 's'} to ${meal}`); state.foodDate = today(); refresh();
    };
    const kc = Math.round(sumNutrients(lastMeal).kcal || 0);
    add(b, h('p', { class: 'muted' }, `${all[0].meal}, ${niceDate(all[0].date).toLowerCase()} · ${fmt(kc)} kcal`),
      lastMeal.map(e => h('div', { class: 'row' }, icon(data.foodByKey.get(e.foodKey) || { en: e.name, group: '' }),
        h('div', { class: 'grow' }, h('div', { class: 'nm' }, e.name), h('div', { class: 'muted small' }, `${fmt(e.grams)} g`)),
        h('b', { class: 'num kc' }, fmt(entryNutrients(e).kcal || 0)))),
      h('h3', {}, 'Add to'), seg, btn);
  });
}

async function recentFoods() {
  const all = await db.all('foodLog');
  const seen = new Map();
  for (const e of all.sort((a, b) => b.id - a.id)) { if (!seen.has(e.foodKey) && data.foodByKey.has(e.foodKey)) seen.set(e.foodKey, e.grams); if (seen.size >= 15) break; }
  return [...seen].map(([k, grams]) => ({ f: data.foodByKey.get(k), grams }));
}

function searchSheet(meal, date) {
  sheet('Add food', async (b, close) => {
    const da = settings.lang === 'da';
    let mode = 'everyday', cat = data.categories[0] ? data.categories[0].key : '';
    const q = h('input', { type: 'search', placeholder: 'Search food (English or Danish)', autocomplete: 'off' });
    const list = h('div', { class: 'results' });
    const recents = await recentFoods();
    const row = (f, grams) => h('button', { class: 'row tap', onclick: () => amountSheet({ food: f, meal, date, grams, after: close }) },
      icon(f),
      h('div', { class: 'grow' }, h('div', { class: 'nm' }, foodName(f)), h('div', { class: 'muted small' }, [f.brand || foodAlt(f), `P ${fmt(f.n.protein || 0, 1)} · C ${fmt(f.n.carbs || 0, 1)} · F ${fmt(f.n.fat || 0, 1)}`].filter(Boolean).join(' · '))),
      h('b', { class: 'num kc' }, fmt(f.n.kcal || 0), h('small', { class: 'muted' }, ' /100 g')));
    const mealChips = h('div', { class: 'seg', role: 'group', 'aria-label': 'Meal' });
    const drawMeals = () => mealChips.replaceChildren(...MEALS.map(m => h('button', { class: m === meal ? 'on' : '', 'aria-pressed': m === meal ? 'true' : 'false', onclick: () => { meal = m; drawMeals(); } }, m)));
    drawMeals();
    const modeChips = h('div', { class: 'chips' });
    const drawModes = () => modeChips.replaceChildren(
      h('button', { class: 'chip' + (mode === 'everyday' ? ' on' : ''), onclick: () => { mode = 'everyday'; drawModes(); draw(); } }, `Everyday foods (${data.everyday.length})`),
      h('button', { class: 'chip' + (mode === 'all' ? ' on' : ''), onclick: () => { mode = 'all'; drawModes(); draw(); } }, `All foods (${fmt(data.foods.length)})`));
    const draw = () => {
      list.replaceChildren();
      const text = q.value.trim();
      if (!text) {
        if (recents.length) add(list, h('h3', {}, 'Recent'), recents.slice(0, 8).map(r => row(r.f, r.grams)));
        if (mode === 'everyday') {
          const mine = data.foods.filter(f => f.custom);
          const cats = [...data.categories, ...(mine.length ? [{ key: 'mine', da: 'Mine egne', en: 'My own foods' }] : [])];
          add(list, h('h3', {}, 'Browse'),
            h('div', { class: 'chips scroll' }, cats.map(c => h('button', { class: 'chip' + (c.key === cat ? ' on' : ''), onclick: () => { cat = c.key; draw(); } }, da ? c.da : c.en))),
            (cat === 'mine' ? mine : data.everyday.filter(f => f.cat === cat)).map(f => row(f)));
        } else {
          add(list, h('div', { class: 'empty' }, `Type to search all ${fmt(data.foods.length)} foods in the Danish food database, including every variety and brand-type.`));
        }
      } else if (mode === 'everyday') {
        const res = searchFoods(text, 60, true);
        add(list, res.map(f => row(f)));
        // nothing (or little) in the everyday list: show matches from the full database right away
        if (res.length < 6) {
          const shown = new Set(res.map(f => f.key));
          const more = searchFoods(text, 25).filter(f => !shown.has(f.key));
          if (!res.length && !more.length) add(list, h('div', { class: 'empty' }, `Nothing found for "${text}".`));
          if (more.length) add(list, h('h3', {}, res.length ? 'More in all foods' : 'Not in everyday foods · from all foods'), more.map(f => row(f)));
        } else {
          add(list, h('button', { class: 'link', onclick: () => { mode = 'all'; drawModes(); draw(); } }, `Search all ${fmt(data.foods.length)} foods for "${text}" ›`));
        }
      } else {
        const res = searchFoods(text);
        add(list, res.length ? res.map(f => row(f)) : h('div', { class: 'empty' }, `Nothing found for "${text}".`));
      }
      add(list, h('button', { class: 'add', onclick: () => foodForm({ start: { name: q.value.trim() } }, f => { draw(); if (f) amountSheet({ food: f, meal, date, after: close }); }) }, '+ Create my own food (type from the label)'));
    };
    q.addEventListener('input', draw);
    drawModes();
    const scan = h('button', { class: 'scanbtn', 'aria-label': 'Scan a barcode', onclick: async () => {
      const f = await scanFood();
      draw();
      if (f) amountSheet({ food: f, meal, date, after: close });
    }, html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 8v8M10.5 8v8M14 8v8M17 8v8"/></svg><span>Scan</span>' });
    add(b, mealChips, h('div', { class: 'searchrow' }, q, scan), modeChips, list); draw();
  }, { full: true });
}

function amountSheet({ food, entry, meal, date, grams, after }) {
  const f = food || data.foodByKey.get(entry.foodKey) || { en: entry.name, da: entry.name, n: entry.n, group: '' };
  const per = entry ? entry.n : f.n;
  sheet(entry ? 'Edit entry' : 'Amount', (b, close) => {
    const g = numInput(entry ? entry.grams : grams || (f.portion ? f.portion.g : 100));
    const out = h('div', { class: 'preview' });
    const upd = () => {
      const k = num(g.value) / 100;
      out.replaceChildren(...[['kcal', 'kcal', ''], ['protein', 'Protein', 'g'], ['carbs', 'Carbs', 'g'], ['fat', 'Fat', 'g']].map(([key, label, u]) => h('div', {}, h('b', {}, fmt((per[key] || 0) * k, key === 'kcal' ? 0 : 1) + u), h('span', {}, label))));
    };
    g.addEventListener('input', upd);
    const save = async () => {
      const grams = num(g.value);
      if (grams <= 0 || grams > 5000) return toast('Enter an amount between 1 and 5000 g.', 'warn');
      if (entry) await db.put('foodLog', { ...entry, grams });
      else await db.put('foodLog', { date, meal, foodKey: f.key, name: foodName(f), grams, n: per });
      close(); after && after(); if (!entry) toast(`Added to ${meal}`); refresh();
    };
    add(b, 
      h('div', { class: 'row' }, icon(f), h('div', { class: 'grow' }, h('div', { class: 'nm' }, entry ? entry.name : foodName(f)), h('div', { class: 'muted small' }, `${fmt(per.kcal || 0)} kcal per 100 g`), f.n ? h('div', { class: 'muted small' }, 'Data: ' + fridaName(f)) : null)),
      field('Amount (grams)', g),
      h('div', { class: 'chips' }, f.portion ? h('button', { class: 'chip on', onclick: () => { g.value = f.portion.g; upd(); } }, portionLabel(f)) : null,
        f.pack ? [[0.5, '½ package'], [1, '1 package']].map(([k, label]) => h('button', { class: 'chip on', onclick: () => { g.value = Math.round(f.pack * k); upd(); } }, `${label} (${fmt(f.pack * k)} g)`)) : null,
        [50, 100, 150, 200, 250, 500].map(v => h('button', { class: 'chip', onclick: () => { g.value = v; upd(); } }, v + ' g'))),
      out,
      f.custom && !entry ? h('button', { class: 'link', onclick: () => { close(); editOwnFood(f, row => { if (row) amountSheet({ food: row, meal, date, grams: num(g.value), after }); }); } }, 'Edit this food (name, icon, numbers, barcode) ›') : null,
      h('div', { class: 'row gap' },
        entry ? h('button', { class: 'btn danger', onclick: async () => { await db.del('foodLog', entry.id); close(); refresh(); } }, 'Delete') : null,
        h('button', { class: 'btn primary grow', onclick: save }, entry ? 'Save' : 'Add')));
    upd();
    setTimeout(() => { g.focus(); g.select(); }, 250);
  });
}

function microSheet(tot) {
  sheet('Vitamins & minerals', b => {
    add(b, h('p', { class: 'muted' }, 'Totals for this day compared with the EU daily reference for adults. Foods with no data for a nutrient count as zero, so real intake can be higher.'),
      MICROS.map(([k, label, ref]) => {
        const v = tot[k] || 0, unit = (data.units[k] || 'g').split(' ')[0];
        return h('div', { class: 'micro' },
          h('div', { class: 'mrow' }, h('span', {}, label), h('b', {}, `${fmt(v, v < 10 ? 1 : 0)} ${unit}` + (ref ? ` · ${fmt(v / ref * 100)}%` : ''))),
          ref ? bar(v, ref, k === 'salt' ? 'f' : 'ok') : null);
      }));
  }, { full: true });
}
