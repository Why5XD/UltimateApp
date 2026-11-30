// Train screen: next routine, routines, history, live workout logging, exercise library.
import { h, add, db, fmt, num, today, niceDate, settings, setScore, workoutVolume, exerciseHistory } from './core.js';
import { data, searchExercises, BODY_PARTS, MUSCLE_LABEL, muscleSvg, customExRow } from './data.js';
import { sheet, field, numInput, toast, confirmBox, lineChart, popup, header, card } from './ui.js';
import { refresh, startRest, openSettings } from './app.js';

const exOf = it => data.exById.get(it.exId) || { id: it.exId, name: it.name, primary: [], secondary: [], drawings: [], steps: [], tips: [], equipment: '' };
const thumb = ex => ex.drawings.length ? h('img', { class: 'draw thumb', src: ex.drawings[ex.drawings.length - 1], alt: '', loading: 'lazy' }) : h('div', { class: 'thumb mini', html: muscleSvg(ex.primary, ex.secondary, 44) });
const reduceMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Exercise animation: the two drawings play as a loop. The source marks them as "muscle relaxed" and
// "muscle tensed", which is not always the start and end of the movement (a squat starts standing),
// so they are not labelled start/end.
// Tap to pause. With "reduce motion" switched on in the phone settings, both positions show side by side.
function animation(ex, { small = false } = {}) {
  if (ex.drawings.length < 2) return null;
  if (reduceMotion() && !small) return h('div', { class: 'draw-pair' }, ex.drawings.map((d, i) => h('figure', {}, h('img', { class: 'draw', src: d, alt: `${ex.name}, position ${i + 1}` }), h('figcaption', {}, `Position ${i + 1}`))));
  const box = h('div', { class: 'anim' + (small ? ' small' : ''), role: 'img', 'aria-label': `${ex.name}, animated between its two positions` },
    h('img', { class: 'draw a', src: ex.drawings[0], alt: '' }),
    h('img', { class: 'draw b', src: ex.drawings[1], alt: '' }),
    small ? null : h('div', { class: 'paused-tag' }, 'Paused · tap to play'));
  if (!small) box.addEventListener('click', () => box.classList.toggle('paused'));
  return box;
}
const muscles = ex => ex.primary.map(m => MUSCLE_LABEL[m] || m).join(', ') || 'General';
const save = w => db.put('workouts', w);

async function lastSets(exId) { const hist = await exerciseHistory(exId); return hist.length ? hist[hist.length - 1].sets : null; }
async function newItem(exId) {
  const ex = data.exById.get(exId), last = await lastSets(exId);
  const sets = last ? last.map(s => ({ w: s.w, r: s.r, done: false })) : [{ w: '', r: '', done: false }, { w: '', r: '', done: false }, { w: '', r: '', done: false }];
  return { exId, name: ex ? ex.name : 'Exercise', sets };
}
async function startWorkout(name, exIds = []) {
  const w = { date: today(), start: Date.now(), name, items: [], finished: false };
  for (const id of exIds) if (data.exById.has(id)) w.items.push(await newItem(id));
  await save(w); refresh();
}

// The routine you have not done for the longest time is "next up".
export function nextRoutine(routines, done) {
  const lastDone = r => { const w = done.find(x => x.name === r.name); return w ? w.date : ''; };
  return [...routines].sort((a, b) => lastDone(a).localeCompare(lastDone(b)) || a.id - b.id)[0];
}

// Widget button "Start <routine>": start the next routine (or show the workout that is already running).
export async function startNext() {
  const all = await db.all('workouts');
  if (all.some(w => !w.finished)) return refresh();
  const done = all.filter(w => w.finished).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  const next = nextRoutine(await db.all('routines'), done);
  if (next) return startWorkout(next.name, next.exIds);
  return refresh();
}

