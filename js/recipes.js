// My recipes (0.27.0, owner: "make my own [versions of] foods ... gourmet sabzi ... add recipe ... name it ... add another";
// "different types of pizzas that I usually make under the same pizza, so it's easier to find").
// Any food (not per-portion chain items) can carry the user's own named recipes. The food's amount sheet then offers
// "General" (the app's numbers) | each recipe | "+ Add recipe"; the chosen version's numbers per 100 g are logged.
//   kv 'foodRecipes' { [foodKey]: [{ id, name, items: [{ key, g, name, n }], cooked, n (per 100 g), est: [keys], created, updated }] }
//   kv 'recipePick'  { [foodKey]: recipe id | 'g' }   the version used last time ('g' = General)
// Both are ordinary kv rows, so they are in every backup. A diary row logged with a recipe keeps { recipe: { id, name } }
// and its own `n` (numbers at the time it was logged); changing a recipe later only changes new entries.
import { h, add, db, fmt, numK } from './core.js';
import { data, searchFoods, foodName } from './data.js';
import { sheet, field, numInput, toast, confirmBox } from './ui.js';
import { t, tn, iso, sep, normDigits } from './i18n.js';

let cache = {}, picks = {};
export async function loadRecipes() {
  cache = (await db.kv('foodRecipes', {})) || {}; picks = (await db.kv('recipePick', {})) || {};
  data.recipes = cache; // entryName() in data.js reads the CURRENT recipe name from here (no import cycle)
}
const store = () => db.setKv('foodRecipes', cache);
export const canHaveRecipes = f => !!(f && f.key && f.n && !f.perPortion && f.key !== 'q:quick');
export const recipesOf = key => cache[key] || [];
// impossible per-100 g numbers (more than pure oil, or more than 100 g of protein + carbs + fat): the finished weight is a typo
const tooDense = n => (n.kcal || 0) > 900 || (n.protein || 0) + (n.carbs || 0) + (n.fat || 0) > 100.5;
const TOO_DENSE = () => t('The finished weight is too low for these ingredients (more than pure oil). Check it.');
export const recipeOf = (key, id) => recipesOf(key).find(r => r.id === id) || null;
export const pickOf = key => picks[key] || 'g';
export async function setPick(key, id) { if (picks[key] === id) return; picks[key] = id; await db.setKv('recipePick', picks); }
// every recipe of every food: [{ f, r }] (foods that no longer exist are left out)
export const allRecipes = () => Object.entries(cache).flatMap(([key, list]) => { const f = data.foodByKey.get(key); return f ? list.map(r => ({ f, r })) : []; });
// typed text that matches a recipe name (or "pizza margherita" = food + recipe name)
export function matchRecipes(text) {
  const words = normDigits(text).toLowerCase().split(/[\s,·]+/).filter(Boolean); if (!words.length) return [];
  return allRecipes().filter(({ f, r }) => { const hay = normDigits([foodName(f), f.en || '', r.name].join(' ')).toLowerCase(); return words.every(w => hay.includes(w)); });
}

/* ---------- maths: ingredients (raw grams) + finished weight → per 100 g ---------- */
const KEYS = ['kcal', 'protein', 'carbs', 'sugar', 'addedSugar', 'fibre', 'fat', 'satFat', 'salt', 'alcohol', 'water', 'vitA', 'vitD', 'vitE', 'vitK', 'vitB1',
  'vitB2', 'niacin', 'vitB6', 'folate', 'vitB12', 'vitC', 'sodium', 'potassium', 'calcium', 'magnesium', 'iron', 'zinc', 'selenium', 'iodine', 'phosphorus'];
