// Water & supplements tracker (owner, 0.10.0): glasses of water toward a daily goal, creatine, vitamins and any
// number of the user's own items ("Fish oil", "Protein shake"...). Each one can be switched on or off.
// Small version on Progress (habitsMini), full version on Food (habitsCard), setup sheet (habitsSheet).
// Counts per day: habitLog store { date, c: { id: count } }. Pixel art: data/habit-icons.json (tools/habit-icons).
import { h, db, fmt, num, today, settings, saveSettings } from './core.js';
import { sheet, toast, numInput, confirmBox } from './ui.js';
import { refresh } from './app.js';
import { native, pushWidgets } from './native.js';

/* ---------- pixel art ---------- */
let icons = null;
const urls = new Map();
export const OWN_ICONS = ['pill', 'drop', 'shaker', 'heart', 'star', 'leaf', 'tooth', 'vitamins', 'creatine'];
export async function loadHabitIcons() {
  if (icons) return;
  try { icons = (await (await fetch('data/habit-icons.json')).json()).icons; } catch { icons = {}; }
}
// frac (0-1) = how full the water glass is; other icons ignore it.
export function habitIconUrl(name, frac = 1) {
  const d = icons && icons[name];
  if (!d) return '';
  const lvl = d.fill ? Math.round(Math.max(0, Math.min(1, frac)) * 12) : 12, key = name + ':' + lvl;
  if (urls.has(key)) return urls.get(key);
  const c = document.createElement('canvas'); c.width = c.height = 16;
  const g = c.getContext('2d');
  const wrows = d.fill ? d.rows.map((r, y) => (r.includes(d.fill) ? y : -1)).filter(y => y >= 0) : [];
  const n = Math.round(lvl / 12 * wrows.length), filled = new Set(wrows.slice(wrows.length - n)), top = n ? wrows[wrows.length - n] : -1;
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
export const allHabits = () => settings.habits || [];
export const activeHabits = () => allHabits().filter(x => x.on);
export async function habitDay(date) { const r = await db.get('habitLog', date); return (r && r.c) || {}; }
export async function bump(date, id, delta) {
  const r = (await db.get('habitLog', date)) || { date, c: {} };
  r.c[id] = Math.max(0, Math.min(99, (r.c[id] || 0) + delta));
  await db.put('habitLog', r);
  pushWidgets();
  return r.c[id];
}
const litres = ml => fmt(ml / 1000, 2).replace(/(\.\d)0$/, '$1');
export function habitLine(hb, n) {
  if (hb.id === 'water') return `${n} of ${hb.goal} glass${hb.goal === 1 ? '' : 'es'} · ${litres(n * hb.ml)} of ${litres(hb.goal * hb.ml)} L`;
  if (hb.goal === 1) return n >= 1 ? 'Taken today' : 'Not taken yet';
  return `${n} of ${hb.goal} today`;
}

// One tap: water +1 glass; a once-a-day item switches done/not done; "x times a day" items count up to their goal.
async function tapHabit(date, hb, n) {
  if (hb.id !== 'water' && hb.goal === 1) {
    await bump(date, hb.id, n >= 1 ? -n : 1);
    if (n < 1) celebrate(date, hb, 1);
  } else if (hb.id !== 'water' && n >= hb.goal) {
    toast(`${hb.name} is done for today. Use − on the Food screen to take one back.`);
    return;
  } else {
    const now = await bump(date, hb.id, 1);
    // no message per glass (owner: nothing may cover the screen); the glass filling up is the feedback
    celebrate(date, hb, now);
  }
  refresh();
}
async function celebrate(date, hb, now) {
  if (now !== hb.goal) return;
  const c = await habitDay(date);
  const all = activeHabits().every(x => (c[x.id] || 0) >= x.goal);
  if (all && activeHabits().length > 1) toast('Everything ticked off for today ✨');
  else if (hb.id === 'water') toast('💧 Water goal reached!');
}

/* ---------- small version (Progress) ---------- */
export async function habitsMini(date = today()) {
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
  const c = await habitDay(date);
  return h('section', { class: 'card' },
    h('div', { class: 'lbl' }, h('span', {}, 'Water & supplements'), h('button', { class: 'link small', onclick: () => habitsSheet() }, 'Edit')),
    h('div', { class: 'htiles' }, list.map(hb => {
      const n = c[hb.id] || 0;
      return h('button', { class: 'htile', 'aria-label': `${hb.name}: ${habitLine(hb, n)}. Tap to ${hb.id === 'water' ? 'add a glass' : n >= hb.goal ? 'undo' : 'tick off'}`, onclick: () => tapHabit(date, hb, n) },
        pic(hb, n, 'mid'), h('span', { class: 'hname' }, hb.name),
        h('span', { class: 'hcount num' }, hb.goal === 1 && hb.id !== 'water' ? (n ? 'Done' : 'Tap') : `${n}/${hb.goal}`));
    })));
}

/* ---------- full version (Food) ---------- */
export async function habitsCard(date) {
  await loadHabitIcons();
  const list = activeHabits();
  if (!list.length) return null;
  const c = await habitDay(date);
  return h('section', { class: 'card habits' },
    h('div', { class: 'lbl' }, h('span', {}, 'Water & supplements'), h('button', { class: 'link small', onclick: () => habitsSheet() }, 'Edit')),
    list.map(hb => {
      const n = c[hb.id] || 0, once = hb.id !== 'water' && hb.goal === 1;
      return h('div', { class: 'hrow' },
        pic(hb, n, 'big'),
        h('div', { class: 'grow' }, h('b', {}, hb.name), h('div', { class: 'muted small num' }, habitLine(hb, n))),
        once
          ? h('button', { class: 'btn ' + (n ? 'soft' : 'primary'), 'aria-pressed': n ? 'true' : 'false', onclick: () => tapHabit(date, hb, n) }, n ? '✓ Taken' : 'Take')
          : [h('button', { class: 'round', 'aria-label': hb.id === 'water' ? 'One glass less' : `One ${hb.name} less`, disabled: !n, onclick: async () => { await bump(date, hb.id, -1); refresh(); } }, '−'),
            h('button', { class: 'round plus', 'aria-label': hb.id === 'water' ? 'Add a glass' : `Add one ${hb.name}`, onclick: () => tapHabit(date, hb, n) }, '+')]);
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
        const v = Math.round(num(e.target.value)); if (v >= 1 && v <= 50) { hb.goal = v; await save(); } else e.target.value = hb.goal; } });
      return h('label', { class: 'hfield' }, h('span', {}, label), inp);
    };
    const draw = () => body.replaceChildren(
      h('p', { class: 'muted small' }, 'Switch on what you want to track. It shows on the Progress and Food screens and in the "Water & supplements" home-screen widget.'),
      ...list.map(hb => {
        const own = !['water', 'creatine', 'vitamins'].includes(hb.id);
        const toggle = h('input', { type: 'checkbox', checked: hb.on, 'aria-label': `Track ${hb.name}`, onchange: async e => { hb.on = e.target.checked; await save(); draw(); } });
        return h('div', { class: 'hset' + (hb.on ? ' on' : '') },
          h('label', { class: 'check-row' }, toggle, h('span', { class: 'hpic small' }, h('img', { src: habitIconUrl(hb.icon, 0.7), alt: '' })), h('b', { class: 'grow' }, hb.name),
            own ? h('button', { class: 'link small danger-text', onclick: async ev => { ev.preventDefault(); if (await confirmBox(`Remove "${hb.name}"? Days you already ticked off stay in your history.`, 'Remove')) { list = list.filter(x => x !== hb); await save(); draw(); } } }, 'Remove') : null),
          hb.on && hb.id === 'water' ? h('div', { class: 'hopts' },
            goalIn(hb, 'Glasses a day'),
            h('div', { class: 'hfield' }, h('span', {}, 'Glass size'),
              h('div', { class: 'seg', role: 'group', 'aria-label': 'Glass size' },
                [250, 330, 500].map(ml => h('button', { class: hb.ml === ml ? 'on' : '', 'aria-pressed': hb.ml === ml ? 'true' : 'false', onclick: async () => { hb.ml = ml; await save(); draw(); } }, ml + ' ml')),
                numInput([250, 330, 500].includes(hb.ml) ? '' : hb.ml, { inputMode: 'numeric', placeholder: 'other', 'aria-label': 'Other glass size in ml', class: 'small-in', onchange: async e => {
                  const v = Math.round(num(e.target.value)); if (v >= 50 && v <= 2000) { hb.ml = v; await save(); draw(); } } }))),
            h('p', { class: 'muted small' }, `Goal: ${litres(hb.goal * hb.ml)} litres a day.`)) : null,
          hb.on && hb.id !== 'water' ? h('div', { class: 'hopts' }, goalIn(hb, 'Times a day')) : null);
      }),
      addForm());
    const addForm = () => {
      let icon = 'pill';
      const name = h('input', { type: 'text', placeholder: 'e.g. Fish oil, Protein shake', maxLength: 24, 'aria-label': 'Name' });
      const times = numInput(1, { inputMode: 'numeric', 'aria-label': 'Times a day', class: 'small-in' });
      const pick = h('div', { class: 'hicons', role: 'group', 'aria-label': 'Picture' });
      const drawPick = () => pick.replaceChildren(...OWN_ICONS.map(ic => h('button', { class: 'hicon' + (ic === icon ? ' on' : ''), 'aria-label': ic, 'aria-pressed': ic === icon ? 'true' : 'false', onclick: () => { icon = ic; drawPick(); } },
        h('img', { src: habitIconUrl(ic), alt: '' }))));
      drawPick();
      return h('div', { class: 'hadd' },
        h('b', {}, 'Add your own'),
        h('label', { class: 'hfield' }, h('span', {}, 'Name'), name),
        h('label', { class: 'hfield' }, h('span', {}, 'Times a day'), times),
        h('div', { class: 'hfield col' }, h('span', {}, 'Picture'), pick),
        h('button', { class: 'btn primary block', onclick: async () => {
          const nm = name.value.trim();
          if (!nm) { toast('Type a name first', 'warn'); name.focus(); return; }
          const goal = Math.max(1, Math.min(50, Math.round(num(times.value)) || 1));
          list.push({ id: 'h' + Date.now().toString(36), name: nm, on: true, goal, icon });
          await save(); draw(); toast(`${nm} added`);
        } }, '+ Add'));
    };
    draw();
    b.append(body, h('button', { class: 'btn primary block', onclick: () => { close(); } }, 'Done'));
  }, { onClose: () => { if (!settings.habitsSetUp) saveSettings({ habitsSetUp: true }); refresh(); } });
}

/* ---------- taps made on the home-screen widget (Android app 1.2+) ---------- */
// The widget logs taps on the phone itself (so it works without opening the app); the app adds them here.
export async function syncWidgetTaps() {
  if (!native || !native.takeHabitTaps) return false;
  let raw; try { raw = native.takeHabitTaps(); } catch { return false; }
  let o; try { o = JSON.parse(raw || '{}'); } catch { return false; }
  let any = false;
  for (const [date, counts] of Object.entries(o)) for (const [id, d] of Object.entries(counts)) if (d) { await bump(date, id, d); any = true; }
  return any;
}
