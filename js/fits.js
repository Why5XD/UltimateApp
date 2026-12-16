// "What fits now?" (0.25.0, owner's pick): a few foods that fit what is LEFT today (calories, and protein / fibre when they
// are short), offline and without AI. Your own saved meals and the foods you log most come first, then everyday foods,
// then Persian dishes (a smaller portion when the normal one doesn't fit). One tap logs it to the chosen meal (Undo).
import { h, add, db, fmt, today, addDays, settings, DEFAULTS, sumNutrients } from './core.js';
import { data, dataReady, foodName, amountText } from './data.js';
import { sheet, toast } from './ui.js';
import { refresh } from './app.js';
import { dayBonus } from './activity.js';
import { savedMeals, copyEntries, undoToast, MEALS } from './meals.js';
import { amountSheet, foodIcon } from './view-food.js';
import { recipeOf, withRecipeName } from './recipes.js';
import { t, tn, tl, sep } from './i18n.js';

const mealNow = () => { const m = new Date().getHours() * 60 + new Date().getMinutes(); return m < 630 ? 'Breakfast' : m < 900 ? 'Lunch' : m < 1260 ? 'Dinner' : 'Snacks'; };
// f = a food, or a candidate { f, r } whose own recipe (0.27.0 My recipes) gives the numbers
const per = (f, g) => { const n = f.r ? f.r.n : f.n; const o = {}; for (const k of ['kcal', 'protein', 'fibre', 'carbs', 'fat']) o[k] = ((n && n[k]) || 0) * g / 100; return o; };
const usable = f => f && f.n && f.n.kcal > 0 && !(f.n.alcohol > 0.5) && !f.old;

// Everything that could be suggested, with an amount: [{ kind: 'food'|'meal', f?, grams?, m?, name, n, freq, group }]
async function candidates(date) {
  const since = addDays(date, -90), log = (await db.all('foodLog')).filter(e => e.date >= since && e.date <= date && !e.habit && e.unit !== 'quick');
  const eatenToday = new Set(log.filter(e => e.date === date).map(e => e.foodKey));
  const freq = new Map(), lastG = new Map();
  // counted per food AND own recipe ("Ghormeh sabzi · Mom's" has other numbers than the general one); a deleted recipe counts as general
  const keyOf = e => e.foodKey + '|' + (e.recipe && recipeOf(e.foodKey, e.recipe.id) ? e.recipe.id : '');
  for (const e of log.sort((a, b) => a.id - b.id)) { const k = keyOf(e); freq.set(k, (freq.get(k) || 0) + 1); lastG.set(k, e.grams); }
  const out = [], seen = new Set();
  for (const m of await savedMeals()) {
    if (!m.items || !m.items.length) continue;
    out.push({ kind: 'meal', m, name: m.name, n: sumNutrients(m.items), freq: 3, group: 0 });
  }
  for (const [k, n] of freq) {
    const i = k.lastIndexOf('|'), key = k.slice(0, i), r = recipeOf(key, k.slice(i + 1)), f = data.foodByKey.get(key);
    if (n < 2 || !usable(f) || eatenToday.has(key)) continue;
    seen.add(key); out.push({ kind: 'food', f, r, grams: lastG.get(k), name: withRecipeName(foodName(f), r), n: per({ f, r }, lastG.get(k)), freq: n, group: 0 });
  }
  for (const f of data.everyday) {
    if (seen.has(f.key) || eatenToday.has(f.key) || !usable(f) || f.chain || f.coffee || f.takeaway || !f.portion || !f.portion.g) continue;
    // not on their own: butter / oil, toppings for bread, sweet drinks (milk, kefir and the like stay)
    if (f.cat === 'fat' || f.cat === 'spread' || (f.cat === 'drink' && !((f.n.protein || 0) >= 3))) continue;
    out.push({ kind: 'food', f, grams: f.perPortion ? 100 : f.portion.g, name: foodName(f), n: per(f, f.perPortion ? 100 : f.portion.g), freq: 0, group: f.persian ? 2 : 1 });
  }
  return out;
}