const nOf = x => { const f = data.foodByKey.get(x.key); return (f && f.n) || x.n || null; }; // a food deleted since: the numbers saved with the recipe
// A nutrient an ingredient has no data for: when those ingredients are at most 10 % of the raw weight it is summed without
// them (as the Persian dishes do); otherwise it is borrowed from the food's own numbers ("General"), scaled by energy (½-2×),
// so every recipe has fibre + vitamins & minerals (standing rule). Borrowed keys are listed in `est`.
export function recipeNutrients(items, cooked, base) {
  const raw = items.reduce((a, x) => a + x.g, 0), ck = cooked || raw;
  const n = {}, est = [];
  if (!raw || !ck) return { n, est, raw, ck };
  for (const k of KEYS) {
    let sum = 0, lack = 0, any = false;
    for (const x of items) { const v = nOf(x)?.[k]; if (v == null) lack += x.g; else { sum += v * x.g / 100; any = true; } }
    if (any && lack <= raw * 0.1) n[k] = Math.round(sum / ck * 100 * 1000) / 1000;
  }
  if (base && base.kcal > 0 && n.kcal > 0) {
    const s = Math.min(2, Math.max(0.5, n.kcal / base.kcal));
    for (const k of KEYS) if (n[k] == null && base[k] != null) { n[k] = Math.round(base[k] * s * 1000) / 1000; est.push(k); }
  }
  if (n.sugar != null && n.carbs != null && n.sugar > n.carbs) n.sugar = n.carbs;
  if (n.satFat != null && n.fat != null && n.satFat > n.fat) n.satFat = n.fat;
  if (n.fibre != null && n.carbs != null && est.includes('fibre') && n.fibre > n.carbs) n.fibre = n.carbs;
  return { n, est, raw, ck };
}

export async function saveRecipe(foodKey, r) {
  const list = recipesOf(foodKey).filter(x => x.id !== r.id);
  const i = recipesOf(foodKey).findIndex(x => x.id === r.id);
  if (i >= 0) list.splice(i, 0, r); else list.push(r); // an edited recipe keeps its place
  cache[foodKey] = list; data.recipes = cache; await store();
}
export async function deleteRecipe(foodKey, id) {
  cache[foodKey] = recipesOf(foodKey).filter(x => x.id !== id); if (!cache[foodKey].length) delete cache[foodKey];
  data.recipes = cache; await store();
  if (picks[foodKey] === id) await setPick(foodKey, 'g');
}

