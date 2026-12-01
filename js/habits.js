// Water & supplements tracker (owner, 0.10.0): glasses of water toward a daily goal, creatine, vitamins and any
// number of the user's own items ("Fish oil", "Protein shake"...). Each one can be switched on or off.
// Small version on Progress (habitsMini, always today), full version on Food (habitsCard, the Food day), setup sheet
// (habitsSheet). Counts per day: habitLog store { date, c: { id: count } }. Pixel art: data/habit-icons.json.
import { h, db, fmt, num, today, settings, saveSettings } from './core.js';
import { sheet, toast, numInput, confirmBox } from './ui.js';
import { refresh } from './app.js';
import { native, pushWidgets } from './native.js';

/* ---------- pixel art ---------- */
let icons = null;
const urls = new Map();
export const OWN_ICONS = [['pill', 'Pill'], ['drop', 'Oil drop'], ['shaker', 'Shaker'], ['heart', 'Heart'], ['star', 'Star'], ['leaf', 'Leaf'], ['tooth', 'Tooth'], ['vitamins', 'Pill bottle'], ['creatine', 'Tub']];
export async function loadHabitIcons() {
  if (icons) return;
  try { icons = (await (await fetch('data/habit-icons.json')).json()).icons; } catch { /* try again next time */ }
}
// frac (0-1) = how full the water glass is; other icons ignore it.
export function habitIconUrl(name, frac = 1) {
  const d = icons && icons[name];
  if (!d) return '';
  // any water at all shows at least a little in the glass (with a big goal 1 glass would round down to empty)
  let lvl = d.fill ? Math.round(Math.max(0, Math.min(1, frac)) * 12) : 12;
  if (d.fill && frac > 0 && lvl === 0) lvl = 1;
  const key = name + ':' + lvl;
  if (urls.has(key)) return urls.get(key);
  const c = document.createElement('canvas'); c.width = c.height = 16;
  const g = c.getContext('2d');
  const wrows = d.fill ? d.rows.map((r, y) => (r.includes(d.fill) ? y : -1)).filter(y => y >= 0) : [];
  const n = Math.max(lvl ? 1 : 0, Math.round(lvl / 12 * wrows.length)), filled = new Set(wrows.slice(wrows.length - n)), top = n ? wrows[wrows.length - n] : -1;
  d.rows.forEach((row, y) => [...row].forEach((ch, x) => {
    let col = d.palette[ch];
    if (d.fill && ch === d.fill) col = y === top ? d.top : filled.has(y) ? d.water : d.empty;
    if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); }
  }));
  const u = c.toDataURL(); urls.set(key, u); return u;
}
const pic = (hb, n, cls) => {
  const done = n >= hb.goal;
  const u = habitIconUrl(hb.icon, hb.id === 'water' ? n / hb.goal : 1);
  return h('span', { class: 'hpic ' + cls + (hb.id !== 'water' && !done ? ' todo' : '') + (done ? ' done' : '') },
    u ? h('img', { src: u, alt: '' }) : null, done && hb.id !== 'water' ? h('i', { class: 'hcheck', 'aria-hidden': 'true' }, '✓') : null);
};

