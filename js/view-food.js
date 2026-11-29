// Food screen: daily calorie + macro tracking, food search, vitamins and minerals.
import { h, add, db, fmt, num, today, addDays, niceDate, settings, sumNutrients, entryNutrients, syncQuests } from './core.js';
import { data, searchFoods, foodName, foodAlt, fridaName, portionLabel, foodIconUrl, customFoodRow } from './data.js';
import { sheet, bar, field, numInput, toast, confirmBox } from './ui.js';
import { refresh, state } from './app.js';

const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
// EU reference daily intakes for adults
const MICROS = [
  ['fibre', 'Fibre', 25], ['sugar', 'Sugars', 0], ['satFat', 'Saturated fat', 0], ['salt', 'Salt', 6],
  ['vitA', 'Vitamin A', 800], ['vitD', 'Vitamin D', 5], ['vitE', 'Vitamin E', 12], ['vitK', 'Vitamin K', 75], ['vitC', 'Vitamin C', 80],
  ['vitB1', 'Thiamin (B1)', 1.1], ['vitB2', 'Riboflavin (B2)', 1.4], ['niacin', 'Niacin (B3)', 16], ['vitB6', 'Vitamin B6', 1.4], ['folate', 'Folate', 200], ['vitB12', 'Vitamin B12', 2.5],
  ['calcium', 'Calcium', 800], ['iron', 'Iron', 14], ['magnesium', 'Magnesium', 375], ['zinc', 'Zinc', 10], ['potassium', 'Potassium', 2000], ['phosphorus', 'Phosphorus', 700], ['selenium', 'Selenium', 55], ['iodine', 'Iodine', 150],
];
const icon = f => { const u = f && foodIconUrl(f); return u ? h('img', { class: 'px', src: u, alt: '' }) : h('span', { class: 'px ph' }); };

export async function foodView(root) {
  const date = state.foodDate;
  const entries = await db.by('foodLog', 'date', date);
  const tot = sumNutrients(entries);
  const left = settings.kcal - (tot.kcal || 0);

  add(root, 
    h('div', { class: 'datebar' },
      h('button', { class: 'ibtn', onclick: () => { state.foodDate = addDays(date, -1); refresh(); }, 'aria-label': 'Previous day' }, '‹'),
      h('button', { class: 'dlabel', onclick: () => { state.foodDate = today(); refresh(); } }, niceDate(date)),
      h('button', { class: 'ibtn', onclick: () => { state.foodDate = addDays(date, 1); refresh(); }, 'aria-label': 'Next day' }, '›')),

    h('section', { class: 'panel' },
      h('div', { class: 'ptag' }, 'ENERGY'),
      h('div', { class: 'kcal-row' },
        h('div', {}, h('b', { class: 'big' }, fmt(tot.kcal || 0)), h('span', {}, ` / ${fmt(settings.kcal)} kcal`)),
        h('div', { class: 'left' + (left < 0 ? ' neg' : '') }, left >= 0 ? `${fmt(left)} left` : `${fmt(-left)} over`)),
      bar(tot.kcal || 0, settings.kcal, 'kcal'),
      h('div', { class: 'macros' },
        [['protein', 'Protein', 'p'], ['carbs', 'Carbs', 'c'], ['fat', 'Fat', 'f']].map(([k, label, cls]) => h('div', { class: 'macro' },
          h('div', { class: 'mrow' }, h('span', {}, label), h('b', {}, `${fmt(tot[k] || 0)} / ${settings[k]} g`)),
          bar(tot[k] || 0, settings[k], cls)))),
      h('button', { class: 'link', onclick: () => microSheet(tot) }, 'Vitamins & minerals ›')),

    MEALS.map(meal => {
      const list = entries.filter(e => e.meal === meal);
      const kc = sumNutrients(list).kcal || 0;
      return h('section', { class: 'panel meal' },
        h('div', { class: 'ptag' }, meal.toUpperCase(), h('span', { class: 'mk' }, list.length ? `${fmt(kc)} kcal` : '')),
        list.map(e => {
          const n = entryNutrients(e);
          return h('button', { class: 'item', onclick: () => amountSheet({ entry: e }) },
            icon(data.foodByKey.get(e.foodKey) || { en: e.name, group: '' }),
            h('div', { class: 'grow' }, h('div', { class: 'iname' }, e.name), h('div', { class: 'isub' }, `${fmt(e.grams)} g · P ${fmt(n.protein || 0)} · C ${fmt(n.carbs || 0)} · F ${fmt(n.fat || 0)}`)),
            h('b', { class: 'ikcal' }, fmt(n.kcal || 0)));
        }),
        h('button', { class: 'add', onclick: () => searchSheet(meal, date) }, '+ Add food'));
    }));
}

async function recentFoods() {
  const all = await db.all('foodLog');
  const seen = new Map();
  for (const e of all.sort((a, b) => b.id - a.id)) { if (!seen.has(e.foodKey) && data.foodByKey.has(e.foodKey)) seen.set(e.foodKey, e.grams); if (seen.size >= 15) break; }
  return [...seen].map(([k, grams]) => ({ f: data.foodByKey.get(k), grams }));
}

