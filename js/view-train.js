// Train screen: routine tiles, activities, recent workouts, the running workout ("Now & Next"), exercise library.
import { h, add, db, fmt, num, today, addDays, niceDate, settings, setScore, workoutVolume, exerciseHistory } from './core.js';
import { data, searchExercises, BODY_PARTS, MUSCLE_LABEL, muscleSvg, customExRow } from './data.js';
import { sheet, field, numInput, toast, confirmBox, lineChart, popup, header, card } from './ui.js';
import { refresh, startRest, openSettings } from './app.js';
import { activitySheet, activityDetail, celebrate, sportIcon, sportById, loadSportIcons, workoutBurn, bonusOf, currentWeight } from './activity.js';

const exOf = it => data.exById.get(it.exId) || { id: it.exId, name: it.name, primary: [], secondary: [], drawings: [], steps: [], tips: [], equipment: '' };
// If a drawing cannot load (e.g. offline before it was ever downloaded), show the muscle picture instead.
const drawFallback = ex => e => { e.target.replaceWith(h('div', { class: 'thumb mini', html: muscleSvg(ex.primary, ex.secondary, 44) })); };
const thumb = ex => ex.drawings.length ? h('img', { class: 'draw thumb', src: ex.drawings[ex.drawings.length - 1], alt: '', loading: 'lazy', onerror: drawFallback(ex) })
  : h('div', { class: 'thumb mini', html: muscleSvg(ex.primary, ex.secondary, 44) });
const reduceMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Exercise animation: the two drawings play as a loop. The source marks them as "muscle relaxed" and
// "muscle tensed", which is not always the start and end of the movement (a squat starts standing),
// so they are not labelled start/end.
// Tap to pause. With "reduce motion" switched on in the phone settings, both positions show side by side.
function animation(ex, { small = false } = {}) {
  if (ex.drawings.length < 2) return null;
  if (reduceMotion() && !small) { const pair = h('div', { class: 'draw-pair' }, ex.drawings.map((d, i) => h('figure', {}, h('img', { class: 'draw', src: d, alt: `${ex.name}, position ${i + 1}`, onerror: () => pair.remove() }), h('figcaption', {}, `Position ${i + 1}`)))); return pair; }
  const box = h('div', { class: 'anim' + (small ? ' small' : ''), role: 'img', 'aria-label': `${ex.name}, animated between its two positions` },
    h('img', { class: 'draw a', src: ex.drawings[0], alt: '' }),
    h('img', { class: 'draw b', src: ex.drawings[1], alt: '' }),
    small ? null : h('div', { class: 'paused-tag' }, 'Paused · tap to play'));
  if (!small) box.addEventListener('click', () => box.classList.toggle('paused'));
  // drawing not downloaded yet (offline): the small one becomes the thumbnail (muscle picture), the big one disappears
  // (the "Muscles worked" picture is right below it)
  let gone = false;
  box.querySelectorAll('img').forEach(im => im.addEventListener('error', () => { if (gone) return; gone = true; if (small) box.replaceWith(thumb(ex)); else box.remove(); }));
  return box;
}
const muscles = ex => ex.primary.map(m => MUSCLE_LABEL[m] || m).join(', ') || 'General';
const save = w => db.put('workouts', w);

