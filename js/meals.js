// Faster food logging (owner 0.13.0): quick-add calories, copy a meal from another day, and saved meals
// ("my usual breakfast"). Saved meals live in IndexedDB kv 'savedMeals' (so they are in every backup):
// [{ id, name, items: [{ foodKey, name, grams, n, unit? }] }]. Quick-add entries are normal foodLog rows with
// foodKey 'q:quick', grams 100 and unit 'quick' (n = the typed totals), so every total and chart counts them.
import { h, add, db, fmt, num, numK, today, addDays, niceDate, sumNutrients } from './core.js';
import { sheet, field, numInput, toast, confirmBox } from './ui.js';
import { refresh } from './app.js';
import { t, tn, tl, sep, normDigits } from './i18n.js';
import { entryName, QUICK_NAMES } from './data.js';
import { putEntry, saveEntry, delEntry, planOn, isFuture } from './plan.js';

export const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
// a dish (0.19.0: a photo meal saved as ONE diary line) = rows sharing `dish` (an id) + `dishName`; copies keep it together
const entryOf = (e, date, meal) => ({ date, meal, foodKey: e.foodKey, name: e.name, grams: e.grams, n: e.n, ...(e.unit ? { unit: e.unit } : {}), ...(e.dish ? { dish: e.dish, dishName: e.dishName || '' } : {}), ...(e.recipe ? { recipe: { ...e.recipe } } : {}) }); // 0.27.0: the own recipe it was logged with
const kcalOf = list => Math.round(sumNutrients(list).kcal || 0);

/* ---------- copy a meal from another day ---------- */
// rows the coffee tracker logged (`habit`) are never copied or saved: the tracker logs its own cups (a copy counted the latte twice)
// a day after today: its planned food too (0.26.0: "Copy lunch from the day before" while planning)
export async function mealOn(date, meal) { return [...(await db.by('foodLog', 'date', date)), ...(isFuture(date) ? await planOn(date) : [])].filter(e => e.meal === meal && !e.habit).sort((a, b) => (a.plan === b.plan ? (typeof a.id === 'number' ? a.id - b.id : 0) : a.plan ? 1 : -1)); }
// Adds the foods; returns the new ids (for Undo).
export async function copyEntries(list, date, meal) {
  const ids = [], newId = new Map(); // each copied dish gets its own new id (two copies are two dishes)
  for (const e of list) {
    if (e.habit) continue;
    const row = entryOf(e, date, meal);
    if (row.dish) { if (!newId.has(row.dish)) newId.set(row.dish, Date.now() + newId.size + Math.random()); row.dish = newId.get(row.dish); }
    ids.push(await putEntry(row)); // a day after today: into the plan (0.26.0)
  }
  return ids;
}
export function undoToast(text, ids) {
  toast(text, '', { label: t('Undo'), fn: async () => { for (const id of ids) await delEntry(id); refresh(); } });
}