function searchSheet(meal, date) {
  sheet(`Add to ${meal}`, async (b, close) => {
    const da = settings.lang === 'da';
    let mode = 'everyday', cat = data.categories[0] ? data.categories[0].key : '';
    const q = h('input', { type: 'search', placeholder: 'Search food (English or Danish)', autocomplete: 'off' });
    const list = h('div', { class: 'results' });
    const recents = await recentFoods();
    const row = (f, grams) => h('button', { class: 'item', onclick: () => amountSheet({ food: f, meal, date, grams, after: close }) },
      icon(f),
      h('div', { class: 'grow' }, h('div', { class: 'iname' }, foodName(f)), h('div', { class: 'isub' }, [foodAlt(f), `P ${fmt(f.n.protein || 0, 1)} · C ${fmt(f.n.carbs || 0, 1)} · F ${fmt(f.n.fat || 0, 1)}`].filter(Boolean).join(' · '))),
      h('b', { class: 'ikcal' }, fmt(f.n.kcal || 0), h('small', {}, '/100g')));
    const modeChips = h('div', { class: 'chips' });
    const drawModes = () => modeChips.replaceChildren(
      h('button', { class: 'chip' + (mode === 'everyday' ? ' on' : ''), onclick: () => { mode = 'everyday'; drawModes(); draw(); } }, `Everyday foods (${data.everyday.length})`),
      h('button', { class: 'chip' + (mode === 'all' ? ' on' : ''), onclick: () => { mode = 'all'; drawModes(); draw(); } }, `All foods (${fmt(data.foods.length)})`));
    const draw = () => {
      list.replaceChildren();
      const text = q.value.trim();
      if (!text) {
        if (recents.length) add(list, h('div', { class: 'sub' }, 'RECENT'), recents.slice(0, 8).map(r => row(r.f, r.grams)));
        if (mode === 'everyday') {
          const mine = data.foods.filter(f => f.custom);
          const cats = [...data.categories, ...(mine.length ? [{ key: 'mine', da: 'Mine egne', en: 'My own foods' }] : [])];
          add(list, h('div', { class: 'sub' }, 'BROWSE'),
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
          if (more.length) add(list, h('div', { class: 'sub' }, res.length ? 'MORE IN ALL FOODS' : 'NOT IN EVERYDAY FOODS · FROM ALL FOODS'), more.map(f => row(f)));
        } else {
          add(list, h('button', { class: 'link', onclick: () => { mode = 'all'; drawModes(); draw(); } }, `Search all ${fmt(data.foods.length)} foods for "${text}" ›`));
        }
      } else {
        const res = searchFoods(text);
        add(list, res.length ? res.map(f => row(f)) : h('div', { class: 'empty' }, `Nothing found for "${text}".`));
      }
      add(list, h('button', { class: 'add', onclick: () => customFoodSheet(q.value.trim(), f => amountSheet({ food: f, meal, date, after: close })) }, '+ Create my own food'));
    };
    q.addEventListener('input', draw);
    drawModes();
    add(b, q, modeChips, list); draw();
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
      close(); after && after(); await syncQuests(entry ? entry.date : date); refresh();
    };
    add(b, 
      h('div', { class: 'item flat' }, icon(f), h('div', { class: 'grow' }, h('div', { class: 'iname' }, entry ? entry.name : foodName(f)), h('div', { class: 'isub' }, `${fmt(per.kcal || 0)} kcal per 100 g`), f.n ? h('div', { class: 'isub' }, 'Data: ' + fridaName(f)) : null)),
      field('Amount (grams)', g),
      h('div', { class: 'chips' }, f.portion ? h('button', { class: 'chip on', onclick: () => { g.value = f.portion.g; upd(); } }, portionLabel(f)) : null, [50, 100, 150, 200, 250, 500].map(v => h('button', { class: 'chip', onclick: () => { g.value = v; upd(); } }, v + ' g'))),
      out,
      h('div', { class: 'row gap' },
        entry ? h('button', { class: 'btn danger', onclick: async () => { await db.del('foodLog', entry.id); close(); await syncQuests(entry.date); refresh(); } }, 'Delete') : null,
        h('button', { class: 'btn primary grow', onclick: save }, entry ? 'Save' : 'Add')));
    upd();
    setTimeout(() => { g.focus(); g.select(); }, 250);
  });
}

function customFoodSheet(name, done) {
  sheet('My own food', (b, close) => {
    const nm = h('input', { type: 'text', value: name || '', placeholder: 'e.g. Mum\'s lasagne', maxLength: 60 });
    const kc = numInput(''), p = numInput(''), c = numInput(''), f = numInput('');
    add(b, h('p', { class: 'hint' }, 'Values per 100 g — copy them from the label on the package.'),
      field('Name', nm), h('div', { class: 'grid2' }, field('Calories (kcal)', kc), field('Protein (g)', p), field('Carbs (g)', c), field('Fat (g)', f)),
      h('button', { class: 'btn primary block', onclick: async () => {
        if (!nm.value.trim()) return toast('Give the food a name.', 'warn');
        const rec = { name: nm.value.trim(), per100g: { kcal: num(kc.value), protein: num(p.value), carbs: num(c.value), fat: num(f.value) } };
        rec.id = await db.put('customFoods', rec);
        const row = customFoodRow(rec); data.foods.push(row); data.foodByKey.set(row.key, row);
        close(); done(row);
      } }, 'Save food'));
  });
}

function microSheet(tot) {
  sheet('Vitamins & minerals', b => {
    add(b, h('p', { class: 'hint' }, 'Totals for this day compared with the EU daily reference for adults. Foods with no data for a nutrient count as zero, so real intake can be higher.'),
      MICROS.map(([k, label, ref]) => {
        const v = tot[k] || 0, unit = (data.units[k] || 'g').split(' ')[0];
        return h('div', { class: 'micro' },
          h('div', { class: 'mrow' }, h('span', {}, label), h('b', {}, `${fmt(v, v < 10 ? 1 : 0)} ${unit}` + (ref ? ` · ${fmt(v / ref * 100)}%` : ''))),
          ref ? bar(v, ref, k === 'salt' ? 'f' : 'ok') : null);
      }));
  }, { full: true });
}