async function lastSets(exId) { const hist = await exerciseHistory(exId); return hist.length ? hist[hist.length - 1].sets : null; }
async function newItem(exId) {
  const ex = data.exById.get(exId), last = await lastSets(exId);
  const sets = last ? last.map(s => ({ w: s.w, r: s.r, pw: s.w, pr: s.r, done: false })) : [1, 2, 3].map(() => ({ w: '', r: '', pw: '', pr: '', done: false }));
  return { exId, name: ex ? ex.name : 'Exercise', sets };
}
let starting = false; // a double tap on Start must not make two running workouts
async function startWorkout(name, exIds = []) {
  if (starting) return; starting = true;
  try {
    if ((await db.all('workouts')).some(x => !x.finished)) return refresh(); // one is already running: show it
    const w = { date: today(), start: Date.now(), name, items: [], finished: false };
    for (const id of exIds) if (data.exById.has(id)) w.items.push(await newItem(id));
    await save(w); refresh();
  } finally { starting = false; }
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
  await loadSportIcons();
  const all = await db.all('workouts');
  const active = all.find(w => !w.finished);
  if (active) return activeView(root, active);
  const t = today();
  const routines = await db.all('routines');
  const done = all.filter(w => w.finished).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  const acts = (await db.all('activities')).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  const next = nextRoutine(routines, done);
  const lastOf = r => { const w = done.find(x => x.name === r.name); return w ? `Last: ${niceDate(w.date)}` : 'Not done yet'; };
  const nW = done.filter(w => w.date >= addDays(t, -6)).length, nA = acts.filter(a => a.date >= addDays(t, -6)).length;
  const eyebrow = nW || nA ? `Last 7 days: ${nW} workout${nW === 1 ? '' : 's'}` + (nA ? ` · ${nA} activit${nA === 1 ? 'y' : 'ies'}` : '') : 'Pick a routine to start';

  const tile = r => {
    const exs = r.exIds.map(id => data.exById.get(id)).filter(Boolean);
    return h('section', { class: 'tile' + (r === next ? ' next' : '') },
      h('button', { class: 'tile-body', 'aria-label': `Edit ${r.name}`, onclick: () => routineSheet(r) },
        r === next ? h('span', { class: 'badge' }, 'Next') : null,
        h('div', { class: 'tile-name' }, r.name),
        h('div', { class: 'tile-ex' }, exs.slice(0, 3).map(e => e.name).join(' · ') + (exs.length > 3 ? ` · +${exs.length - 3}` : '')),
        h('div', { class: 'tile-when' }, lastOf(r))),
      h('div', { class: 'tile-thumbs' }, exs.slice(0, 3).map(e => h('button', { class: 'thumb-btn', 'aria-label': `How to do ${e.name}`, onclick: () => exerciseSheet(e) }, thumb(e)))),
      h('button', { class: 'btn ' + (r === next ? 'primary' : 'ghost') + ' block start', onclick: () => startWorkout(r.name, r.exIds) }, '▶ Start'));
  };
  const ordered = next ? [next, ...routines.filter(r => r !== next)] : routines;
  const recent = [...done.map(w => ({ kind: 'w', date: w.date, id: w.id, w })), ...acts.map(a => ({ kind: 'a', date: a.date, id: a.id, a }))]
    .sort((a, b) => b.date.localeCompare(a.date) || (b.kind === 'a' ? b.a.created || 0 : b.w.end || 0) - (a.kind === 'a' ? a.a.created || 0 : a.w.end || 0));
  const recentRow = (x, closeList) => x.kind === 'w' ? historyRow(x.w, closeList) : h('button', { class: 'row tap', onclick: () => activityDetail(x.a, () => { closeList && closeList(); refresh(); }) },
    sportIcon(x.a.sport), h('div', { class: 'grow' }, h('div', { class: 'nm' }, sportById(x.a.sport).name), h('div', { class: 'muted small' }, `${niceDate(x.a.date)} · ${x.a.minutes} min${x.a.level ? ' · ' + x.a.level.toLowerCase() : ''}`)),
    h('b', { class: 'num kc burnt' }, `${fmt(x.a.kcal)} kcal`));

  add(root,
    header('Train', eyebrow, { gear: openSettings }),
    h('div', { class: 'row gap' },
      h('button', { class: 'btn ghost grow', onclick: () => startWorkout('Workout') }, '+ Empty workout'),
      h('button', { class: 'btn burn-soft grow', onclick: () => activitySheet(() => refresh()) }, sportIcon('basketball', 'px sm'), '+ Activity')),
    routines.length ? null : h('section', { class: 'card' }, h('p', { class: 'muted' }, 'A routine is a saved list of exercises, like "Legs" or "Push day". Make one and every workout starts with one tap, with your numbers from last time already filled in.')),
    h('div', { class: 'tiles' }, ordered.map(tile),
      h('button', { class: 'tile add-tile', onclick: () => routineSheet() }, h('span', { class: 'plus' }, '+'), 'New routine')),
    recent.length ? card('Recent', null, recent.slice(0, 4).map(x => recentRow(x)),
      recent.length > 4 ? h('button', { class: 'link', onclick: () => sheet('All workouts & activities', (b, closeList) => add(b, recent.map(x => recentRow(x, closeList))), { full: true }) }, `See all ${recent.length} ›`) : null) : null,
    h('button', { class: 'btn ghost block', onclick: () => pickExercise(null, { browse: true }) }, 'Browse exercises'));
}

function historyRow(w, closeList) {
  const v = workoutVolume(w);
  return h('button', { class: 'row tap', onclick: () => workoutSheet(w, closeList) },
    sportIcon('gym'),
    h('div', { class: 'grow' }, h('div', { class: 'nm' }, w.name), h('div', { class: 'muted small' }, `${niceDate(w.date)} · ${v.sets} set${v.sets === 1 ? '' : 's'} · ${fmt(v.volume)} kg lifted`)),
    w.kcal ? h('b', { class: 'num kc burnt' }, `${fmt(w.kcal)} kcal`) : null);
}

/* ---------- Running workout: "Now & Next" ----------
   The plan (numbers from last time) is already filled in. The current set is shown big with one
   "Done · as planned" button; only numbers that were different need changing (− / + or typing). */