/* ---------- data ---------- */
// What one dose of a supplement contains (owner 0.12.5: "this is my vitamin" — Solaray Multi-Vita-Min Spektro,
// label photographed 1 Dec 2026, "Næringsindhold 1 kapsel"; minerals matched to their names by the %RI column).
// Every time Vitamins is ticked (app or widget), one capsule is added to that day's Vitamins & minerals on Food.
// Keys = the food database's nutrient keys (same units); `extra` = nutrients the food database does not track.
export const PILLS = {
  spektro: {
    name: 'Solaray Spektro', dose: '1 capsule',
    n: { vitA: 300, vitD: 10, vitE: 30, vitK: 25, vitC: 90, vitB1: 2.4, vitB2: 2.9, niacin: 10, vitB6: 3.0, folate: 230, vitB12: 10,
         calcium: 200, magnesium: 90, iron: 5.0, zinc: 4.0, selenium: 32 },
    extra: [['Biotin', 56, 'µg', 50], ['Pantothenic acid (B5)', 4.7, 'mg', 6], ['Copper', 0.5, 'mg', 1], ['Manganese', 1.6, 'mg', 2], ['Chromium', 63, 'µg', 40]],
  },
};
// The Vitamins item counts as Spektro unless switched to "nothing" in the setup sheet.
export const pillOf = hb => (hb && hb.id === 'vitamins' ? PILLS[hb.contents === undefined ? 'spektro' : hb.contents] || null : null);
// Supplements taken on a day, as nutrient totals: { n: {vitC: 90...}, extra: [[label, amount, unit, ref]], taken: [{name, count, dose}] }
export async function pillsOn(date) {
  const c = await habitDay(date), out = { n: {}, extra: [], taken: [] };
  for (const hb of allHabits()) {
    const pill = pillOf(hb), k = c[hb.id] || 0;
    if (!pill || !hb.on || k <= 0) continue;
    out.taken.push({ name: pill.name, count: k, dose: pill.dose });
    for (const [key, v] of Object.entries(pill.n)) out.n[key] = (out.n[key] || 0) + v * k;
    for (const [label, v, unit, ref] of pill.extra) out.extra.push([label, v * k, unit, ref]);
  }
  return out;
}

export const allHabits = () => settings.habits || [];
export const activeHabits = () => allHabits().filter(x => x.on);
const isOnce = hb => hb.id !== 'water' && hb.goal === 1;
export async function habitDay(date) { const r = await db.get('habitLog', date); return (r && r.c) || {}; }
// Every change goes through one queue: read, decide and save happen one after another, so quick taps (or a widget
// sync at the same moment) can never work from an old count or overwrite each other.
let queue = Promise.resolve();
function change(date, id, decide) {
  const run = queue.then(async () => {
    const r = (await db.get('habitLog', date)) || { date, c: {} };
    const before = r.c[id] || 0;
    const after = Math.max(0, Math.min(99, Math.round(decide(before))));
    if (after !== before) { r.c[id] = after; await db.put('habitLog', r); pushWidgets(); }
    return { before, after };
  });
  queue = run.catch(() => {});
  return run;
}
export const bump = async (date, id, delta) => (await change(date, id, n => n + delta)).after;

const litres = ml => fmt(ml / 1000, 2).replace(/(\.\d)0$/, '$1');
export function habitLine(hb, n, date = today()) {
  const t = date === today() ? ' today' : '';
  if (hb.id === 'water') return `${n} of ${hb.goal} glass${hb.goal === 1 ? '' : 'es'} · ${litres(n * hb.ml)} of ${litres(hb.goal * hb.ml)} L`;
  if (hb.goal === 1) return n >= 1 ? 'Taken' + t : 'Not taken' + (t ? ' yet' : '');
  return `${n} of ${hb.goal}${t}`;
}

// One tap: water +1 glass; a once-a-day item switches done/not done; "x times a day" items count up to their goal.
// The decision uses the count at the moment of saving, not the one on screen.
async function tapHabit(date, hb) {
  const { before, after } = await change(date, hb.id, n => (hb.id === 'water' ? n + 1 : isOnce(hb) ? (n >= 1 ? 0 : 1) : Math.min(hb.goal, n + 1)));
  if (after === before && hb.id !== 'water') toast(`${hb.name}: all ${hb.goal} done${date === today() ? ' for today' : ''}.`);
  else if (after > before) celebrate(date, hb, after);
  refresh();
}
async function celebrate(date, hb, now) {
  if (now !== hb.goal) return;
  const c = await habitDay(date);
  const all = activeHabits().every(x => (c[x.id] || 0) >= x.goal);
  const day = date === today() ? ' for today' : '';
  if (all && activeHabits().length > 1) toast(`Everything ticked off${day} ✨`);
  else if (hb.id === 'water') toast('💧 Water goal reached!');
}