// typed grams: "1,200" = 1200 g; "12abc" / "1e3" are refused (parseFloat took them as 12 / 1)
const gramsOf = s => (/^\s*\d+([.,' ]\d+)*\s*$/.test(normDigits(s)) ? numK(s) : NaN);

/* ---------- the recipe editor (a sheet on top of the amount sheet) ---------- */
// done(recipe | null): the saved recipe, or null after a delete
export function recipeEditor(f, r, done) {
  const isNew = !r;
  const items = r ? r.items.map(x => ({ ...x })) : [];
  // the food's name is in the line below (a long Danish name made the title 4 lines)
  sheet(isNew ? t('New recipe') : t('Edit recipe'), (b, close) => {
    let busy = false;
    const name = h('input', { type: 'text', maxLength: 40, value: r ? r.name : '', placeholder: t('e.g. Mom\'s, Light, With chicken'), 'aria-label': t('Name of this recipe') });
    const cooked = numInput(r && r.cooked && r.cooked !== r.items.reduce((a, x) => a + x.g, 0) ? String(r.cooked) : '', { inputMode: 'numeric', placeholder: t('optional'), 'aria-label': t('Weight of the finished food (g)') });
    const list = h('div', { class: 'rc-items' }), out = h('div', { class: 'tool-out' }), aiNote = h('div', { class: 'rc-ai-note' });
    const ck = () => { const s = String(cooked.value).trim(); if (!s) return 0; const v = gramsOf(s); return v >= 10 && v <= 50000 ? v : -1; };
    const draw = () => {
      list.replaceChildren(...items.map((x, i) => {
        const fd = data.foodByKey.get(x.key);
        const gIn = numInput(x.bad ? '' : String(x.g), { inputMode: 'numeric', class: 'rc-g' + (x.bad ? ' bad' : ''), 'aria-label': t('Grams of {name}', { name: fd ? foodName(fd) : x.name }) });
        gIn.addEventListener('input', () => { const v = gramsOf(gIn.value); x.bad = !(v >= 1 && v <= 20000); if (!x.bad) x.g = v; gIn.classList.toggle('bad', x.bad); calc(); }); // a typo is refused at Save (not silently the old number)
        return h('div', { class: 'row rc-row' },
          h('div', { class: 'grow' }, h('div', { class: 'nm' }, fd ? foodName(fd) : x.name), h('div', { class: 'muted small' }, t('{kcal} kcal per 100 g', { kcal: fmt((nOf(x) || {}).kcal || 0) })),
            x.written ? h('div', { class: 'muted small rc-wrote' }, t('You wrote: {text}', { text: iso(x.written) })) : null), // 0.27.1: rows the AI read, so they can be checked
          h('label', { class: 'rc-gbox' }, gIn, h('span', {}, t('g'))),
          h('button', { class: 'round small', 'aria-label': t('Remove {name}', { name: fd ? foodName(fd) : x.name }), onclick: () => { items.splice(i, 1); draw(); } }, '✕'));
      }));
      calc();
    };
    const calc = () => {
      const c = ck();
      if (!items.length) return out.replaceChildren(h('p', { class: 'muted small' }, t('Add every ingredient with its RAW weight (before cooking). Then weigh the finished pot without the pot: water that cooks away or soaks in changes the weight, and that is what makes the per-100-g numbers right.')));
      const { n, raw, ck: used } = recipeNutrients(items, c > 0 ? c : 0, f.n);
      out.replaceChildren(...[
        h('div', { class: 'preview five' }, ...[['kcal', t('kcal')], ['protein', t('Protein')], ['carbs', t('Carbs')], ['fat', t('Fat')], ['fibre', t('Fibre')]].map(([k, l]) => h('div', {}, h('b', {}, n[k] == null ? '–' : fmt(n[k], k === 'kcal' ? 0 : 1)), h('small', {}, l)))),
        c < 0 ? h('p', { class: 'warnline' }, t('The finished weight must be a number from 10 to 50,000 g. Until then the raw weight is used.')) : null,
        tooDense(n) ? h('p', { class: 'warnline' }, TOO_DENSE()) : null,
        h('p', { class: 'muted small' }, t('Per 100 g of the finished food. Whole recipe: {kcal} kcal, {g} g ({raw} g raw).', { kcal: fmt(Math.round((n.kcal || 0) * used / 100)), g: fmt(used), raw: fmt(raw) })),
        f.n && f.n.kcal != null ? h('p', { class: 'muted small' }, t('The app\'s general {food}: {kcal} kcal per 100 g.', { food: foodName(f), kcal: fmt(f.n.kcal) })) : null,
      ].filter(Boolean)); // a null child became the text "null"
    };
    cooked.addEventListener('input', calc);
    const saveBtn = h('button', { class: 'btn primary block', onclick: async () => {
      if (busy) return;
      if (!items.length) return toast(t('Add at least one ingredient.'), 'warn');
      if (items.some(x => x.bad || !(x.g >= 1 && x.g <= 20000))) return toast(t('Enter an amount between 1 and 20000 g.'), 'warn');
      const c = ck(); if (c < 0) return toast(t('The finished weight must be a number from 10 to 50,000 g. Until then the raw weight is used.'), 'warn');
      // the automatic name counts up until it is free ("My recipe 2" may still exist after "My recipe 1" was deleted)
      let k = recipesOf(f.key).length + 1;
      while (!name.value.trim() && recipesOf(f.key).some(x => (!r || x.id !== r.id) && x.name.toLowerCase() === t('My recipe {n}', { n: k }).toLowerCase())) k++;
      const nm = name.value.trim() || t('My recipe {n}', { n: k });
      if (recipesOf(f.key).some(x => x.name.toLowerCase() === nm.toLowerCase() && (!r || x.id !== r.id))) return toast(t('You already have a recipe called "{name}" for this food.', { name: nm }), 'warn');
      const { n, est, ck: used } = recipeNutrients(items, c > 0 ? c : 0, f.n);
      if (tooDense(n)) return toast(TOO_DENSE(), 'warn'); // a typo like 40 g instead of 400 g: more energy than pure oil
      busy = true;
      const rec = { id: r ? r.id : 'r' + Date.now().toString(36), name: nm, items: items.map(x => { const fd = data.foodByKey.get(x.key); return { key: x.key, g: x.g, name: fd ? foodName(fd) : x.name, n: (fd && fd.n) || x.n }; }),
        cooked: Math.round(used), n, est, created: r ? r.created : Date.now(), updated: Date.now() };
      await saveRecipe(f.key, rec);
      close(); toast(isNew ? t('Recipe "{name}" saved', { name: nm }) : t('Recipe "{name}" changed. Food you logged before keeps its numbers.', { name: nm })); done && done(rec);
    } }, isNew ? t('Save recipe') : t('Save changes'));
    const delBtn = isNew ? null : h('button', { class: 'btn danger block', onclick: async () => {
      if (busy) return;
      if (!await confirmBox(t('Delete the recipe "{name}"? Food you logged with it keeps its numbers.', { name: r.name }), t('Delete'))) return;
      busy = true; await deleteRecipe(f.key, r.id); close(); toast(t('Recipe deleted')); done && done(null);
    } }, t('Delete recipe'));
    add(b, h('p', { class: 'muted' }, t('Your own version of {food}. It sits next to the app\'s numbers, and you pick which one when you log it.', { food: foodName(f) })),
      field(t('Name of this recipe'), name),
      h('button', { class: 'btn ghost block rc-ai', onclick: () => aiRecipeSheet(f, res => {
        // 0.27.1: the AI's rows go into the list (after any already there); amounts it could not read must be typed (marked)
        for (const it of res.items) {
          const fd = it.key && data.foodByKey.get(it.key);
          if (fd) items.push({ key: fd.key, g: it.g || 100, bad: !it.g, name: foodName(fd), n: fd.n, written: it.written });
        }
        if (res.finished && !String(cooked.value).trim()) cooked.value = String(res.finished);
        const miss = res.items.filter(it => !it.key || !data.foodByKey.get(it.key));
        aiNote.replaceChildren(...[
          miss.length ? h('p', { class: 'warnline' }, t('Not found in the food list. Add these yourself with "+ Add ingredient": {list}', { list: miss.map(m => iso(m.written)).join(sep()) })) : null,
          res.servings ? h('p', { class: 'muted small' }, t('The recipe says it makes {n} servings. Weigh the finished food to get the per-100-g numbers right.', { n: res.servings })) : null,
          h('p', { class: 'muted small' }, t('Check every line: the grams are the AI\'s reading of your recipe. Tap a number to change it, ✕ to remove it.')),
        ].filter(Boolean));
        draw();
        toast(tn(res.items.length - miss.length, 'Added {n} ingredient from the recipe', 'Added {n} ingredients from the recipe'));
      }) }, t('🤖 Fill in from a recipe (text or photo)')),
      h('h3', {}, t('Ingredients (raw weight)')), aiNote, list,
      h('button', { class: 'btn ghost block', onclick: () => pickIngredient((fd, g) => { items.push({ key: fd.key, g, name: foodName(fd), n: fd.n }); draw(); }) }, t('+ Add ingredient')),
      field(t('Weight of the finished food (g)'), cooked, t('Empty = the ingredients added up (fine for salads and smoothies).')),
      out, saveBtn, delBtn);
    draw();
    if (isNew) setTimeout(() => name.focus(), 250);
  }, { full: true });
}

// 0.27.1: paste / type a recipe or pick a photo of one → the AI reads it (js/ai-recipe.js) → done({ items, servings, finished })
export function aiRecipeSheet(f, done) {
  sheet(t('Read a recipe with AI'), (b, close) => {
    const ta = h('textarea', { rows: 9, class: 'prog-text', placeholder: t('Paste or type the recipe, e.g.\n500 g lamb shoulder\n2 onions\n1 cup dried kidney beans\n3 bunches of herbs\n4 tbsp oil'), 'aria-label': t('The recipe') });
    const go = async ({ image = null } = {}) => {
      const { hasAiKey, aiKeySheet } = await import('./ai.js');
      if (!hasAiKey()) return aiKeySheet(() => {});
      if (!image && !ta.value.trim()) return toast(t('Paste or type the recipe first, or pick a photo of it.'), 'warn');
      readIt({ food: foodName(f), text: image ? '' : ta.value, image, closeInput: close, done });
    };
    const gallery = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async e => {
      const file = e.target.files && e.target.files[0]; e.target.value = '';
      if (!file) return;
      const { fileToJpeg } = await import('./ai-food.js');
      let jpg; try { jpg = await fileToJpeg(file, 1600); } catch { return toast(t('This photo could not be opened. Try another one.'), 'warn'); }
      go({ image: jpg.b64 });
    } });
    add(b, h('p', { class: 'muted' }, t('Paste a recipe from a website or a message, type it the way your family makes it, or pick a photo of a cookbook page. The AI finds every ingredient in the app\'s food list and turns cups and spoons into grams.')),
      ta,
      h('button', { class: 'btn primary block', onclick: () => go() }, t('🤖 Read with AI')),
      h('button', { class: 'btn ghost block', onclick: () => gallery.click() }, t('📷 Photo of a recipe')), gallery,
      h('p', { class: 'muted small' }, t('Uses your API key (about 1-3 cents). Nothing is saved until you check the list and tap Save.')));
    setTimeout(() => ta.focus(), 250);
  }, { full: true });
}
function readIt({ food, text, image, closeInput, done }) {
  const ctl = new AbortController();
  let closeWait = () => {};
  sheet(t('Reading your recipe…'), (b, c) => {
    closeWait = c;
    add(b, h('p', { class: 'muted', id: 'rc-status' }, t('The AI is reading the recipe and looking up each ingredient. This takes 10-40 seconds.')),
      h('button', { class: 'btn ghost block', onclick: () => { ctl.abort(); c(); } }, t('Stop')));
  }, { onClose: () => ctl.abort() });
  (async () => {
    const [{ aiReadRecipe }, ai] = await Promise.all([import('./ai-recipe.js'), import('./ai.js')]);
    try {
      const res = await aiReadRecipe({ food, text, image, signal: ctl.signal, onStatus: n => {
        const el = document.getElementById('rc-status');
        if (el && n === 'search_foods') el.textContent = t('Looking up the ingredients…');
      } });
      if (ctl.signal.aborted) return;
      closeWait();
      if (!res.items.length) return toast(res.said ? res.said.slice(0, 200) : t('The AI found no recipe here.'), 'warn');
      closeInput(); done(res);
    } catch (err) {
      if (ctl.signal.aborted) return;
      closeWait();
      const msg = ai.aiErrorText(err, ai.AnthropicCls());
      if (msg) toast(msg, 'warn');
    }
  })();
}

// search a food + its raw grams (also used by Tools → Recipe builder)
export function pickIngredient(done) {
  sheet(t('Add ingredient'), (b, close) => {
    const q = h('input', { type: 'search', placeholder: t('Search food'), autocomplete: 'off' }), list = h('div', { class: 'results' });
    const show = () => {
      const r = q.value.trim() ? searchFoods(q.value, 25) : [];
      list.replaceChildren(...r.filter(f => f.n && f.n.kcal != null && !f.perPortion).map(f => h('button', { class: 'row tap', onclick: () => amount(f) },
        h('div', { class: 'grow' }, h('div', { class: 'nm' }, foodName(f)), h('div', { class: 'muted small' }, t('{kcal} kcal per 100 g', { kcal: fmt(f.n.kcal) }))))));
    };
    const amount = f => {
      const g = numInput(f.portion && f.portion.g ? String(f.portion.g) : '100', { inputMode: 'numeric', 'aria-label': t('Grams') });
      let added = false; // a double tap must not add the ingredient twice
      list.replaceChildren(h('div', { class: 'nm' }, foodName(f)), field(t('Raw weight (g)'), g),
        h('button', { class: 'btn primary block', onclick: () => { if (added) return; const v = gramsOf(g.value); if (!(v >= 1 && v <= 20000)) return toast(t('Enter an amount between 1 and 20000 g.'), 'warn'); added = true; close(); done(f, v); } }, t('Add')));
      setTimeout(() => { g.focus(); g.select(); }, 100);
    };
    q.addEventListener('input', show);
    add(b, q, list);
    setTimeout(() => q.focus(), 250);
  }, { full: true });
}

// "Ghormeh sabzi · Mom's" (the recipe name is the user's own text: isolated so RTL never mixes it up)
export const withRecipeName = (name, r) => (r ? `${name} · ${iso(r.name)}` : name);
export const recipeCount = key => recipesOf(key).length;
export const recipeHint = key => { const n = recipeCount(key); return n ? tn(n, '{n} own recipe', '{n} own recipes') : ''; };