const planOf = s => ({ w: s.pw !== undefined ? s.pw : s.w, r: s.pr !== undefined ? s.pr : s.r });
const setText = s => `${s.w === '' || s.w == null ? '–' : fmt(num(s.w), 1)} × ${s.r === '' || s.r == null ? '–' : s.r}`;
const openIdx = w => w.items.map((it, i) => (it.sets.some(s => !s.done) ? i : -1)).filter(i => i >= 0);
function planLine(it) {
  const ps = it.sets.map(x => ({ w: x.w, r: x.r })), w0 = ps[0] ? ps[0].w : '', r0 = ps[0] ? ps[0].r : ''; // the sets as they are now (changed ones included)
  const same = ps.every(p => p.w === w0 && p.r === r0);
  if (!ps.length || (w0 === '' && r0 === '')) return `${it.sets.length} sets · no numbers yet`;
  return same ? `${ps.length} × ${r0 || '–'}${num(w0) ? ' · ' + fmt(num(w0), 1) + ' kg' : ''}` : ps.map(setText).join(', ');
}
// − [number] +  (tap the number to type)
function stepper(input, step, label) {
  const bump = d => { const v = Math.max(0, Math.round((num(input.value) + d) * 100) / 100); input.value = v ? String(v) : (d < 0 ? '0' : String(v)); input.dispatchEvent(new Event('input')); };
  return h('div', { class: 'stepper' },
    h('button', { class: 'pm', 'aria-label': `${label} minus ${step}`, onclick: () => bump(-step) }, '−'),
    h('label', { class: 'numbox' }, input, h('span', {}, label)),
    h('button', { class: 'pm', 'aria-label': `${label} plus ${step}`, onclick: () => bump(step) }, '+'));
}
// A set is saved only with sensible numbers: 0-500 kg (0 = bodyweight) and 1-100 whole reps. A typo like 10000 kg
// would otherwise stay in Strength and Progress forever.
function checkSet(kgText, repsText) {
  const kt = String(kgText).trim().replace(',', '.'), rt = String(repsText).trim();
  if (kt !== '' && !/^\d+(\.\d+)?$/.test(kt)) return { err: 'Type the weight as a number, for example 22.5' }; // "o5" must not become 0 kg
  if (rt !== '' && !/^\d+$/.test(rt)) return { err: 'Reps are whole numbers, for example 8.' };
  const kg = num(kgText), r = num(repsText);
  if (String(kgText).trim() !== '' && !(kg >= 0 && kg <= 500)) return { err: 'Weight must be between 0 and 500 kg.' };
  if (!(r >= 1 && r <= 100)) return { err: r > 100 ? 'Reps must be 100 or fewer.' : 'How many reps? Use + or tap the number.' };
  return { w: String(kgText).trim() === '' ? '' : String(Math.round(kg * 100) / 100), r: String(Math.round(r)) };
}
const kgStep = ex => (ex.equipment === 'Dumbbell' || ex.equipment === 'Kettlebell' ? 1 : 2.5);

