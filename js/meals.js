// Faster food logging (owner 0.13.0): quick-add calories, copy a meal from another day, and saved meals
// ("my usual breakfast"). Saved meals live in IndexedDB kv 'savedMeals' (so they are in every backup):
// [{ id, name, items: [{ foodKey, name, grams, n, unit? }] }]. Quick-add entries are normal foodLog rows with
// foodKey 'q:quick', grams 100 and unit 'quick' (n = the typed totals), so every total and chart counts them.
import { h, add, db, fmt, num, today, addDays, niceDate, sumNutrients } from './core.js';
import { sheet, field, numInput, toast, confirmBox } from './ui.js';
import { refresh } from './app.js';

export const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
const entryOf = (e, date, meal) => ({ date, meal, foodKey: e.foodKey, name: e.name, grams: e.grams, n: e.n, ...(e.unit ? { unit: e.unit } : {}) });
const kcalOf = list => Math.round(sumNutrients(list).kcal || 0);

/* ---------- copy a meal from another day ---------- */
export async function mealOn(date, meal) { return (await db.by('foodLog', 'date', date)).filter(e => e.meal === meal).sort((a, b) => a.id - b.id); }
// Adds the foods; returns the new ids (for Undo).
export async function copyEntries(list, date, meal) {
  const ids = [];
  for (const e of list) ids.push(await db.put('foodLog', entryOf(e, date, meal)));
  return ids;
}
export function undoToast(text, ids) {
  toast(text, '', { label: 'Undo', fn: async () => { for (const id of ids) await db.del('foodLog', id); refresh(); } });
}
// "Copy yesterday's Lunch (3 foods · 640 kcal)": a one-tap button, or null when that meal was empty yesterday.
export async function copyYesterdayButton(date, meal, after, cls = 'menu-row') {
  const y = addDays(date, -1), list = await mealOn(y, meal);
  if (!list.length) return null;
  let busy = false;
  return h('button', { class: cls, onclick: async () => {
    if (busy) return; busy = true;
    const ids = await copyEntries(list, date, meal);
    after && after(); undoToast(`Copied ${list.length} food${list.length === 1 ? '' : 's'} from yesterday to ${meal}`, ids); refresh();
  } }, `⧉  Copy yesterday's ${meal.toLowerCase()} (${list.length} food${list.length === 1 ? '' : 's'} · ${fmt(kcalOf(list))} kcal)`);
}

/* ---------- saved meals ---------- */
export const savedMeals = async () => (await db.kv('savedMeals', [])) || [];
const storeMeals = list => db.setKv('savedMeals', list);
export function saveMealSheet(list, meal) {
  if (!list.length) return;
  sheet('Save as my meal', (b, close) => {
    const nm = h('input', { type: 'text', value: `My ${meal.toLowerCase()}`, maxLength: 40, 'aria-label': 'Name' });
    let busy = false;
    add(b, h('p', { class: 'muted' }, `${list.length} food${list.length === 1 ? '' : 's'} · ${fmt(kcalOf(list))} kcal. Saved meals are in Add food (Recent and My foods): one tap adds them all.`),
      field('Name', nm),
      h('ul', { class: 'steps' }, list.map(e => h('li', {}, e.name))),
      h('button', { class: 'btn primary block', onclick: async () => {
        if (busy) return;
        const name = nm.value.trim();
        if (!name) return toast('Give the meal a name.', 'warn');
        busy = true;
        const all = await savedMeals();
        all.unshift({ id: Date.now(), name, items: list.map(e => entryOf(e)) });
        await storeMeals(all); close(); toast(`Saved "${name}"`); refresh();
      } }, 'Save meal'));
    setTimeout(() => { nm.focus(); nm.select(); }, 250);
  });
}
// One row per saved meal: tap the name to see it (add / delete), the round + adds it to the meal right away.
export function savedMealRow(m, getDate, getMeal, after) {
  let added = false;
  const plus = h('button', { class: 'addq', 'aria-label': `Add ${m.name}`, onclick: async e => {
    e.stopPropagation(); if (added) return; added = true; plus.classList.add('added'); plus.textContent = '✓';
    const ids = await copyEntries(m.items, getDate(), getMeal());
    after && after(); undoToast(`Added "${m.name}" to ${getMeal()}`, ids); refresh();
  } }, '+');
  return h('div', { class: 'row food-row' },
    h('button', { class: 'row tap grow', onclick: () => savedMealSheet(m, getDate, getMeal, after) },
      h('span', { class: 'px ph star' }, '★'),
      h('div', { class: 'grow' }, h('div', { class: 'nm' }, m.name), h('div', { class: 'muted small' }, m.items.map(i => i.name).join(', '))),
      h('b', { class: 'num kc' }, fmt(kcalOf(m.items)), h('small', { class: 'muted' }, ' kcal'))),
    plus);
}
function savedMealSheet(m, getDate, getMeal, after) {
  sheet(m.name, (b, close) => {
    let busy = false;
    add(b, h('p', { class: 'muted' }, `${m.items.length} food${m.items.length === 1 ? '' : 's'} · ${fmt(kcalOf(m.items))} kcal`),
      h('ul', { class: 'steps' }, m.items.map(e => h('li', {}, e.name))),
      h('div', { class: 'row gap' },
        h('button', { class: 'btn danger', onclick: async () => {
          if (!await confirmBox(`Delete the saved meal "${m.name}"? Food you already logged stays in your diary.`)) return;
          await storeMeals((await savedMeals()).filter(x => x.id !== m.id)); close(); after && after(); toast('Saved meal deleted'); refresh();
        } }, 'Delete'),
        h('button', { class: 'btn primary grow', onclick: async () => {
          if (busy) return; busy = true;
          const ids = await copyEntries(m.items, getDate(), getMeal());
          close(); after && after(); undoToast(`Added "${m.name}" to ${getMeal()}`, ids); refresh();
        } }, `Add all to ${getMeal()}`)));
  });
}