/* ---------- saved meals ---------- */
export const savedMeals = async () => (await db.kv('savedMeals', [])) || [];
const storeMeals = list => db.setKv('savedMeals', list);
export function saveMealSheet(list, meal) {
  list = list.filter(e => !e.habit);
  if (!list.length) return;
  sheet(t('Save as my meal'), (b, close) => {
    const dish = list[0].dishName && list.every(e => e.dish === list[0].dish) ? list[0].dishName : ''; // one dish: its own name
    const nm = h('input', { type: 'text', value: dish || t('My {meal}', { meal: t(meal).toLowerCase() }), maxLength: 40, 'aria-label': t('Name') });
    let busy = false;
    add(b, h('p', { class: 'muted' }, tn(list.length, '{n} food · {kcal} kcal. Saved meals are in Add food (Recent and My foods): one tap adds them all.', '{n} foods · {kcal} kcal. Saved meals are in Add food (Recent and My foods): one tap adds them all.', { kcal: fmt(kcalOf(list)) })),
      field(t('Name'), nm),
      h('ul', { class: 'steps' }, list.map(e => h('li', {}, entryName(e)))),
      h('button', { class: 'btn primary block', onclick: async () => {
        if (busy) return;
        const name = nm.value.trim();
        if (!name) return toast(t('Give the meal a name.'), 'warn');
        busy = true;
        const all = await savedMeals();
        all.unshift({ id: Date.now(), name, items: list.map(e => entryOf(e)) });
        await storeMeals(all); close(); toast(t('Saved "{name}"', { name })); refresh();
      } }, t('Save meal')));
    setTimeout(() => { nm.focus(); nm.select(); }, 250);
  });
}
// One row per saved meal: tap the name to see it (add / delete), the round + adds it to the meal right away.
// 0.20.2: the list is redrawn after an add, so the 2nd tap of a double tap hit a NEW row's + and logged the meal twice:
// the lock lives outside the row, per saved meal
const mealLock = new Map();
export function savedMealRow(m, getDate, getMeal, after) {
  const plus = h('button', { class: 'addq', 'aria-label': t('Add {name}', { name: m.name }), onclick: async e => {
    e.stopPropagation(); if (Date.now() - (mealLock.get(m.id) || 0) < 1200) return; mealLock.set(m.id, Date.now()); plus.classList.add('added'); plus.textContent = '✓';
    const ids = await copyEntries(m.items, getDate(), getMeal());
    after && after(); undoToast(t('Added "{name}" to {meal}', { name: m.name, meal: tl(getMeal()) }), ids); refresh();
  } }, '+');
  return h('div', { class: 'row food-row' },
    h('button', { class: 'row tap grow', onclick: () => savedMealSheet(m, getDate, getMeal, after) },
      h('span', { class: 'px ph star' }, '★'),
      h('div', { class: 'grow' }, h('div', { class: 'nm' }, m.name), h('div', { class: 'muted small' }, m.items.map(entryName).join(sep()))),
      h('b', { class: 'num kc' }, fmt(kcalOf(m.items)), h('small', { class: 'muted' }, ' ' + t('kcal')))),
    plus);
}
function savedMealSheet(m, getDate, getMeal, after) {
  sheet(m.name, (b, close) => {
    let busy = false;
    add(b, h('p', { class: 'muted' }, tn(m.items.length, '{n} food · {kcal} kcal', '{n} foods · {kcal} kcal', { kcal: fmt(kcalOf(m.items)) })),
      h('ul', { class: 'steps' }, m.items.map(e => h('li', {}, entryName(e)))),
      h('div', { class: 'row gap' },
        h('button', { class: 'btn danger', onclick: async () => {
          if (!await confirmBox(t('Delete the saved meal "{name}"? Food you already logged stays in your diary.', { name: m.name }))) return;
          await storeMeals((await savedMeals()).filter(x => x.id !== m.id)); close(); after && after(); toast(t('Saved meal deleted')); refresh();
        } }, t('Delete')),
        h('button', { class: 'btn primary grow', onclick: async () => {
          if (busy) return; busy = true;
          const ids = await copyEntries(m.items, getDate(), getMeal());
          close(); after && after(); undoToast(t('Added "{name}" to {meal}', { name: m.name, meal: tl(getMeal()) }), ids); refresh();
        } }, t('Add all to {meal}', { meal: tl(getMeal()) }))));
  });
}