function activeView(root, w) {
  const mins = Math.max(0, Math.round((Date.now() - w.start) / 60000));
  const doneSets = w.items.reduce((a, it) => a + it.sets.filter(s => s.done).length, 0), allSets = w.items.reduce((a, it) => a + it.sets.length, 0);
  const open = openIdx(w);
  if (w.cur === undefined || !open.includes(w.cur)) w.cur = open.length ? open[0] : -1;
  const hd = header(w.name, `● ${mins} min · ${doneSets} of ${allSets} sets done`);
  add(root, hd);
  const tick = setInterval(() => {
    const eb = hd.querySelector('.eyebrow');
    if (!eb || !document.body.contains(hd)) return clearInterval(tick);
    eb.textContent = `● ${Math.max(0, Math.round((Date.now() - w.start) / 60000))} min · ${doneSets} of ${allSets} sets done`;
  }, 30000);

  if (w.cur >= 0) {
    const it = w.items[w.cur], ex = exOf(it), si = it.sets.findIndex(s => !s.done), s = it.sets[si], plan = planOf(s);
    const kg = numInput(s.w, { 'aria-label': 'Weight in kg', placeholder: '0', class: 'big-in' });
    const reps = numInput(s.r, { 'aria-label': 'Reps', inputMode: 'numeric', placeholder: '0', class: 'big-in' });
    const doneBtn = h('button', { class: 'btn good block xl' });
    const label = () => { const same = String(num(kg.value)) === String(num(plan.w)) && String(num(reps.value)) === String(num(plan.r)) && plan.r !== ''; doneBtn.textContent = same ? '✓  Done · as planned' : `✓  Done · set ${si + 1}`; };
    let nowPill = null;
    const pillNow = () => { if (nowPill) nowPill.textContent = setText({ w: kg.value, r: reps.value }); };
    kg.addEventListener('input', () => { s.w = kg.value; save(w); label(); pillNow(); });
    reps.addEventListener('input', () => { s.r = reps.value; save(w); label(); pillNow(); });
    label();
    doneBtn.onclick = async () => {
      const ck = checkSet(kg.value, reps.value);
      if (ck.err) return toast(ck.err, 'warn');
      s.w = ck.w; s.r = ck.r; s.done = true;
      // no numbers yet for the next set (first time doing this exercise): carry this set's numbers over
      const nx = it.sets.find(x => !x.done);
      if (nx) { if (nx.w === '' || nx.w == null) nx.w = s.w; if (nx.r === '' || nx.r == null) nx.r = s.r; }
      const finishedEx = it.sets.every(x => x.done);
      if (finishedEx) { const rest = openIdx(w); w.cur = rest.length ? rest[0] : -1; }
      await save(w);
      if (finishedEx) toast(w.cur >= 0 ? `${ex.name} done ✓ · next: ${w.items[w.cur].name}` : 'All exercises done! Tap Finish to save.');
      startRest(settings.rest); refresh();
    };
    const pills = h('div', { class: 'setpills' }, it.sets.map((x, i) => h('button', { class: 'setpill' + (x.done ? ' d' : i === si ? ' c' : ''), onclick: () => setSheet(w, it, i) },
      h('b', {}, setText(x.done ? x : i === si ? { w: kg.value, r: reps.value } : x)), h('span', {}, x.done ? `set ${i + 1} ✓` : i === si ? `set ${i + 1} · now` : `set ${i + 1}`))));
    nowPill = pills.children[si] ? pills.children[si].querySelector('b') : null;
    add(root, h('section', { class: 'card now' },
      h('div', { class: 'row' }, h('span', { class: 'badge' }, 'Now'), h('span', { class: 'muted grow' }, `Set ${si + 1} of ${it.sets.length}`),
        h('button', { class: 'round small', 'aria-label': `More for ${ex.name}`, onclick: () => exMenu(w, w.cur) }, '⋯')),
      h('div', { class: 'ex-head' },
        h('button', { class: 'thumb-btn', 'aria-label': `How to do ${ex.name}: muscles, animation and steps`, onclick: () => exerciseSheet(ex) }, animation(ex, { small: true }) || thumb(ex)),
        h('button', { class: 'grow left', onclick: () => exerciseSheet(ex) }, h('div', { class: 'nm big2' }, ex.name), h('div', { class: 'muted small' }, planOf(it.sets[0] || {}).r !== '' && planOf(it.sets[0] || {}).r != null ? 'From last time: ' + planLine(it) : 'First time: set the kg and reps below'))),
      h('div', { id: 'rest-slot' }),
      stepper(kg, kgStep(ex), 'kg'), stepper(reps, 1, 'reps'),
      doneBtn,
      h('p', { class: 'muted small center' }, 'Only change a number if you did something different.'),
      pills));
  } else if (w.items.length) {
    add(root, h('section', { class: 'card now all-done' }, h('div', { class: 'big-emoji' }, '🎉'), h('h2', {}, 'All exercises done'),
      h('p', { class: 'muted' }, 'Great work. Finish to save the workout and see the calories you earned.'), h('div', { id: 'rest-slot' }),
      h('button', { class: 'btn good block xl', onclick: () => finish(w) }, '✓  Finish workout')));
  } else {
    add(root, h('section', { class: 'card now' }, h('p', { class: 'lead' }, 'Add your first exercise.'), h('div', { id: 'rest-slot' })));
  }

  const nextIdx = openIdx(w).filter(i => i !== w.cur);
  if (nextIdx.length) add(root, card('Next', null, nextIdx.map(i => {
    const it = w.items[i], ex = exOf(it);
    return h('div', { class: 'row' },
      h('button', { class: 'thumb-btn', 'aria-label': `How to do ${ex.name}`, onclick: () => exerciseSheet(ex) }, thumb(ex)),
      h('button', { class: 'grow left', onclick: () => exMenu(w, i) }, h('div', { class: 'nm' }, ex.name), h('div', { class: 'muted small' }, planLine(it))),
      h('button', { class: 'btn ghost small-btn', onclick: async () => { w.cur = i; await save(w); refresh(); window.scrollTo(0, 0); } }, 'Do now'));
  })));
  const doneIdx = w.items.map((it, i) => i).filter(i => !w.items[i].sets.some(s => !s.done) && w.items[i].sets.length);
  if (doneIdx.length) add(root, card('Done', null, doneIdx.map(i => {
    const it = w.items[i], ex = exOf(it);
    return h('div', { class: 'row' },
      h('button', { class: 'thumb-btn', 'aria-label': `How to do ${ex.name}`, onclick: () => exerciseSheet(ex) }, thumb(ex)),
      h('button', { class: 'grow left', onclick: () => exMenu(w, i) }, h('div', { class: 'nm' }, ex.name), h('div', { class: 'muted small num' }, it.sets.map(setText).join(', '))),
      h('span', { class: 'ok-badge' }, '✓'));
  })));

  const nameInp = h('input', { type: 'text', value: w.name, maxLength: 40, 'aria-label': 'Workout name', onchange: e => { w.name = e.target.value.trim() || 'Workout'; save(w); refresh(); } });
  add(root,
    h('div', { class: 'row gap' },
      h('button', { class: 'btn ghost grow', onclick: () => pickExercise(async e => { w.items.push(await newItem(e.id)); if (w.cur < 0) w.cur = w.items.length - 1; await save(w); refresh(); }) }, '+ Add exercise'),
      w.cur >= 0 || !w.items.length ? h('button', { class: 'btn primary grow', onclick: () => finish(w) }, 'Finish workout') : null),
    h('section', { class: 'card' }, field('Workout name', nameInp),
      h('button', { class: 'link danger-link', onclick: async () => { if (await confirmBox('Discard this workout? Nothing from it will be saved.', 'Discard')) { await db.del('workouts', w.id); refresh(); } } }, 'Discard workout')));
}