export async function trainView(root) {
  const all = await db.all('workouts');
  const active = all.find(w => !w.finished);
  if (active) return activeView(root, active);
  const routines = await db.all('routines');
  const done = all.filter(w => w.finished).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  const next = nextRoutine(routines, done);
  const nextEx = next ? next.exIds.map(id => data.exById.get(id)).filter(Boolean) : [];

  add(root,
    header('Train', done.length ? `Last workout: ${niceDate(done[0].date)}` : 'No workouts yet', { gear: openSettings }),
    next ? h('section', { class: 'card next' },
      h('div', { class: 'lbl' }, h('span', {}, 'Next up')),
      h('div', { class: 'nextrow' },
        nextEx[0] ? (animation(nextEx[0], { small: true }) || thumb(nextEx[0])) : null,
        h('div', { class: 'grow' }, h('div', { class: 'nm big2' }, next.name), h('div', { class: 'muted small' }, nextEx.map(e => e.name).join(' · ')))),
      h('button', { class: 'btn primary block', onclick: () => startWorkout(next.name, next.exIds) }, `▶ Start ${next.name}`))
      : h('section', { class: 'card next' },
        h('div', { class: 'lbl' }, h('span', {}, 'Get started')),
        h('p', { class: 'muted' }, 'A routine is a saved list of exercises, like "Push day". Make one and every workout starts with one tap.'),
        h('button', { class: 'btn primary block', onclick: () => routineSheet() }, '+ Make a routine')),
    card('Routines', null,
      routines.map(r => h('div', { class: 'row' },
        h('button', { class: 'grow tap left', onclick: () => routineSheet(r) }, h('div', { class: 'nm' }, r.name), h('div', { class: 'muted small' }, `${r.exIds.length} exercise${r.exIds.length === 1 ? '' : 's'} · tap to edit`)),
        h('button', { class: 'round play', 'aria-label': `Start ${r.name}`, onclick: () => startWorkout(r.name, r.exIds) }, '▶'))),
      h('div', { class: 'row gap' },
        h('button', { class: 'btn ghost grow', onclick: () => routineSheet() }, '+ New routine'),
        h('button', { class: 'btn ghost grow', onclick: () => pickExercise(null, { browse: true }) }, 'Browse exercises'))),
    card('History', done.length > 6 ? `${done.length} workouts` : '',
      done.length ? done.slice(0, 6).map(w => historyRow(w)) : h('p', { class: 'muted' }, 'Your finished workouts show up here.'),
      done.length > 6 ? h('button', { class: 'link', onclick: () => sheet('All workouts', b => add(b, done.map(historyRow)), { full: true }) }, `See all ${done.length} workouts ›`) : null));
  root.fab = h('button', { class: 'fab', onclick: () => startWorkout('Workout') }, '＋ Empty workout');
}

function historyRow(w) {
  const v = workoutVolume(w);
  return h('button', { class: 'row tap', onclick: () => workoutSheet(w) },
    h('div', { class: 'grow' }, h('div', { class: 'nm' }, w.name), h('div', { class: 'muted small' }, `${niceDate(w.date)} · ${v.sets} sets`)),
    h('b', { class: 'num kc' }, `${fmt(v.volume)} kg`));
}