// a normal portion that is too big: ⅔ or ½ of it when that fits (not for things counted in whole portions)
function fitAmount(c, left) {
  if (c.n.kcal <= left || c.kind !== 'food' || c.f.perPortion || c.group === 0) return c;
  for (const share of [0.67, 0.5]) {
    const g = Math.round((c.grams * share) / 10) * 10, n = per(c, g);
    if (g >= 30 && n.kcal <= left) return { ...c, grams: g, n, smaller: true };
  }
  return c;
}

const MODES = { protein: c => c.n.protein >= 10 && c.n.protein / Math.max(1, c.n.kcal) >= 0.07, light: c => c.n.kcal < 300, snack: c => c.kind === 'food' && c.n.kcal >= 40 && c.n.kcal <= 300, meal: c => c.n.kcal >= 300 };

// the 5-8 best: own first, then everyday foods, then Persian dishes
export function pick(all, left, pLeft, fbLeft, mode) {
  const target = mode === 'snack' ? Math.min(left, 200) : mode === 'meal' ? Math.min(left, 650) : mode === 'light' ? Math.min(left, 200) : Math.min(left, 500);
  const score = c => Math.min(30, c.freq * 3) + (c.kind === 'meal' ? 8 : 0)
    + (pLeft > 15 ? Math.min(20, (c.n.protein / Math.max(1, c.n.kcal)) * 200) : 0)
    + (fbLeft > 5 ? Math.min(10, (c.n.fibre / Math.max(1, c.n.kcal)) * 400) : 0)
    + 15 * Math.max(0, 1 - Math.abs(c.n.kcal - target) / Math.max(100, target))
    - (c.smaller ? 4 : 0) - (c.f && c.f.rank != null && c.group ? c.f.rank / 200 : 0); // everyday list order: common foods first
  const ok = all.map(c => fitAmount(c, left)).filter(c => c.n.kcal > 0 && c.n.kcal <= left && (!mode || MODES[mode](c)));
  const best = (g, n) => ok.filter(c => c.group === g).sort((a, b) => score(b) - score(a)).slice(0, n);
  const own = best(0, 4), pe = best(2, 2), every = best(1, 8 - own.length - pe.length);
  return [...own, ...every, ...pe];
}

// near zero / over: light, filling things (few kcal per 100 g, some fibre or protein)
function lightFoods(all, max) {
  return all.filter(c => c.kind === 'food' && c.group === 1 && c.n.kcal > 0 && c.n.kcal <= max && c.f.n.kcal <= 60)
    .sort((a, b) => (b.n.fibre + b.n.protein) / b.n.kcal - (a.n.fibre + a.n.protein) / a.n.kcal).slice(0, 5);
}