// ⋯ for one exercise in the running workout.
function exMenu(w, i) {
  const it = w.items[i], ex = exOf(it);
  sheet(ex.name, (b, close) => {
    const act = (label, fn, cls = '') => h('button', { class: 'menu-row ' + cls, onclick: async () => { close(); await fn(); } }, label);
    add(b, h('p', { class: 'muted' }, planLine(it)),
      h('div', { class: 'setpills' }, it.sets.map((x, k) => h('button', { class: 'setpill' + (x.done ? ' d' : ''), onclick: () => { close(); setSheet(w, it, k); } }, h('b', {}, setText(x)), h('span', {}, x.done ? `set ${k + 1} ✓` : `set ${k + 1}`)))),
      act('How to do it · muscles · animation', () => exerciseSheet(ex)),
      i !== w.cur && it.sets.some(s => !s.done) ? act('Do this exercise now', async () => { w.cur = i; await save(w); refresh(); }) : null,
      act('+ Add a set', async () => { const l = it.sets[it.sets.length - 1] || { w: '', r: '' }; const p = planOf(l); it.sets.push({ w: l.w, r: l.r, pw: p.w, pr: p.r, done: false }); await save(w); refresh(); }),
      it.sets.length > 1 ? act('− Remove the last set', async () => { const l = it.sets[it.sets.length - 1]; if (l.done && !(await confirmBox(`Set ${it.sets.length} is already done (${setText(l)}). Remove it?`, 'Remove'))) return; it.sets.pop(); await save(w); refresh(); }) : null,
      act('Remove from this workout', async () => { if (await confirmBox(`Remove ${ex.name} from this workout?`, 'Remove')) { w.items.splice(i, 1); w.cur = undefined; await save(w); refresh(); } }, 'danger-text'));
  });
}

// Change one set (plan already there; − / + or type).
function setSheet(w, it, i) {
  const s = it.sets[i], plan = planOf(s), ex = exOf(it);
  sheet(`${ex.name} · set ${i + 1}`, (b, close) => {
    const kg = numInput(s.w, { 'aria-label': 'Weight in kg', placeholder: '0', class: 'big-in' });
    const reps = numInput(s.r, { 'aria-label': 'Reps', inputMode: 'numeric', placeholder: '0', class: 'big-in' });
    add(b, h('p', { class: 'muted' }, `Plan: ${setText(plan)}` + (s.done ? ' · done ✓' : '')),
      stepper(kg, kgStep(ex), 'kg'), stepper(reps, 1, 'reps'),
      h('div', { class: 'row gap' },
        s.done ? h('button', { class: 'btn ghost', onclick: async () => { s.done = false; w.cur = w.items.indexOf(it); await save(w); close(); refresh(); } }, 'Not done') : null,
        h('button', { class: 'btn primary grow', onclick: async () => {
          const ck = checkSet(kg.value, reps.value);
          if (ck.err && (s.done || reps.value.trim() !== '')) return toast(ck.err, 'warn');
          if (ck.err) { s.w = kg.value; s.r = reps.value; } else { s.w = ck.w; s.r = ck.r; } // an unfinished plan may stay empty
          await save(w); close(); refresh();
        } }, 'Save')));
    setTimeout(() => { kg.focus(); kg.select(); }, 250);
  });
}