function activeView(root, w) {
  const mins = Math.max(0, Math.round((Date.now() - w.start) / 60000));
  const nameInp = h('input', { type: 'text', value: w.name, maxLength: 40, 'aria-label': 'Workout name', onchange: e => { w.name = e.target.value.trim() || 'Workout'; save(w); } });
  add(root, header('Workout', `In progress · ${mins} min`), h('section', { class: 'card live' },
    field('Name', nameInp),
    h('div', { class: 'row gap' },
      h('button', { class: 'btn danger', onclick: async () => { if (await confirmBox('Discard this workout? Nothing from it will be saved.', 'Discard')) { await db.del('workouts', w.id); refresh(); } } }, 'Discard'),
      h('button', { class: 'btn primary grow', onclick: () => finish(w) }, 'Finish workout'))));

  w.items.forEach((it, idx) => {
    const ex = exOf(it);
    const rows = h('div', { class: 'sets' });
    const drawRows = () => rows.replaceChildren(
      h('div', { class: 'set head' }, h('span', {}, 'Set'), h('span', {}, 'kg'), h('span', {}, 'Reps'), h('span', {}, '')),
      ...it.sets.map((s, i) => h('div', { class: 'set' + (s.done ? ' done' : '') },
        h('span', { class: 'sn' }, i + 1),
        numInput(s.w, { 'aria-label': `Set ${i + 1} weight`, placeholder: '0', oninput: e => { s.w = e.target.value; save(w); } }),
        numInput(s.r, { 'aria-label': `Set ${i + 1} reps`, inputMode: 'numeric', placeholder: '0', oninput: e => { s.r = e.target.value; save(w); } }),
        h('button', { class: 'check', 'aria-label': 'Mark set done', onclick: () => {
          if (!s.done && !num(s.r)) return toast('Enter the reps first.', 'warn');
          s.done = !s.done; save(w); drawRows(); if (s.done) startRest(settings.rest);
        } }, '✓'))));
    drawRows();
    add(root, h('section', { class: 'card exercise' },
      h('div', { class: 'ex-head' },
        h('button', { class: 'ex-open', onclick: () => exerciseSheet(ex) }, animation(ex, { small: true }) || thumb(ex), h('div', { class: 'grow' }, h('div', { class: 'nm' }, ex.name), h('div', { class: 'muted small' }, muscles(ex)))),
        h('button', { class: 'round small', 'aria-label': 'Remove exercise', onclick: async () => { if (await confirmBox(`Remove ${ex.name} from this workout?`, 'Remove')) { w.items.splice(idx, 1); await save(w); refresh(); } } }, '✕')),
      rows,
      h('div', { class: 'row gap' },
        h('button', { class: 'btn ghost grow', onclick: () => { const l = it.sets[it.sets.length - 1] || {}; it.sets.push({ w: l.w || '', r: l.r || '', done: false }); save(w); drawRows(); } }, '+ Add set'),
        h('button', { class: 'btn ghost', onclick: () => { if (it.sets.length < 2) return toast('An exercise needs at least one set. Use ✕ to remove the exercise.', 'warn'); it.sets.pop(); save(w); drawRows(); } }, '− Remove set'))));
  });
  add(root, h('button', { class: 'btn ghost block', onclick: () => pickExercise(async ex => { w.items.push(await newItem(ex.id)); await save(w); refresh(); }) }, '+ Add exercise'));
}

async function finish(w) {
  const { volume, sets } = workoutVolume(w);
  if (!sets) return toast('Tick at least one set as done before finishing.', 'warn');
  // keep only what was actually done
  w.items = w.items.map(it => ({ ...it, sets: it.sets.filter(s => s.done) })).filter(it => it.sets.length);
  const prs = [];
  for (const it of w.items) {
    const hist = await exerciseHistory(it.exId);
    const best = Math.max(...it.sets.map(setScore));
    if (hist.length && best > Math.max(...hist.map(x => x.score)) + 0.0001) prs.push(it);
  }
  w.finished = true; w.end = Date.now();
  await save(w);
  const mins = Math.max(1, Math.round((w.end - w.start) / 60000));
  await popup('Workout saved', [
    `${w.items.length} exercise${w.items.length === 1 ? '' : 's'} · ${sets} sets · ${fmt(volume)} kg lifted · ${mins} min`,
    ...prs.map(it => `★ New personal best: ${it.name}`),
  ], 'Done', prs.length ? '★' : '✓');
  refresh();
}