/* ---------- small version (Progress: always today) ---------- */
export async function habitsMini() {
  await loadHabitIcons();
  const list = activeHabits();
  if (!list.length) {
    if (settings.habitsSetUp) return null;
    return h('section', { class: 'card habit-setup' },
      h('div', { class: 'row gap' },
        h('span', { class: 'hpic mid' }, h('img', { src: habitIconUrl('glass', 0.6), alt: '' })),
        h('div', { class: 'grow' }, h('b', {}, 'Water & supplements'), h('p', { class: 'muted small' }, 'Count glasses of water, tick off creatine and vitamins, or add your own.')),
        h('button', { class: 'btn soft', onclick: () => habitsSheet() }, 'Set up')));
  }
  const c = await habitDay(today());
  return h('section', { class: 'card' },
    h('div', { class: 'lbl' }, h('span', {}, 'Water & supplements'), h('button', { class: 'link small hedit', onclick: () => habitsSheet() }, 'Edit')),
    h('div', { class: 'htiles' }, list.map(hb => {
      const n = c[hb.id] || 0;
      const what = hb.id === 'water' ? 'Tap to add a glass' : isOnce(hb) ? (n ? 'Tap to undo' : 'Tap to tick off') : n >= hb.goal ? 'Done for today' : 'Tap to add one';
      // today() at the moment of the tap: a screen left open past midnight counts for the new day
      return h('button', { class: 'htile', 'aria-label': `${hb.name}: ${habitLine(hb, n)}. ${what}`, onclick: () => tapHabit(today(), hb) },
        pic(hb, n, 'mid'), h('span', { class: 'hname' }, hb.name),
        h('span', { class: 'hcount num' }, isOnce(hb) ? (n ? 'Done' : 'Tap') : `${n}/${hb.goal}`));
    })));
}

/* ---------- full version (Food: the day being looked at) ---------- */
export async function habitsCard(date) {
  await loadHabitIcons();
  const list = activeHabits();
  if (!list.length) return null;
  const c = await habitDay(date);
  return h('section', { class: 'card habits' },
    h('div', { class: 'lbl' }, h('span', {}, 'Water & supplements'), h('button', { class: 'link small hedit', onclick: () => habitsSheet() }, 'Edit')),
    list.map(hb => {
      const n = c[hb.id] || 0, water = hb.id === 'water';
      return h('div', { class: 'hrow' },
        pic(hb, n, 'big'),
        h('div', { class: 'grow' }, h('b', {}, hb.name), h('div', { class: 'muted small num' }, habitLine(hb, n, date)),
          // the multivitamin counts in the day's Vitamins & minerals: say so where it is ticked
          pillOf(hb) && n ? h('div', { class: 'pill-added' }, `💊 ${n > 1 ? n + ' × ' : ''}${pillOf(hb).name} added to the vitamins`) : null),
        isOnce(hb)
          ? h('button', { class: 'btn ' + (n ? 'soft' : 'primary'), 'aria-pressed': n ? 'true' : 'false', 'aria-label': `${hb.name}: ${n ? 'taken, tap to undo' : 'take'}`, onclick: () => tapHabit(date, hb) }, n ? '✓ Taken' : 'Take')
          : [h('button', { class: 'round', 'aria-label': water ? 'One glass less' : `${hb.name}: one less`, disabled: !n, onclick: async () => { await bump(date, hb.id, -1); refresh(); } }, '−'),
            h('button', { class: 'round plus', 'aria-label': water ? 'Add a glass' : `${hb.name}: one more`, disabled: !water && n >= hb.goal, onclick: () => tapHabit(date, hb) }, '+')]);
    }));
}