let finishing = false;
async function finish(w) {
  if (finishing) return; // double tap = one celebration
  finishing = true;
  try { await finishNow(w); } finally { finishing = false; }
}
async function finishNow(w) {
  const { volume, sets } = workoutVolume(w);
  if (!sets) return toast('Do at least one set before finishing (tap Done after a set).', 'warn');
  const open = w.items.reduce((a, it) => a + it.sets.filter(s => !s.done).length, 0);
  if (open && !(await confirmBox(`${open} set${open === 1 ? ' is' : 's are'} not done and will be left out. Finish anyway?`, 'Finish'))) return;
  // keep only what was actually done
  w.items = w.items.map(it => ({ ...it, sets: it.sets.filter(s => s.done) })).filter(it => it.sets.length);
  const prs = [];
  for (const it of w.items) {
    const hist = await exerciseHistory(it.exId);
    const best = Math.max(...it.sets.map(setScore));
    if (hist.length && best > Math.max(...hist.map(x => x.score)) + 0.0001) prs.push(it);
  }
  w.finished = true; w.end = Date.now(); delete w.cur;
  w.kcal = workoutBurn(w, await currentWeight()); w.bonus = bonusOf(w.kcal);
  await save(w);
  const mins = Math.max(1, Math.round((w.end - w.start) / 60000));
  celebrate({ sport: 'gym', kcal: w.kcal, bonus: w.bonus, date: w.date,
    label: `${w.name} · ${sets} set${sets === 1 ? '' : 's'} · ${fmt(volume)} kg lifted · ${mins} min` + (prs.length ? ` · ★ new best: ${prs.map(p => p.name).join(', ')}` : '') });
  refresh();
}

function workoutSheet(w, closeList) {
  sheet(w.name, (b, close) => {
    const v = workoutVolume(w);
    add(b, h('p', { class: 'muted' }, `${niceDate(w.date)} · ${v.sets} sets · ${fmt(v.volume)} kg lifted` + (w.kcal ? ` · ≈ ${fmt(w.kcal)} kcal burned (+${fmt(w.bonus)} to the food budget)` : '')),
      w.items.map(it => { const ex = exOf(it); return h('div', { class: 'row' },
        h('button', { class: 'thumb-btn', 'aria-label': `How to do ${ex.name}`, onclick: () => exerciseSheet(ex) }, thumb(ex)),
        h('div', { class: 'grow' }, h('div', { class: 'nm' }, ex.name), h('div', { class: 'muted small num' }, it.sets.map(setText).join(', ')))); }),
      h('div', { class: 'row gap' },
        h('button', { class: 'btn ghost grow', onclick: async () => { await db.put('routines', { name: w.name, exIds: w.items.map(i => i.exId) }); close(); toast('Saved as a routine.'); refresh(); } }, 'Save as routine'),
        h('button', { class: 'btn danger', onclick: async () => {
          if (!(await confirmBox('Delete this workout? This cannot be undone.'))) return;
          await db.del('workouts', w.id); close(); closeList && closeList(); toast('Workout deleted'); refresh();
        } }, 'Delete')));
  });
}