export function fitsSheet(date = today(), meal0 = null) {
  let meal = meal0 || (date === today() ? mealNow() : 'Snacks'), mode = '';
  const mealSel = h('select', { class: 'meal-select', 'aria-label': t('Meal'), onchange: e => { meal = e.target.value; } }, MEALS.map(m => h('option', { value: m, selected: m === meal }, t(m))));
  sheet(h('span', { class: 'addto' }, t('What fits now?')), async (b, close) => {
    await dataReady();
    const body = h('div');
    const draw = async () => {
      const entries = await db.by('foodLog', 'date', date), tot = sumNutrients(entries), act = await dayBonus(date);
      const left = Math.round(settings.kcal + act.bonus - (tot.kcal || 0));
      const pLeft = Math.round((settings.protein || DEFAULTS.protein) - (tot.protein || 0)), fbLeft = Math.round((settings.fibre || DEFAULTS.fibre) - (tot.fibre || 0));
      const all = await candidates(date);
      const head = h('p', { class: 'muted' }, left >= 0
        ? [t('{n} kcal left', { n: fmt(left) }), pLeft > 0 ? t('{n} g protein left', { n: fmt(pLeft) }) : null, fbLeft > 0 ? t('{n} g fibre left', { n: fmt(fbLeft) }) : null].filter(Boolean).join(sep())
        : t('You are {n} kcal over today\'s goal.', { n: fmt(-left) }));
      const chips = h('div', { class: 'chips scroll' }, [['protein', t('High protein')], ['light', t('Light (under 300 kcal)')], ['snack', t('Snack')], ['meal', t('Meal')]].map(([k, l]) =>
        h('button', { class: 'chip' + (mode === k ? ' on' : ''), 'aria-pressed': String(mode === k), onclick: () => { mode = mode === k ? '' : k; draw(); } }, l)));
      let list, note = null;
      if (left < 80) {
        list = lightFoods(all, Math.max(left, 40));
        note = h('p', {}, left >= 0 ? t('Only {n} kcal left today. If you are hungry, these fill you up for very few calories:', { n: fmt(left) })
          : t('Water, tea or black coffee have almost no calories. If you are really hungry, these fill you up for very few:'));
        if (!list.length) note = h('p', {}, t('There is no room left today. Water, tea or black coffee have almost no calories.'));
      } else {
        list = pick(all, left, pLeft, fbLeft, mode);
        if (!list.length) note = h('p', { class: 'muted' }, mode ? t('Nothing of this kind fits right now. Try another choice above.') : t('Nothing from your foods fits in {n} kcal. Try Add food and choose a small amount.', { n: fmt(left) }));
      }
      body.replaceChildren(...[head, left >= 80 ? chips : null, note, h('div', { class: 'results' }, list.map(c => row(c)))].filter(Boolean)); // a null child became the text "null" (0.26.0 bug check)
    };
    const row = c => {
      const plus = h('button', { class: 'addq', 'aria-label': t('Add {name}', { name: c.name }), onclick: async e => {
        e.stopPropagation();
        if (plus.classList.contains('added')) return;
        plus.classList.add('added'); plus.textContent = '✓';
        if (c.kind === 'meal') { const ids = await copyEntries(c.m.items, date, meal); undoToast(t('Added "{name}" to {meal}', { name: c.name, meal: tl(meal) }), ids); }
        else {
          const id = await db.put('foodLog', { date, meal, foodKey: c.f.key, name: foodName(c.f), grams: c.grams, n: c.r ? c.r.n : c.f.n, ...(c.f.perPortion ? { unit: 'portion' } : {}), ...(c.r ? { recipe: { id: c.r.id, name: c.r.name } } : {}) });
          toast(t('Added {food} · {amount} to {meal}', { food: c.name, amount: amountText(c.f, c.grams), meal: tl(meal) }), '', { label: t('Undo'), fn: async () => { await db.del('foodLog', id); refresh(); draw(); } });
        }
        refresh(); setTimeout(draw, 900); // what is left changed: new suggestions (after the ✓ was seen)
      } }, '+');
      const info = [c.kind === 'meal' ? tn(c.m.items.length, '{n} food', '{n} foods') : amountText(c.f, c.grams) + (c.smaller ? ' · ' + t('smaller portion') : ''),
        t('{n} kcal', { n: fmt(c.n.kcal) }), c.n.protein >= 1 ? t('{n} g protein', { n: fmt(c.n.protein) }) : null].filter(Boolean).join(' · ');
      const inner = [c.kind === 'meal' ? h('span', { class: 'px ph star' }, '★') : foodIcon(c.f),
        h('div', { class: 'grow' }, h('div', { class: 'nm' }, c.name), h('div', { class: 'muted small' }, info), h('div', { class: 'fits-ok small' }, t('fits ✓')))];
      return h('div', { class: 'row food-row' },
        c.kind === 'meal' ? h('div', { class: 'row grow' }, inner) : h('button', { class: 'row tap grow', onclick: () => amountSheet({ food: c.f, meal, date, grams: c.grams, redraw: draw, recipeId: c.r ? c.r.id : 'g' }) }, inner),
        plus);
    };
    add(b, h('div', { class: 'addto-row' }, t('Add to') + ' ', mealSel), body);
    await draw();
  }, { full: true });
}