function workoutSheet(w) {
  sheet(w.name, (b, close) => {
    const v = workoutVolume(w);
    add(b, h('p', { class: 'muted' }, `${niceDate(w.date)} · ${v.sets} sets · ${fmt(v.volume)} kg lifted`),
      w.items.map(it => h('div', { class: 'row col' }, h('div', { class: 'nm' }, it.name), h('div', { class: 'muted small num' }, it.sets.map(s => `${fmt(num(s.w), 1)} × ${s.r}`).join('   ')))),
      h('div', { class: 'row gap' },
        h('button', { class: 'btn ghost grow', onclick: async () => { await db.put('routines', { name: w.name, exIds: w.items.map(i => i.exId) }); close(); toast('Saved as a routine.'); refresh(); } }, 'Save as routine'),
        h('button', { class: 'btn danger', onclick: async () => {
          if (!(await confirmBox('Delete this workout? This cannot be undone.'))) return;
          await db.del('workouts', w.id); close(); refresh();
        } }, 'Delete')));
  });
}

function routineSheet(r) {
  const cur = r ? { ...r, exIds: [...r.exIds] } : { name: '', exIds: [] };
  sheet(r ? 'Edit routine' : 'New routine', (b, close) => {
    const nm = h('input', { type: 'text', value: cur.name, placeholder: 'e.g. Push day', maxLength: 40 });
    const list = h('div');
    const draw = () => list.replaceChildren(...cur.exIds.map((id, i) => { const ex = data.exById.get(id); return ex ? h('div', { class: 'row' }, thumb(ex), h('div', { class: 'grow' }, h('div', { class: 'nm' }, ex.name)), h('button', { class: 'round small', 'aria-label': `Remove ${ex.name}`, onclick: () => { cur.exIds.splice(i, 1); draw(); } }, '✕')) : null; }).filter(Boolean));
    draw();
    add(b, field('Name', nm), list,
      h('button', { class: 'btn ghost block', onclick: () => pickExercise(ex => { cur.exIds.push(ex.id); draw(); }) }, '+ Add exercise'),
      h('div', { class: 'row gap' },
        r ? h('button', { class: 'btn danger', onclick: async () => { await db.del('routines', r.id); close(); refresh(); } }, 'Delete') : null,
        h('button', { class: 'btn primary grow', onclick: async () => {
          if (!nm.value.trim() || !cur.exIds.length) return toast('Add a name and at least one exercise.', 'warn');
          cur.name = nm.value.trim(); await db.put('routines', cur); close(); refresh();
        } }, 'Save routine')));
  }, { full: true });
}

export function pickExercise(onPick, { browse = false } = {}) {
  sheet(browse ? 'Exercises' : 'Choose exercise', (b, close) => {
    let part = 'All', equip = 'All';
    const q = h('input', { type: 'search', placeholder: `Search ${data.exercises.length} exercises`, autocomplete: 'off' });
    const chipRow = (items, get, set) => { const row = h('div', { class: 'chips scroll' }); const d = () => row.replaceChildren(...items.map(v => h('button', { class: 'chip' + (get() === v ? ' on' : ''), onclick: () => { set(v); d(); draw(); } }, v))); d(); return row; };
    const list = h('div', { class: 'results' });
    const draw = () => {
      const res = searchExercises(q.value.trim(), part, equip);
      list.replaceChildren(...(res.length ? res.map(ex => h('div', { class: 'row' },
        h('button', { class: 'ex-open', onclick: () => { if (browse) exerciseSheet(ex); else { close(); onPick(ex); } } }, thumb(ex), h('div', { class: 'grow' }, h('div', { class: 'nm' }, ex.name), h('div', { class: 'muted small' }, `${muscles(ex)} · ${ex.equipment}`))),
        browse ? null : h('button', { class: 'round small', 'aria-label': `How to do ${ex.name}`, onclick: () => exerciseSheet(ex) }, 'i')))
        : [h('p', { class: 'muted' }, 'No exercise matches.')]),
        h('button', { class: 'btn ghost block', onclick: () => customExSheet(q.value.trim(), ex => { if (browse) draw(); else { close(); onPick(ex); } }) }, '+ Create my own exercise'));
    };
    q.addEventListener('input', draw);
    add(b, q, chipRow(['All', ...Object.keys(BODY_PARTS)], () => part, v => part = v), chipRow(['All', 'Barbell', 'Dumbbell', 'Cable', 'Machine', 'Bodyweight', 'Kettlebell', 'Bands'], () => equip, v => equip = v), list);
    draw();
  }, { full: true });
}