/* ---------- quick add: just calories (and macros if known) ---------- */
export function quickAddSheet({ date, meal, entry }) {
  sheet(entry ? 'Quick add' : 'Quick add calories', (b, close) => {
    const nm = h('input', { type: 'text', value: entry ? entry.name : '', placeholder: 'e.g. Cake at work', maxLength: 40, 'aria-label': 'Name' });
    const kc = numInput(entry ? Math.round(entry.n.kcal) : '', { inputMode: 'numeric', 'aria-label': 'Calories (kcal)' });
    const mac = k => numInput(entry && entry.n[k] != null ? entry.n[k] : '', { inputMode: 'decimal', placeholder: '–', 'aria-label': k });
    const p = mac('protein'), c = mac('carbs'), f = mac('fat');
    let busy = false;
    const save = async () => {
      if (busy) return;
      const kcal = num(kc.value);
      if (!(kcal >= 1 && kcal <= 5000) || !/^\s*\d+([.,]\d+)?\s*$/.test(kc.value)) return toast('Type the calories, a number from 1 to 5000.', 'warn');
      const n = { kcal };
      for (const [k, inp] of [['protein', p], ['carbs', c], ['fat', f]]) {
        const t = String(inp.value).trim();
        if (t === '') continue; // empty = no data, not zero
        const v = num(t);
        if (!(v >= 0 && v <= 500) || !/^\d+([.,]\d+)?$/.test(t)) return toast(`${k[0].toUpperCase() + k.slice(1)} must be a number from 0 to 500 g.`, 'warn');
        n[k] = v;
      }
      busy = true;
      const name = nm.value.trim() || 'Quick add';
      if (entry) await db.put('foodLog', { ...entry, name, n });
      else await db.put('foodLog', { date, meal, foodKey: 'q:quick', name, grams: 100, unit: 'quick', n });
      close(); toast(entry ? 'Saved' : `Added ${fmt(kcal)} kcal to ${meal}`); refresh();
    };
    add(b, h('p', { class: 'muted' }, 'When you only know the calories (a restaurant menu, a label you saw). Protein, carbs and fat are optional.'),
      field('What was it? (optional)', nm), field('Calories (kcal)', kc),
      h('div', { class: 'grid3' }, field('Protein g', p), field('Carbs g', c), field('Fat g', f)),
      h('div', { class: 'row gap' },
        entry ? h('button', { class: 'btn danger', onclick: async () => {
          if (!await confirmBox(`Remove "${entry.name}" (${fmt(entry.n.kcal)} kcal) from your diary?`, 'Remove')) return;
          await db.del('foodLog', entry.id); close(); toast('Removed from your diary'); refresh();
        } }, 'Delete') : null,
        h('button', { class: 'btn primary grow', onclick: save }, entry ? 'Save' : 'Add')));
    setTimeout(() => (entry ? nm : kc).focus(), 250);
  });
}