/* ---------- setup sheet ---------- */
export async function habitsSheet() {
  await loadHabitIcons();
  let list = allHabits().map(x => ({ ...x }));
  const save = async () => { await saveSettings({ habits: list.map(x => ({ ...x })), habitsSetUp: true }); pushWidgets(); };
  sheet('Water & supplements', (b, close) => {
    const body = h('div', { class: 'hsetup' });
    const goalIn = (hb, label) => {
      const inp = numInput(hb.goal, { inputMode: 'numeric', 'aria-label': label, class: 'small-in', onchange: async e => {
        const v = Math.round(num(e.target.value));
        if (v >= 1 && v <= 50) { hb.goal = v; await save(); draw(); } else { e.target.value = hb.goal; toast('Use a number from 1 to 50', 'warn'); }
      } });
      return h('label', { class: 'hfield' }, h('span', {}, label), inp);
    };
    const rows = h('div', {});
    const draw = () => rows.replaceChildren(...list.map(hb => {
      const own = !['water', 'creatine', 'vitamins'].includes(hb.id);
      const toggle = h('input', { type: 'checkbox', checked: hb.on, 'aria-label': `Track ${hb.name}`, onchange: async e => { hb.on = e.target.checked; await save(); draw(); } });
      return h('div', { class: 'hset' + (hb.on ? ' on' : '') },
        h('label', { class: 'check-row' }, toggle, h('span', { class: 'hpic small' }, h('img', { src: habitIconUrl(hb.icon, 0.7), alt: '' })), h('b', { class: 'grow' }, hb.name),
          own ? h('button', { class: 'hremove danger-text', 'aria-label': `Remove ${hb.name}`, onclick: async ev => { ev.preventDefault(); if (await confirmBox(`Remove "${hb.name}" from your list?`, 'Remove')) { list = list.filter(x => x !== hb); await save(); draw(); } } }, 'Remove') : null),
        hb.on && hb.id === 'water' ? h('div', { class: 'hopts' },
          goalIn(hb, 'Glasses a day'),
          h('div', { class: 'hfield col' }, h('span', {}, 'Glass size'),
            h('div', { class: 'seg wrap2', role: 'group', 'aria-label': 'Glass size' },
              [250, 330, 500].map(ml => h('button', { class: hb.ml === ml ? 'on' : '', 'aria-pressed': hb.ml === ml ? 'true' : 'false', onclick: async () => { hb.ml = ml; await save(); draw(); } }, ml + ' ml')),
              numInput([250, 330, 500].includes(hb.ml) ? '' : hb.ml, { inputMode: 'numeric', placeholder: 'ml', 'aria-label': 'Other glass size in ml', class: 'small-in' + ([250, 330, 500].includes(hb.ml) ? '' : ' on'), onchange: async e => {
                const v = Math.round(num(e.target.value));
                if (v >= 50 && v <= 2000) { hb.ml = v; await save(); draw(); } else { e.target.value = [250, 330, 500].includes(hb.ml) ? '' : hb.ml; toast('Glass size must be 50–2000 ml', 'warn'); }
              } }))),
          h('p', { class: 'muted small' }, `Goal: ${litres(hb.goal * hb.ml)} litres a day.`)) : null,
        hb.on && hb.id !== 'water' ? h('div', { class: 'hopts' }, goalIn(hb, 'Times a day'),
          hb.id === 'vitamins' ? h('div', { class: 'hfield col' }, h('span', {}, 'What\'s in it'),
            h('div', { class: 'seg wrap2', role: 'group', 'aria-label': 'What is in your vitamins' },
              [['spektro', 'Solaray Spektro'], ['none', 'Nothing, just tick it']].map(([k, label]) => { const cur = hb.contents === undefined ? 'spektro' : hb.contents;
                return h('button', { class: cur === k ? 'on' : '', 'aria-pressed': cur === k ? 'true' : 'false', onclick: async () => { hb.contents = k; await save(); draw(); } }, label); })),
            h('p', { class: 'muted small' }, pillOf(hb) ? 'Each capsule you tick off is added to the day\'s Vitamins & minerals on Food.' : 'Ticking it off only counts it.')) : null) : null);
    }));

    // "Add your own" is built once, so typing a name survives switching other items on and off
    let icon = 'pill';
    const name = h('input', { type: 'text', placeholder: 'e.g. Fish oil, Protein shake', maxLength: 24, 'aria-label': 'Name' });
    const times = numInput(1, { inputMode: 'numeric', 'aria-label': 'Times a day', class: 'small-in' });
    const pick = h('div', { class: 'hicons', role: 'group', 'aria-label': 'Picture' });
    const drawPick = () => pick.replaceChildren(...OWN_ICONS.map(([ic, label]) => h('button', { class: 'hicon' + (ic === icon ? ' on' : ''), 'aria-label': label, 'aria-pressed': ic === icon ? 'true' : 'false', onclick: () => { icon = ic; drawPick(); } },
      h('img', { src: habitIconUrl(ic), alt: '' }))));
    drawPick();
    const addTyped = async () => {
      const nm = name.value.trim();
      if (!nm) return false;
      if (list.some(x => x.name.toLowerCase() === nm.toLowerCase())) { toast(`"${nm}" is already on the list`, 'warn'); return null; }
      const goal = Math.max(1, Math.min(50, Math.round(num(times.value)) || 1));
      list.push({ id: 'h' + Date.now().toString(36), name: nm, on: true, goal, icon });
      await save(); draw();
      name.value = ''; times.value = 1; icon = 'pill'; drawPick();
      return true;
    };
    const addBox = h('div', { class: 'hadd' },
      h('b', {}, 'Add your own'),
      h('label', { class: 'hfield' }, h('span', {}, 'Name'), name),
      h('label', { class: 'hfield' }, h('span', {}, 'Times a day'), times),
      h('div', { class: 'hfield col' }, h('span', {}, 'Picture'), pick),
      h('button', { class: 'btn primary block', onclick: async () => { const r = await addTyped(); if (r === false) { toast('Type a name first', 'warn'); name.focus(); } } }, '+ Add'));

    body.append(h('p', { class: 'muted small' }, 'Switch on what you want to track. It shows on the Progress and Food screens and in the "Water & supplements" home-screen widget.'), rows, addBox);
    draw();
    // a typed name that was never added with "+ Add" is added on Done instead of being thrown away
    b.append(body, h('button', { class: 'btn primary block', onclick: async () => { if ((await addTyped()) !== null) close(); } }, 'Done'));
  }, { onClose: () => { if (!settings.habitsSetUp) saveSettings({ habitsSetUp: true }); refresh(); } });
}

/* ---------- taps made on the home-screen widget (Android app 1.2+) ---------- */
// The widget logs taps on the phone itself (so it works without opening the app); the app adds them here.
// App 1.3+: peek first, then confirm each saved change (ackHabitTaps), so nothing is lost if the app closes halfway.
const okDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s);
export async function syncWidgetTaps() {
  if (!native) return false;
  const twoStep = !!(native.peekHabitTaps && native.ackHabitTaps);
  if (!twoStep && !native.takeHabitTaps) return false;
  let raw; try { raw = twoStep ? native.peekHabitTaps() : native.takeHabitTaps(); } catch { return false; }
  let o; try { o = JSON.parse(raw || '{}'); } catch { return false; }
  if (!o || typeof o !== 'object') return false;
  let any = false;
  for (const [date, counts] of Object.entries(o)) {
    if (!okDate(date) || !counts || typeof counts !== 'object') continue;
    for (const [id, d] of Object.entries(counts)) {
      if (!Number.isInteger(d) || !d) continue;
      await bump(date, id, d);
      if (twoStep) { try { native.ackHabitTaps(date, id, d); } catch { /* older app */ } }
      any = true;
    }
  }
  return any;
}