function customExSheet(name, done) {
  sheet('My own exercise', (b, close) => {
    const nm = h('input', { type: 'text', value: name || '', placeholder: 'Exercise name', maxLength: 50 });
    const part = h('select', {}, Object.keys(BODY_PARTS).map(p => h('option', { value: p }, p)));
    const eq = h('select', {}, ['Barbell', 'Dumbbell', 'Cable', 'Machine', 'Bodyweight', 'Other'].map(p => h('option', { value: p }, p)));
    add(b, field('Name', nm), field('Body part', part), field('Equipment', eq),
      h('button', { class: 'btn primary block', onclick: async () => {
        if (!nm.value.trim()) return toast('Give the exercise a name.', 'warn');
        const rec = { name: nm.value.trim(), primary: BODY_PARTS[part.value], equipment: eq.value };
        rec.id = await db.put('customExercises', rec);
        const row = customExRow(rec); data.exercises.unshift(row); data.exById.set(row.id, row);
        close(); done(row);
      } }, 'Save exercise'));
  });
}

export function exerciseSheet(ex) {
  sheet('Exercise', async b => {
    const hist = await exerciseHistory(ex.id);
    add(b,
      h('h2', { class: 'ex-title' }, ex.name),
      h('div', { class: 'muted' }, `${ex.equipment}`),
      animation(ex) || (ex.drawings.length ? h('div', { class: 'draw-pair one' }, h('figure', {}, h('img', { class: 'draw', src: ex.drawings[0], alt: ex.name }))) : null),
      h('div', { class: 'mm-row' },
        h('div', { class: 'mm-pair', html: muscleSvg(ex.primary, ex.secondary, 170) }),
        h('div', { class: 'mm-legend' },
          h('div', {}, h('i', { class: 'dot hot' }), 'Main: ', ex.primary.map(m => MUSCLE_LABEL[m] || m).join(', ') || '—'),
          ex.secondary.length ? h('div', {}, h('i', { class: 'dot warm' }), 'Also: ', ex.secondary.map(m => MUSCLE_LABEL[m] || m).join(', ')) : null)),
      hist.length ? (hist.some(x => x.top > 0)
        ? h('div', {}, h('h3', {}, 'Your progress · estimated 1-rep max'),
          lineChart(hist.map(x => ({ label: niceDate(x.date), y: x.best })), { unit: 'kg' }),
          h('div', { class: 'muted small' }, `Heaviest set: ${fmt(Math.max(...hist.map(x => x.top)), 1)} kg · logged ${hist.length} time${hist.length > 1 ? 's' : ''}`))
        : h('div', {}, h('h3', {}, 'Your progress · most reps in a set'),
          lineChart(hist.map(x => ({ label: niceDate(x.date), y: x.reps })), { unit: 'reps' }),
          h('div', { class: 'muted small' }, `Best set: ${fmt(Math.max(...hist.map(x => x.reps)))} reps · logged ${hist.length} time${hist.length > 1 ? 's' : ''}`))) : null,
      ex.steps.length ? h('div', {}, h('h3', {}, 'How to do it'), h('ol', { class: 'steps' }, ex.steps.map(s => h('li', {}, s)))) : null,
      ex.tips && ex.tips.length ? h('div', {}, h('h3', {}, 'Tips'), h('ul', { class: 'steps' }, ex.tips.map(s => h('li', {}, s)))) : null);
  }, { full: true });
}