/* ---------- quick add: just calories (and macros if known) ---------- */
export function quickAddSheet({ date, meal, entry }) {
  const planning = !entry && isFuture(date); // decided when the sheet opens: a plan made at 23:59 stays a plan after midnight
  sheet(entry ? t('Quick add') : t('Quick add calories'), (b, close) => {
    const nm = h('input', { type: 'text', value: entry && !QUICK_NAMES.includes(entry.name) ? entry.name : '', placeholder: t('e.g. Cake at work'), maxLength: 40, 'aria-label': t('Name') });
    const kc = numInput(entry ? Math.round(entry.n.kcal) : '', { inputMode: 'numeric', 'aria-label': t('Calories (kcal)') });
    const mac = k => numInput(entry && entry.n[k] != null ? entry.n[k] : '', { inputMode: 'decimal', placeholder: '–', 'aria-label': t(k) });
    const p = mac('protein'), c = mac('carbs'), f = mac('fat');
    // 0.27.1: the keyboard's Done / Enter key adds (the Add button can be under the keyboard)
    for (const el of [kc, p, c, f]) { el.enterKeyHint = 'done'; el.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); save(); } }); }
    let busy = false;
    const save = async () => {
      if (busy) return;
      const kcal = numK(kc.value); // Persian digits and "1,200" (= 1200) understood
      if (!(kcal >= 1 && kcal <= 5000) || !/^\s*\d+([.,' ]\d+)*\s*$/.test(normDigits(kc.value))) return toast(t('Type the calories, a number from 1 to 5000.'), 'warn');
      const n = { kcal };
      for (const [k, inp] of [['protein', p], ['carbs', c], ['fat', f]]) {
        const s = normDigits(inp.value).trim();
        if (s === '') continue; // empty = no data, not zero
        const v = num(s);
        if (!(v >= 0 && v <= 500) || !/^\d+([.,]\d+)?$/.test(s)) return toast({ protein: t('Protein must be a number from 0 to 500 g.'), carbs: t('Carbs must be a number from 0 to 500 g.'), fat: t('Fat must be a number from 0 to 500 g.') }[k], 'warn');
        n[k] = v;
      }
      busy = true;
      const name = nm.value.trim() || t('Quick add');
      // a photo estimate also carries fibre, vitamins and minerals: keep them, scaled to the new calories
      if (entry) {
        const r = entry.n.kcal > 0 ? kcal / entry.n.kcal : 1;
        for (const [k, v] of Object.entries(entry.n)) if (!['kcal', 'protein', 'carbs', 'fat'].includes(k) && typeof v === 'number') n[k] = Math.round(v * r * 1000) / 1000;
        if (n.sugar != null && n.carbs != null) n.sugar = Math.min(n.sugar, n.carbs);
        if (n.satFat != null && n.fat != null) n.satFat = Math.min(n.satFat, n.fat);
      }
      if (entry) await saveEntry({ ...entry, name, n });
      else await putEntry({ date, meal, foodKey: 'q:quick', name, grams: 100, unit: 'quick', n, ...(planning ? { plan: true } : {}) });
      close(); toast(entry ? t('Saved') : planning ? t('Planned {n} kcal for {meal}', { n: fmt(kcal), meal: tl(meal) }) : t('Added {n} kcal to {meal}', { n: fmt(kcal), meal: tl(meal) })); refresh();
    };
    add(b, h('p', { class: 'muted' }, t('When you only know the calories (a restaurant menu, a label you saw). Protein, carbs and fat are optional.')),
      field(t('What was it? (optional)'), nm), field(t('Calories (kcal)'), kc),
      h('div', { class: 'grid3' }, field(t('Protein g'), p), field(t('Carbs g'), c), field(t('Fat g'), f)),
      h('div', { class: 'row gap' },
        entry ? h('button', { class: 'btn danger', onclick: async () => {
          if (!await confirmBox(entry.plan ? t('Remove "{name}" ({n} kcal) from the plan?', { name: entryName(entry), n: fmt(entry.n.kcal) }) : t('Remove "{name}" ({n} kcal) from your diary?', { name: entryName(entry), n: fmt(entry.n.kcal) }), t('Remove'))) return;
          await delEntry(entry.id); close(); toast(entry.plan ? t('Removed from the plan') : t('Removed from your diary')); refresh();
        } }, t('Delete')) : null,
        h('button', { class: 'btn primary grow', onclick: save }, entry ? t('Save') : t('Add'))));
    setTimeout(() => (entry ? nm : kc).focus(), 250);
  });
}