function routineSheet(r) {
  const cur = r ? { ...r, exIds: [...r.exIds] } : { name: '', exIds: [] };
  sheet(r ? 'Edit routine' : 'New routine', (b, close) => {
    const nm = h('input', { type: 'text', value: cur.name, placeholder: 'e.g. Push day', maxLength: 40 });
    const list = h('div');
    const draw = () => list.replaceChildren(...cur.exIds.map((id, i) => { const ex = data.exById.get(id); if (!ex) return h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', { class: 'nm' }, 'Missing exercise'), h('div', { class: 'muted small' }, 'This exercise no longer exists. Remove it with ✕.')), h('button', { class: 'round small', 'aria-label': 'Remove missing exercise', onclick: () => { cur.exIds.splice(i, 1); draw(); } }, '✕')); return ex ? h('div', { class: 'row' }, h('button', { class: 'thumb-btn', 'aria-label': `How to do ${ex.name}`, onclick: () => exerciseSheet(ex) }, thumb(ex)), h('div', { class: 'grow' }, h('div', { class: 'nm' }, ex.name)), h('button', { class: 'round small', 'aria-label': `Remove ${ex.name}`, onclick: () => { cur.exIds.splice(i, 1); draw(); } }, '✕')) : null; }).filter(Boolean));
    draw();
    add(b, field('Name', nm), list,
      h('button', { class: 'btn ghost block', onclick: () => pickExercise(ex => { cur.exIds.push(ex.id); draw(); }) }, '+ Add exercise'),
      h('div', { class: 'row gap' },
        r ? h('button', { class: 'btn danger', onclick: async () => { if (!await confirmBox(`Delete the routine "${r.name}"? Workouts you already did stay in your history.`)) return; await db.del('routines', r.id); close(); toast('Routine deleted'); refresh(); } }, 'Delete') : null,
        h('button', { class: 'btn primary grow', onclick: async () => {
          if (!nm.value.trim() || !cur.exIds.length) return toast('Add a name and at least one exercise.', 'warn');
          cur.name = nm.value.trim(); await db.put('routines', cur); close(); refresh();
        } }, 'Save routine')));
  }, { full: true });
}

export function pickExercise(onPick, { browse = false } = {}) {
  sheet(browse ? 'Exercises' : 'Choose exercise', (b, close) => {
    let part = 'All', equip = 'All';
    const q = h('input', { type: 'search', placeholder: `Search ${data.exercises.filter(e => !e.hidden).length} exercises`, autocomplete: 'off' });
    const chipRow = (items, get, set) => { const row = h('div', { class: 'chips scroll' }); const d = () => row.replaceChildren(...items.map(v => h('button', { class: 'chip' + (get() === v ? ' on' : ''), onclick: () => { set(v); d(); draw(); } }, v))); d(); return row; };
    const list = h('div', { class: 'results' });
    const draw = () => {
      const res = searchExercises(q.value.trim(), part, equip);
      list.replaceChildren(...(res.length ? res.map(ex => h('div', { class: 'row' },
        h('button', { class: 'ex-open', onclick: () => { if (browse) exerciseSheet(ex, draw); else { close(); onPick(ex); } } }, thumb(ex), h('div', { class: 'grow' }, h('div', { class: 'nm' }, ex.name), h('div', { class: 'muted small' }, `${muscles(ex)} · ${ex.equipment}`))),
        browse ? null : h('button', { class: 'round small', 'aria-label': `How to do ${ex.name}`, onclick: () => exerciseSheet(ex, draw) }, 'i')))
        : [h('p', { class: 'muted' }, 'No exercise matches.')]),
        h('button', { class: 'btn ghost block', onclick: () => customExSheet(q.value.trim(), ex => { if (browse) draw(); else { close(); onPick(ex); } }) }, '+ Create my own exercise'));
    };
    q.addEventListener('input', draw);
    add(b, q, chipRow(['All', ...Object.keys(BODY_PARTS)], () => part, v => part = v), chipRow(['All', 'Barbell', 'Dumbbell', 'Cable', 'Machine', 'Bodyweight', 'Kettlebell', 'Bands'], () => equip, v => equip = v), list);
    draw();
  }, { full: true });
}

// Create an own exercise, or change one (old = its customExercises record). Body part is stored as its muscle list.
function customExSheet(name, done, old) {
  sheet(old ? 'Change my exercise' : 'My own exercise', (b, close) => {
    const nm = h('input', { type: 'text', value: old ? old.name : name || '', placeholder: 'Exercise name', maxLength: 50 });
    const partNow = old ? Object.keys(BODY_PARTS).find(p => BODY_PARTS[p].join() === (old.primary || []).join()) : null;
    const part = h('select', {}, Object.keys(BODY_PARTS).map(p => h('option', { value: p, selected: p === partNow }, p)));
    const eqs = ['Barbell', 'Dumbbell', 'Cable', 'Machine', 'Bodyweight', 'Other'];
    const eq = h('select', {}, eqs.map(p => h('option', { value: p, selected: old && old.equipment === p }, p)));
    add(b, field('Name', nm), field('Body part', part), field('Equipment', eq),
      h('button', { class: 'btn primary block', onclick: async () => {
        if (!nm.value.trim()) return toast('Give the exercise a name.', 'warn');
        const rec = { ...(old || {}), name: nm.value.trim(), primary: BODY_PARTS[part.value], equipment: eq.value };
        rec.id = await db.put('customExercises', rec);
        const row = customExRow(rec), had = data.exById.get(row.id);
        if (had) Object.assign(had, row); else { data.exercises.unshift(row); data.exById.set(row.id, row); }
        close(); done(had || row);
      } }, old ? 'Save changes' : 'Save exercise'));
  });
}

// Own exercises: change or delete. Deleting only hides it: past workouts keep their sets and name; it is taken out of routines.
async function customExButtons(ex, closeInfo, changed) {
  const id = Number(ex.id.slice(2)), rec = await db.get('customExercises', id);
  if (!rec || rec.deleted) return null;
  return h('div', { class: 'row gap' },
    h('button', { class: 'btn', onclick: () => customExSheet('', () => { closeInfo(); toast('Exercise changed'); refresh(); changed && changed(); }, rec) }, 'Change'),
    h('button', { class: 'btn danger', onclick: async () => {
      const routines = (await db.all('routines')).filter(r => r.exIds.includes(ex.id));
      const inR = routines.length ? ` It is also taken out of ${routines.length === 1 ? 'your routine "' + routines[0].name + '"' : routines.length + ' routines'}.` : '';
      if (!await confirmBox(`Delete "${ex.name}"? Workouts you already did keep it.${inR}`)) return;
      await db.put('customExercises', { ...rec, deleted: true });
      for (const r of routines) await db.put('routines', { ...r, exIds: r.exIds.filter(x => x !== ex.id) });
      ex.hidden = true; closeInfo(); toast('Exercise deleted'); refresh(); changed && changed();
    } }, 'Delete'));
}

// Where each muscle is, in plain words (shown under the body diagram).
const WHERE = { chest: 'the chest', abs: 'the belly (six-pack)', obliques: 'the sides of the belly', biceps: 'front of the upper arm', triceps: 'back of the upper arm',
  forearm: 'lower arm and grip', front_deltoids: 'front of the shoulder', back_deltoids: 'back of the shoulder', upper_back: 'upper back and lats (the "wings")',
  lower_back: 'lower back', trapezius: 'between neck and shoulders', quadriceps: 'front of the thigh', hamstring: 'back of the thigh', gluteal: 'the bum (glutes)',
  calves: 'back of the lower leg', adductor: 'inner thigh', abductors: 'outer hip', neck: 'the neck' };
// Front + back body with the worked muscles in red, and a list of them (every exercise, with or without a drawing).
function musclesSection(ex) {
  const row = (m, cls, kind) => h('div', { class: 'mm-item' }, h('i', { class: 'dot ' + cls }),
    h('div', {}, h('b', {}, MUSCLE_LABEL[m] || m), h('span', { class: 'muted small' }, ` · ${kind} · ${WHERE[m] || ''}`)));
  return h('section', { class: 'mm-section' },
    h('h3', {}, 'Muscles worked'),
    h('div', { class: 'mm-big', html: muscleSvg(ex.primary, ex.secondary, 230) }),
    h('div', { class: 'mm-caps' }, h('span', {}, 'Front'), h('span', {}, 'Back')),
    h('div', { class: 'mm-list' },
      ex.primary.length ? ex.primary.map(m => row(m, 'hot', 'main')) : h('p', { class: 'muted small' }, 'Works the whole body.'),
      ex.secondary.filter(m => !ex.primary.includes(m)).map(m => row(m, 'warm', 'helps'))));
}

export function exerciseSheet(ex, changed) {
  sheet('Exercise', async (b, close) => {
    const hist = await exerciseHistory(ex.id);
    add(b,
      h('h2', { class: 'ex-title' }, ex.name),
      h('div', { class: 'muted' }, `${ex.equipment}`),
      animation(ex) || (ex.drawings.length ? (() => { const one = h('div', { class: 'draw-pair one' }, h('figure', {}, h('img', { class: 'draw', src: ex.drawings[0], alt: ex.name, onerror: () => one.remove() }))); return one; })() : null),
      musclesSection(ex),
      hist.length ? (hist.some(x => x.top > 0)
        ? h('div', {}, h('h3', {}, 'Your progress · estimated 1-rep max'),
          lineChart(hist.filter(x => x.top > 0).map(x => ({ label: niceDate(x.date), y: x.best })), { unit: 'kg' }), // a bodyweight day is not a 0 kg max
          h('div', { class: 'muted small' }, `Heaviest set: ${fmt(Math.max(...hist.map(x => x.top)), 1)} kg · logged ${hist.length} time${hist.length > 1 ? 's' : ''}`))
        : h('div', {}, h('h3', {}, 'Your progress · most reps in a set'),
          lineChart(hist.map(x => ({ label: niceDate(x.date), y: x.reps })), { unit: 'reps' }),
          h('div', { class: 'muted small' }, `Best set: ${fmt(Math.max(...hist.map(x => x.reps)))} reps · logged ${hist.length} time${hist.length > 1 ? 's' : ''}`))) : null,
      ex.steps.length ? h('div', {}, h('h3', {}, 'How to do it'), h('ol', { class: 'steps' }, ex.steps.map(s => h('li', {}, s)))) : null,
      ex.tips && ex.tips.length ? h('div', {}, h('h3', {}, 'Tips'), h('ul', { class: 'steps' }, ex.tips.map(s => h('li', {}, s)))) : null,
      ex.custom ? h('div', {}, h('h3', {}, 'Your own exercise'), await customExButtons(ex, close, changed)) : null);
  }, { full: true });
}
