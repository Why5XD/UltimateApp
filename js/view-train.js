// Train screen: routine tiles, activities, recent workouts, the running workout ("Now & Next"), exercise library.
import { h, add, db, fmt, num, today, addDays, niceDate, settings, setScore, workoutVolume, exerciseHistory } from './core.js';
import { data, searchExercises, BODY_PARTS, MUSCLE_LABEL, muscleSvg, customExRow, versionsOf } from './data.js';
import { sheet, field, numInput, toast, confirmBox, lineChart, popup, header, card } from './ui.js';
import { refresh, startRest, openSettings, mmss } from './app.js';
import { activitySheet, activityDetail, celebrate, sportIcon, sportById, loadSportIcons, workoutBurn, bonusOf, currentWeight } from './activity.js';
import { sweatGain } from './sweat.js';
import { t, tn, normDigits, sep } from './i18n.js';

const exOf = it => data.exById.get(it.exId) || { id: it.exId, name: it.name, primary: [], secondary: [], drawings: [], steps: [], tips: [], equipment: '' };
// If a drawing cannot load (e.g. offline before it was ever downloaded), show the muscle picture instead.
const drawFallback = ex => e => { e.target.replaceWith(h('div', { class: 'thumb mini', html: muscleSvg(ex.primary, ex.secondary, 44) })); };
export const thumb = ex => ex.drawings.length ? h('img', { class: 'draw thumb', src: ex.drawings[ex.drawings.length - 1], alt: '', loading: 'lazy', onerror: drawFallback(ex) })
  : h('div', { class: 'thumb mini', html: muscleSvg(ex.primary, ex.secondary, 44) });
const reduceMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Exercise animation: the two drawings play as a loop. The source marks them as "muscle relaxed" and
// "muscle tensed", which is not always the start and end of the movement (a squat starts standing),
// so they are not labelled start/end.
// Tap to pause. With "reduce motion" switched on in the phone settings, both positions show side by side.
function animation(ex, { small = false } = {}) {
  if (ex.drawings.length < 2) return null;
  if (reduceMotion() && !small) { const pair = h('div', { class: 'draw-pair' }, ex.drawings.map((d, i) => h('figure', {}, h('img', { class: 'draw', src: d, alt: t('{name}, position {n}', { name: ex.name, n: i + 1 }), onerror: () => pair.remove() }), h('figcaption', {}, t('Position {n}', { n: i + 1 }))))); return pair; }
  const box = h('div', { class: 'anim' + (small ? ' small' : ''), role: 'img', 'aria-label': t('{name}, animated between its two positions', { name: ex.name }) },
    h('img', { class: 'draw a', src: ex.drawings[0], alt: '' }),
    h('img', { class: 'draw b', src: ex.drawings[1], alt: '' }),
    small ? null : h('div', { class: 'paused-tag' }, t('Paused · tap to play')));
  if (!small) box.addEventListener('click', () => box.classList.toggle('paused'));
  // drawing not downloaded yet (offline): the small one becomes the thumbnail (muscle picture), the big one disappears
  // (the "Muscles worked" picture is right below it)
  let gone = false;
  box.querySelectorAll('img').forEach(im => im.addEventListener('error', () => { if (gone) return; gone = true; if (small) box.replaceWith(thumb(ex)); else box.remove(); }));
  return box;
}
const muscles = ex => ex.primary.map(m => t(MUSCLE_LABEL[m] || m)).join(sep()) || t('General');
// The name the app gives a new empty workout is stored in English ('Workout'); show it in the chosen language.
export const wName = w => (w.name === 'Workout' ? t('Workout') : w.name);
// Reps are stored as plain text ('8'); show them with the language's digits (anything odd stays as typed)
const repsShown = r => (/^\d+$/.test(String(r)) ? fmt(Number(r)) : r);
const save = w => db.put('workouts', w);

// plan (0.24.0, from an imported program): { sets, reps, top, per, kg, note }. Set count from the program; kg from last time
// (else the program's kg); reps = last time's when they are inside the program's range, else the program's (no automatic
// progression: the owner did not pick that). Without a plan: last time's sets, or 3 empty ones (count = n when given).
/* ---------- progression helper (0.25.0) ---------- */
// Only for exercises with a planned rep RANGE (8-12). Last time every working set (the sets at the heaviest weight, at least
// the planned number) reached the top of the range → next time a bit heavier (+2.5 kg barbell / machine, +1 kg dumbbell /
// cable / kettlebell) and reps back to the bottom. Bodyweight: says it's time for more (no number). Two times in a row a
// working set under the bottom of the range at the same weight → suggests ~8 % lighter. Always only a suggestion.
const STEP = { Barbell: 2.5, Machine: 2.5, Other: 2.5, Dumbbell: 1, Cable: 1, Kettlebell: 1 };
export function progression(hist, plan, equipment) {
  const lo = plan && /^\d+$/.test(String(plan.reps)) ? Number(plan.reps) : null, hi = plan && plan.top;
  if (!lo || !hi || hi <= lo || (plan.per && plan.per.length) || !hist || !hist.length) return null;
  const work = h0 => { const w = Math.max(...h0.sets.map(s => num(s.w))); return { w, sets: h0.sets.filter(s => num(s.w) === w) }; };
  const last = work(hist[hist.length - 1]), step = STEP[equipment];
  if (last.sets.length >= (plan.sets || 1) && last.sets.every(s => num(s.r) >= hi)) {
    if (last.w > 0 && step) return { kind: 'up', from: last.w, kg: Math.round((last.w + step) * 10) / 10, lo, hi };
    if (last.w === 0) return { kind: 'more', lo, hi };
    return null;
  }
  if (hist.length >= 2 && last.w > 0) {
    const prev = work(hist[hist.length - 2]), low = x => x.sets.some(s => num(s.r) < lo);
    if (prev.w === last.w && low(last) && low(prev)) {
      const st = step || 2.5, kg = Math.min(last.w - st, Math.round((last.w * 0.92) / st) * st);
      if (kg > 0) return { kind: 'down', from: last.w, kg: Math.round(kg * 10) / 10, lo, hi };
    }
  }
  return null;
}
async function newItem(exId, plan = null, n = 3) {
  const ex = data.exById.get(exId), hist = await exerciseHistory(exId), last = hist.length ? hist[hist.length - 1].sets : null;
  let sets;
  if (plan && plan.sets > 0) {
    const lo = /^\d+$/.test(String(plan.reps)) ? Number(plan.reps) : null, hi = plan.top || lo;
    sets = Array.from({ length: Math.min(20, plan.sets) }, (_, k) => {
      const l = last ? last[Math.min(k, last.length - 1)] : null;
      const w = l ? l.w : plan.kg != null && plan.kg !== '' ? String(plan.kg) : '';
      const pr = plan.per && plan.per[k] != null ? String(plan.per[k]) : lo != null ? String(lo) : '';
      const r = l && pr !== '' && !plan.per && num(l.r) >= lo && num(l.r) <= hi ? l.r : pr !== '' ? pr : l ? l.r : '';
      return { w, r, pw: w, pr: r, done: false };
    });
    var prog = progression(hist, plan, ex && ex.equipment);
    // heavier this time: every set starts at the new weight with the bottom of the range (the user can still change it)
    if (prog && prog.kind === 'up') for (const s of sets) { s.w = s.pw = String(prog.kg); s.r = s.pr = String(prog.lo); }
  } else {
    sets = last ? last.map(s => ({ w: s.w, r: s.r, pw: s.w, pr: s.r, done: false })) : Array.from({ length: Math.max(1, Math.min(20, n)) }, () => ({ w: '', r: '', pw: '', pr: '', done: false }));
  }
  const it = { exId, name: ex ? ex.name : 'Exercise', sets };
  if (plan) it.plan = { sets: plan.sets || null, reps: plan.reps ?? null, top: plan.top || null, per: plan.per || null, note: plan.note || '', ...(plan.rest ? { rest: plan.rest } : {}) };
  if (prog) it.prog = prog;
  return it;
}
/* ---------- rest time per exercise (0.25.0) ---------- */
// The time an exercise rests between sets: the time set with − / + in its timer last time (kv restByEx {exId: s}), else its
// program's (plan.rest: "rest 90 s" on import, or Sets & reps), else Settings → Rest timer.
let restByEx = {};
export async function loadRestTimes() { restByEx = await db.kv('restByEx', {}); }
export const restFor = it => (it && (restByEx[it.exId] || (it.plan && it.plan.rest))) || settings.rest;
export async function rememberRest(exId, s) {
  if (!exId) return;
  restByEx = { ...(await db.kv('restByEx', {})), [exId]: Math.max(10, Math.min(900, Math.round(s / 5) * 5)) };
  await db.setKv('restByEx', restByEx);
}
// a rest typed in Sets & reps is the new choice: the one remembered from the timer gives way
export async function forgetRest(exId) { const m = await db.kv('restByEx', {}); if (exId in m) { delete m[exId]; restByEx = m; await db.setKv('restByEx', m); } }
// A routine's plan for its i-th exercise (plan[] is kept aligned with exIds; older routines have none)
export const planAt = (r, i) => (r && r.plan && r.plan[i] && r.plan[i].exId === r.exIds[i] ? r.plan[i] : null);
// "3 × 8–12", "4 × 12/10/8/6", "3 × AMRAP", "2 sets"
export function planText(p) {
  if (!p) return '';
  if (p.rest) { const base = planText({ ...p, rest: null }), r = t('rest {time}', { time: mmss(p.rest) }); return base ? base + ' · ' + r : r; }
  const reps = p.per && p.per.length ? p.per.map(x => fmt(x)).join('/') : p.reps == null || p.reps === '' ? '' : /^\d+$/.test(String(p.reps)) ? fmt(Number(p.reps)) + (p.top ? '–' + fmt(p.top) : '') : t(String(p.reps));
  if (!p.sets) return reps ? t('{reps} reps', { reps }) : '';
  return reps ? `${fmt(p.sets)} × ${reps}` : tn(p.sets, '{n} set', '{n} sets');
}
let tapLock = 0; // after Done / Start the next 450 ms of taps are ignored (the screen is redrawn under the finger)
let starting = false; // a double tap on Start must not make two running workouts
// rid: the routine it was started from (null = empty workout), so renaming a routine keeps its history
async function startWorkout(name, exIds = [], rid = null, plans = []) {
  if (starting) return; starting = true;
  try {
    if ((await db.all('workouts')).some(x => !x.finished)) return refresh(); // one is already running: show it
    const w = { date: today(), start: Date.now(), name, rid, items: [], finished: false };
    for (const [i, id] of exIds.entries()) if (data.exById.has(id)) w.items.push(await newItem(id, plans[i] || null));
    tapLock = Date.now() + 450; await save(w); refresh();
  } finally { starting = false; }
}

// A workout belongs to a routine by the routine's id (since 0.17.1); older workouts (no rid) by the name
export const ofRoutine = (w, r) => (w.rid !== undefined ? w.rid === r.id : w.name === r.name);
// The routine you have not done for the longest time is "next up".
export function nextRoutine(routines, done) {
  const lastDone = r => { const w = done.find(x => ofRoutine(x, r)); return w ? w.date : ''; };
  return [...routines].sort((a, b) => lastDone(a).localeCompare(lastDone(b)) || a.id - b.id)[0];
}

// Widget button "Start <routine>": start the next routine (or show the workout that is already running).
export async function startNext() {
  const all = await db.all('workouts');
  if (all.some(w => !w.finished)) return refresh();
  const done = all.filter(w => w.finished).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  const next = nextRoutine(await db.all('routines'), done);
  if (next) return startWorkout(next.name, next.exIds, next.id, next.exIds.map((_, i) => planAt(next, i)));
  return refresh();
}

export async function trainView(root) {
  await loadSportIcons(); await loadRestTimes();
  const all = await db.all('workouts');
  const active = all.find(w => !w.finished);
  if (active) return activeView(root, active);
  const td = today();
  const routines = await db.all('routines');
  const done = all.filter(w => w.finished).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  const acts = (await db.all('activities')).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  // owner 0.26.1: no "Next" badge / highlight / reordering on the Train tab (nextRoutine stays for the widget's Start button)
  const lastOf = r => { const w = done.find(x => ofRoutine(x, r)); return w ? t('Last: {date}', { date: niceDate(w.date) }) : t('Not done yet'); };
  const nW = done.filter(w => w.date >= addDays(td, -6)).length, nA = acts.filter(a => a.date >= addDays(td, -6)).length;
  const wTxt = tn(nW, '{n} workout', '{n} workouts'), aTxt = tn(nA, '{n} activity', '{n} activities');
  const eyebrow = nW || nA ? (nA ? t('Last 7 days: {workouts} · {activities}', { workouts: wTxt, activities: aTxt }) : t('Last 7 days: {workouts}', { workouts: wTxt })) : t('Pick a routine to start');

  const tile = r => {
    const exs = r.exIds.map(id => data.exById.get(id)).filter(Boolean);
    return h('section', { class: 'tile' },
      h('button', { class: 'tile-body', 'aria-label': t('Edit {name}', { name: r.name }), onclick: () => routineSheet(r) },
        h('div', { class: 'tile-name' }, r.name),
        h('div', { class: 'tile-ex' }, exs.slice(0, 3).map(e => e.name).join(' · ') + (exs.length > 3 ? ` · +${fmt(exs.length - 3)}` : '')),
        h('div', { class: 'tile-when' }, lastOf(r))),
      h('div', { class: 'tile-thumbs' }, exs.slice(0, 3).map(e => h('button', { class: 'thumb-btn', 'aria-label': t('How to do {name}', { name: e.name }), onclick: () => exerciseSheet(e) }, thumb(e)))),
      h('button', { class: 'btn primary block start', onclick: () => startWorkout(r.name, r.exIds, r.id, r.exIds.map((_, i) => planAt(r, i))) }, t('▶ Start')));
  };
  const recent = [...done.map(w => ({ kind: 'w', date: w.date, id: w.id, w })), ...acts.map(a => ({ kind: 'a', date: a.date, id: a.id, a }))]
    .sort((a, b) => b.date.localeCompare(a.date) || (b.kind === 'a' ? b.a.created || 0 : b.w.end || 0) - (a.kind === 'a' ? a.a.created || 0 : a.w.end || 0));
  const recentRow = (x, closeList) => x.kind === 'w' ? historyRow(x.w, closeList) : h('button', { class: 'row tap', onclick: () => activityDetail(x.a, () => { closeList && closeList(); refresh(); }) },
    sportIcon(x.a.sport), h('div', { class: 'grow' }, h('div', { class: 'nm' }, t(sportById(x.a.sport).name)), h('div', { class: 'muted small' }, x.a.level
      ? t('{date} · {n} min · {level}', { date: niceDate(x.a.date), n: x.a.minutes, level: t(x.a.level).toLowerCase() })
      : t('{date} · {n} min', { date: niceDate(x.a.date), n: x.a.minutes }))),
    h('b', { class: 'num kc burnt' }, t('{kcal} kcal', { kcal: x.a.kcal })));

  add(root,
    header(t('Train'), eyebrow, { gear: openSettings }),
    h('div', { class: 'row gap' },
      h('button', { class: 'btn ghost grow', onclick: () => startWorkout('Workout') }, t('+ Empty workout')),
      h('button', { class: 'btn burn-soft grow', onclick: () => activitySheet(() => refresh()) }, sportIcon('basketball', 'px sm'), t('+ Activity'))),
    routines.length ? null : h('section', { class: 'card' }, h('p', { class: 'muted' }, t('A routine is a saved list of exercises, like "Legs" or "Push day". Make one and every workout starts with one tap, with your numbers from last time already filled in.'), ' ', t('Have a program already? Tap "Import a program" below and paste it.'))),
    h('div', { class: 'tiles' }, routines.map(tile),
      h('button', { class: 'tile add-tile', 'data-tour': 'train', onclick: () => routineSheet() }, h('span', { class: 'plus' }, '+'), t('New routine'))),
    h('button', { class: 'btn ghost block', onclick: () => import('./program-import.js').then(m => m.importSheet()) }, t('⤓ Import a program')),
    recent.length ? card(t('Recent'), null, recent.slice(0, 4).map(x => recentRow(x)),
      recent.length > 4 ? h('button', { class: 'link', onclick: () => sheet(t('All workouts & activities'), (b, closeList) => add(b, recent.map(x => recentRow(x, closeList))), { full: true }) }, t('See all {n} ›', { n: recent.length })) : null) : null,
    h('button', { class: 'btn ghost block', onclick: () => pickExercise(null, { browse: true }) }, t('Browse exercises')));
}

function historyRow(w, closeList) {
  const v = workoutVolume(w);
  return h('button', { class: 'row tap', onclick: () => workoutSheet(w, closeList) },
    sportIcon('gym'),
    h('div', { class: 'grow' }, h('div', { class: 'nm' }, wName(w)), h('div', { class: 'muted small' }, tn(v.sets, '{date} · {n} set · {kg} kg lifted', '{date} · {n} sets · {kg} kg lifted', { date: niceDate(w.date), kg: fmt(v.volume) }))),
    w.kcal ? h('b', { class: 'num kc burnt' }, t('{kcal} kcal', { kcal: w.kcal })) : null);
}

/* ---------- Running workout: "Now & Next" ----------
   The plan (numbers from last time) is already filled in. The current set is shown big with one
   "Done · as planned" button; only numbers that were different need changing (− / + or typing). */
const planOf = s => ({ w: s.pw !== undefined ? s.pw : s.w, r: s.pr !== undefined ? s.pr : s.r });
const setText = s => `${s.w === '' || s.w == null ? '–' : fmt(num(s.w), 1)} × ${s.r === '' || s.r == null ? '–' : repsShown(s.r)}`;
const openIdx = w => w.items.map((it, i) => (it.sets.some(s => !s.done) ? i : -1)).filter(i => i >= 0);
// plan = true: the plan (= last time) even after a set was changed today ("From last time: …")
// the line under the exercise name on the Now card: the program and/or last time
// the progression helper's line on the Now card (only before the exercise's first set is done)
function progLine(w, it) {
  const g = it.prog;
  if (!g || it.sets.some(s => s.done)) return null;
  const range = `${fmt(g.lo)}–${fmt(g.hi)}`;
  if (g.kind === 'up') return h('div', { class: 'prog-tip up' }, h('b', {}, t('↑ New weight')), ' ', t('Last time all sets reached {reps} reps (the top of {range}), so today: {kg} kg × {lo}.', { reps: fmt(g.hi), range, kg: fmt(g.kg, 1), lo: fmt(g.lo) }));
  if (g.kind === 'more') return h('div', { class: 'prog-tip up' }, h('b', {}, t('↑ Ready for more')), ' ', t('Last time all sets reached {reps} reps (the top of {range}). Add a little weight or try a harder version.', { reps: fmt(g.hi), range }));
  if (g.kind === 'down') {
    const use = async () => { for (const s of it.sets) if (!s.done) s.w = String(g.kg); it.prog = { ...g, used: true }; await save(w); refresh(); };
    return h('div', { class: 'prog-tip' }, t('The last 2 times some sets stayed under {lo} reps at {kg} kg. A little lighter can help you get all the reps.', { lo: fmt(g.lo), kg: fmt(g.from, 1) }),
      g.used ? null : h('button', { class: 'btn soft small', onclick: use }, t('Use {kg} kg', { kg: fmt(g.kg, 1) })));
  }
  return null;
}
/* ---------- Warm-up sets (0.26.0, owner: "before a heavy exercise, suggest 2-3 lighter warm-up sets, e.g. 40 kg × 8, 60 kg × 5") ----------
   Shown on the Now card before the exercise's first working set. They live in it.warm, NOT in it.sets, so volume, records,
   history, kcal and the progression helper never count them. Numbers follow the working kg until the first one is ticked. */
const WARM = { // equipment: [lightest working kg that gets a warm-up, working kg from which 3 warm-ups, rounding step, lightest warm-up kg]
  Barbell: [40, 90, 2.5, 20], Machine: [30, 80, 2.5, 0], Cable: [25, 60, 2.5, 0], Dumbbell: [14, 30, 2, 0], Kettlebell: [16, 32, 4, 0] };
export function warmupPlan(kg, equipment, warm = false) {
  const c = WARM[equipment];
  if (!c || !(kg >= c[0])) return [];
  // muscle already warm from an earlier exercise in this workout: one ramp set is enough
  const steps = warm ? [[0.6, 5]] : kg >= c[1] ? [[0.4, 8], [0.6, 5], [0.8, 3]] : [[0.5, 8], [0.75, 5]];
  const out = [];
  for (const [p, r] of steps) {
    const w = Math.max(c[3], Math.round(kg * p / c[2]) * c[2]);
    if (w > 0 && w < kg && !out.some(x => x.w === w)) out.push({ w, r });
  }
  return out;
}
const warmedUp = (w, it, ex) => w.items.some(o => o !== it && o.sets.some(s => s.done) && (exOf(o).primary || []).some(m => (ex.primary || []).includes(m)));
function warmBox(w, it, ex, kgInput) {
  const box = h('div', { class: 'warm' });
  const draw = () => {
    if (settings.warmup === false || it.warmSkip || it.sets.some(s => s.done)) return box.replaceChildren();
    if (!(it.warm || []).some(x => x.done)) it.warm = warmupPlan(num(kgInput.value), ex.equipment, warmedUp(w, it, ex)).map(x => ({ w: String(x.w), r: String(x.r), done: false }));
    if (!it.warm.length) return box.replaceChildren();
    if (it.warm.every(x => x.done)) return box.replaceChildren(h('div', { class: 'muted small' }, t('✓ Warm-up done · now your working sets')));
    box.replaceChildren(
      h('div', { class: 'row' }, h('b', { class: 'grow' }, t('Warm up first')),
        h('button', { class: 'link small', onclick: async () => { if (Date.now() < tapLock) return; tapLock = Date.now() + 450; it.warmSkip = true; await save(w); refresh(); } }, t('Skip'))),
      h('div', { class: 'muted small' }, t('Lighter sets before your {kg} kg sets. Tap each one when done.', { kg: fmt(num(kgInput.value), 1) })),
      h('div', { class: 'setpills warm-pills' }, it.warm.map((x, i) => h('button', { class: 'setpill' + (x.done ? ' d' : ''), 'aria-pressed': x.done ? 'true' : 'false', onclick: async () => {
        if (Date.now() < tapLock) return; tapLock = Date.now() + 450;
        x.done = !x.done; await save(w);
        if (x.done) startRest(60, 0, null); // a short rest; not remembered as this exercise's rest
        refresh();
      } }, h('b', {}, setText(x)), h('span', {}, x.done ? t('warm-up {n} ✓', { n: i + 1 }) : t('warm-up {n}', { n: i + 1 }))))));
  };
  draw();
  box.redraw = draw;
  return box;
}
function nowText(it) {
  const p0 = planOf(it.sets[0] || {}), had = p0.r !== '' && p0.r != null;
  if (it.plan && planText(it.plan)) return had && it.sets.some(x => x.pw !== '' && x.pw != null) ? t('Your program: {plan} · last time {kg} kg', { plan: planText(it.plan), kg: fmt(num(p0.w), 1) }) : t('Your program: {plan}', { plan: planText(it.plan) });
  return had ? t('From last time: {plan}', { plan: planLine(it, true) }) : t('First time: set the kg and reps below');
}
function planLine(it, plan = false) {
  const ps = it.sets.map(x => (plan ? planOf(x) : { w: x.w, r: x.r })), w0 = ps[0] ? ps[0].w : '', r0 = ps[0] ? ps[0].r : ''; // the sets as they are now (changed ones included)
  const same = ps.every(p => p.w === w0 && p.r === r0);
  if (!ps.length || (w0 === '' && r0 === '')) return tn(it.sets.length, '{n} set · no numbers yet', '{n} sets · no numbers yet');
  if (!same) return ps.map(setText).join(sep());
  const reps = r0 ? repsShown(r0) : '–';
  return num(w0) ? t('{sets} × {reps} · {kg} kg', { sets: ps.length, reps, kg: fmt(num(w0), 1) }) : `${fmt(ps.length)} × ${reps}`;
}
// − [number] +  (tap the number to type)
function stepper(input, step, label) {
  const bump = d => { if (Date.now() < tapLock) return; const v = Math.max(0, Math.round((num(input.value) + d) * 100) / 100); input.value = v ? String(v) : (d < 0 ? '0' : String(v)); input.dispatchEvent(new Event('input')); };
  return h('div', { class: 'stepper' },
    h('button', { class: 'pm', 'aria-label': t('{label} minus {step}', { label, step: fmt(step, 1) }), onclick: () => bump(-step) }, '−'),
    h('label', { class: 'numbox' }, input, h('span', {}, label)),
    h('button', { class: 'pm', 'aria-label': t('{label} plus {step}', { label, step: fmt(step, 1) }), onclick: () => bump(step) }, '+'));
}
// A set is saved only with sensible numbers: 0-500 kg (0 = bodyweight) and 1-100 whole reps. A typo like 10000 kg
// would otherwise stay in Strength and Progress forever.
function checkSet(kgText, repsText) {
  const kt = normDigits(kgText).trim().replace(',', '.'), rt = normDigits(repsText).trim(); // Persian keyboard digits too
  if (kt !== '' && !/^\d+(\.\d+)?$/.test(kt)) return { err: t('Type the weight as a number, for example 22.5') }; // "o5" must not become 0 kg
  if (rt !== '' && !/^\d+$/.test(rt)) return { err: t('Reps are whole numbers, for example 8.') };
  const kg = num(kgText), r = num(repsText);
  if (String(kgText).trim() !== '' && !(kg >= 0 && kg <= 500)) return { err: t('Weight must be between 0 and 500 kg.') };
  if (!(r >= 1 && r <= 100)) return { err: r > 100 ? t('Reps must be 100 or fewer.') : t('How many reps? Use + or tap the number.') };
  return { w: String(kgText).trim() === '' ? '' : String(Math.round(kg * 100) / 100), r: String(Math.round(r)) };
}
const kgStep = ex => (ex.equipment === 'Dumbbell' || ex.equipment === 'Kettlebell' ? 1 : 2.5);

function activeView(root, w) {
  const mins = Math.max(0, Math.round((Date.now() - w.start) / 60000));
  const doneSets = w.items.reduce((a, it) => a + it.sets.filter(s => s.done).length, 0), allSets = w.items.reduce((a, it) => a + it.sets.length, 0);
  const open = openIdx(w);
  if (w.cur === undefined || !open.includes(w.cur)) w.cur = open.length ? open[0] : -1;
  const hd = header(wName(w), t('● {mins} min · {done} of {all} sets done', { mins, done: doneSets, all: allSets }));
  add(root, hd);
  const tick = setInterval(() => {
    const eb = hd.querySelector('.eyebrow');
    if (!eb || !document.body.contains(hd)) return clearInterval(tick);
    eb.textContent = t('● {mins} min · {done} of {all} sets done', { mins: Math.max(0, Math.round((Date.now() - w.start) / 60000)), done: doneSets, all: allSets });
  }, 30000);

  if (w.cur >= 0) {
    const it = w.items[w.cur], ex = exOf(it), si = it.sets.findIndex(s => !s.done), s = it.sets[si], plan = planOf(s);
    const kg = numInput(s.w, { 'aria-label': t('Weight in kg'), placeholder: fmt(0), class: 'big-in' });
    const reps = numInput(s.r, { 'aria-label': t('Reps'), inputMode: 'numeric', placeholder: fmt(0), class: 'big-in' });
    const doneBtn = h('button', { class: 'btn good block xl' });
    const label = () => { const same = String(num(kg.value)) === String(num(plan.w)) && String(num(reps.value)) === String(num(plan.r)) && plan.r !== ''; doneBtn.textContent = same ? t('✓  Done · as planned') : t('✓  Done · set {n}', { n: si + 1 }); };
    let nowPill = null;
    const pillNow = () => { if (nowPill) nowPill.textContent = setText({ w: kg.value, r: reps.value }); };
    const warm = warmBox(w, it, ex, kg);
    kg.addEventListener('input', () => { s.w = kg.value; save(w); label(); pillNow(); warm.redraw(); });
    reps.addEventListener('input', () => { s.r = reps.value; save(w); label(); pillNow(); });
    label();
    doneBtn.onclick = async () => {
      if (Date.now() < tapLock) return; tapLock = Date.now() + 450; // a double tap must not also hit the next card drawn under the finger
      const ck = checkSet(kg.value, reps.value);
      if (ck.err) return toast(ck.err, 'warn');
      // a program fills in the reps but not the kg: an empty kg would silently save a bodyweight set
      if (ck.w === '' && it.plan && !['Bodyweight', 'Bands', 'Other'].includes(ex.equipment)) { tapLock = 0; return toast(t('Type the kg you lifted first (0 = bodyweight).'), 'warn'); }
      s.w = ck.w; s.r = ck.r; s.done = true;
      // no numbers yet for the next set (first time doing this exercise): carry this set's numbers over
      const nx = it.sets.find(x => !x.done);
      if (nx) { if (nx.w === '' || nx.w == null) nx.w = s.w; if (nx.r === '' || nx.r == null) nx.r = s.r; }
      const finishedEx = it.sets.every(x => x.done);
      if (finishedEx) { const rest = openIdx(w); w.cur = rest.length ? rest[0] : -1; }
      await save(w);
      // 0.25.0: all sets at the top of the range → say what next time brings
      const nx2 = finishedEx && it.plan && progression([{ sets: it.sets.filter(x => x.done) }], it.plan, ex.equipment);
      const up = nx2 && nx2.kind === 'up' ? ' · ' + t('next time {kg} kg ↑', { kg: fmt(nx2.kg, 1) }) : '';
      if (finishedEx) toast((w.cur >= 0 ? t('{name} done ✓ · next: {next}', { name: ex.name, next: exOf(w.items[w.cur]).name }) : t('All exercises done! Tap Finish to save.')) + up);
      const ri = finishedEx && w.cur >= 0 ? w.items[w.cur] : it; // after the last set: the next exercise's rest
      startRest(restFor(ri), 0, ri.exId); refresh();
    };
    const pills = h('div', { class: 'setpills' }, it.sets.map((x, i) => h('button', { class: 'setpill' + (x.done ? ' d' : i === si ? ' c' : ''), onclick: () => setSheet(w, it, i) },
      h('b', {}, setText(x.done ? x : i === si ? { w: kg.value, r: reps.value } : x)), h('span', {}, x.done ? t('set {n} ✓', { n: i + 1 }) : i === si ? t('set {n} · now', { n: i + 1 }) : t('set {n}', { n: i + 1 })))));
    nowPill = pills.children[si] ? pills.children[si].querySelector('b') : null;
    add(root, h('section', { class: 'card now' },
      h('div', { class: 'row' }, h('span', { class: 'badge' }, t('Now')), h('span', { class: 'muted grow' }, t('Set {n} of {all}', { n: si + 1, all: it.sets.length })),
        h('button', { class: 'round small', 'aria-label': t('More for {name}', { name: ex.name }), onclick: () => exMenu(w, w.cur) }, '⋯')),
      h('div', { class: 'ex-head' },
        h('button', { class: 'thumb-btn', 'aria-label': t('How to do {name}: muscles, animation and steps', { name: ex.name }), onclick: () => exerciseSheet(ex) }, animation(ex, { small: true }) || thumb(ex)),
        h('button', { class: 'grow left', onclick: () => exerciseSheet(ex) }, h('div', { class: 'nm big2' }, ex.name), h('div', { class: 'muted small' }, nowText(it)), it.plan && it.plan.note ? h('div', { class: 'muted small' }, it.plan.note) : null)),
      progLine(w, it),
      warm,
      h('div', { id: 'rest-slot' }),
      stepper(kg, kgStep(ex), t('kg')), stepper(reps, 1, t('reps')),
      doneBtn,
      h('p', { class: 'muted small center' }, t('Only change a number if you did something different.')),
      pills));
  } else if (w.items.length) {
    add(root, h('section', { class: 'card now all-done' }, h('div', { class: 'big-emoji' }, '🎉'), h('h2', {}, t('All exercises done')),
      h('p', { class: 'muted' }, t('Great work. Finish to save the workout and see the calories you earned.')), h('div', { id: 'rest-slot' }),
      h('button', { class: 'btn good block xl', onclick: () => finish(w) }, t('✓  Finish workout'))));
  } else {
    add(root, h('section', { class: 'card now' }, h('p', { class: 'lead' }, t('Add your first exercise.')), h('div', { id: 'rest-slot' })));
  }

  const nextIdx = openIdx(w).filter(i => i !== w.cur);
  if (nextIdx.length) add(root, card(t('Next'), null, nextIdx.map(i => {
    const it = w.items[i], ex = exOf(it);
    return h('div', { class: 'row next-row' },
      h('button', { class: 'thumb-btn', 'aria-label': t('How to do {name}', { name: ex.name }), onclick: () => exerciseSheet(ex) }, thumb(ex)),
      h('button', { class: 'grow left', onclick: () => exMenu(w, i) }, h('div', { class: 'nm' }, ex.name), h('div', { class: 'muted small' }, planLine(it))),
      h('button', { class: 'btn ghost small-btn', onclick: async () => { if (Date.now() < tapLock) return; tapLock = Date.now() + 450; w.cur = i; await save(w); refresh(); window.scrollTo(0, 0); } }, t('Do now')));
  })));
  const doneIdx = w.items.map((it, i) => i).filter(i => !w.items[i].sets.some(s => !s.done) && w.items[i].sets.length);
  if (doneIdx.length) add(root, card(t('Done'), null, doneIdx.map(i => {
    const it = w.items[i], ex = exOf(it);
    return h('div', { class: 'row' },
      h('button', { class: 'thumb-btn', 'aria-label': t('How to do {name}', { name: ex.name }), onclick: () => exerciseSheet(ex) }, thumb(ex)),
      h('button', { class: 'grow left', onclick: () => exMenu(w, i) }, h('div', { class: 'nm' }, ex.name), h('div', { class: 'muted small num' }, it.sets.map(setText).join(sep()))),
      h('span', { class: 'ok-badge' }, '✓'));
  })));

  const nameInp = h('input', { type: 'text', value: wName(w), maxLength: 40, 'aria-label': t('Workout name'), onchange: e => { w.name = e.target.value.trim() || 'Workout'; save(w); refresh(); } });
  add(root,
    h('div', { class: 'row gap' },
      h('button', { class: 'btn ghost grow', onclick: () => pickExercise(async e => { w.items.push(await newItem(e.id)); if (w.cur < 0) w.cur = w.items.length - 1; await save(w); refresh(); }) }, t('+ Add exercise')),
      w.cur >= 0 || !w.items.length ? h('button', { class: 'btn primary grow', onclick: () => finish(w) }, t('Finish workout')) : null),
    h('section', { class: 'card' }, field(t('Workout name'), nameInp),
      h('button', { class: 'link danger-link', onclick: async () => { if (await confirmBox(t('Discard this workout? Nothing from it will be saved.'), t('Discard'))) { await db.del('workouts', w.id); refresh(); } } }, t('Discard workout'))));
}

// ⋯ for one exercise in the running workout.
function exMenu(w, i) {
  const it = w.items[i], ex = exOf(it);
  sheet(ex.name, (b, close) => {
    const act = (label, fn, cls = '') => h('button', { class: 'menu-row ' + cls, onclick: async () => { close(); await fn(); } }, label);
    add(b, h('p', { class: 'muted' }, planLine(it)),
      h('div', { class: 'setpills' }, it.sets.map((x, k) => h('button', { class: 'setpill' + (x.done ? ' d' : ''), onclick: () => { close(); setSheet(w, it, k); } }, h('b', {}, setText(x)), h('span', {}, x.done ? t('set {n} ✓', { n: k + 1 }) : t('set {n}', { n: k + 1 }))))),
      act(t('How to do it · muscles · animation'), () => exerciseSheet(ex)),
      act(t('History · what you did before'), () => historySheet(ex)),
      it.sets.some(s => !s.done) && (versionsOf(it.exId) || { list: [] }).list.length > 1 ? act(t('Swap for another version'), () => swapSheet(w, i)) : null,
      i !== w.cur && it.sets.some(s => !s.done) ? act(t('Do this exercise now'), async () => { tapLock = Date.now() + 450; w.cur = i; await save(w); refresh(); }) : null,
      act(t('+ Add a set'), async () => { const l = it.sets[it.sets.length - 1] || { w: '', r: '' }; const p = planOf(l); it.sets.push({ w: l.w, r: l.r, pw: p.w, pr: p.r, done: false }); await save(w); refresh(); }),
      it.sets.length > 1 ? act(t('− Remove the last set'), async () => { const l = it.sets[it.sets.length - 1]; if (l.done && !(await confirmBox(t('Set {n} is already done ({set}). Remove it?', { n: it.sets.length, set: setText(l) }), t('Remove')))) return; it.sets.pop(); await save(w); refresh(); }) : null,
      act(t('Remove from this workout'), async () => { if (await confirmBox(t('Remove {name} from this workout?', { name: ex.name }), t('Remove'))) { w.items.splice(i, 1); w.cur = undefined; await save(w); refresh(); } }, 'danger-text'));
  });
}

// Swap an exercise in the running workout for another version (V-bar ⇄ rope ...). Done sets stay with the old one (they
// were lifted with it); the sets still to do move to the new version, with its own "last time" numbers.
function swapSheet(w, i) {
  const it = w.items[i], vs = versionsOf(it.exId);
  versionPicker(it.exId, async v => {
    if (v.id === it.exId) return;
    const left = it.sets.filter(s => !s.done).length, done = it.sets.filter(s => s.done);
    const nu = await newItem(v.id, it.plan ? { ...it.plan, sets: left } : null, left);
    if (!it.plan) { // keep the set count the user had
      while (nu.sets.length > left) nu.sets.pop();
      while (nu.sets.length < left) { const l = nu.sets[nu.sets.length - 1] || { w: '', r: '' }; nu.sets.push({ w: l.w, r: l.r, pw: l.w, pr: l.r, done: false }); }
    }
    if (done.length) { it.sets = done; w.items.splice(i + 1, 0, nu); w.cur = i + 1; } else { w.items[i] = nu; w.cur = i; }
    tapLock = Date.now() + 450; await save(w); toast(t('Swapped to {name}', { name: data.exById.get(v.id).name })); refresh();
  }, vs ? vs.family : null);
}
// Sheet with every version of an exercise's family: picture, version label, name; "i" opens its info.
export function versionPicker(exId, onPick, family = null, { title } = {}) {
  const vs = versionsOf(exId);
  if (!vs) return pickExercise(onPick);
  sheet(title || t('Other versions'), (b, close) => {
    add(b, vs.list.map(v => h('div', { class: 'row' + (v.id === exId ? ' on-row' : '') },
      h('button', { class: 'ex-open', onclick: () => { close(); onPick(v.ex); } }, thumb(v.ex),
        h('div', { class: 'grow' }, h('div', { class: 'nm' }, v.label + (v.id === exId ? ' ✓' : '')), h('div', { class: 'muted small' }, v.ex.name))),
      h('button', { class: 'round small', 'aria-label': t('How to do {name}', { name: v.ex.name }), onclick: () => exerciseSheet(v.ex) }, 'i'))),
      h('button', { class: 'btn ghost block', onclick: () => { close(); pickExercise(onPick); } }, t('Search all exercises')));
  }, { full: true });
}

// Change one set (plan already there; − / + or type).
function setSheet(w, it, i) {
  const s = it.sets[i], plan = planOf(s), ex = exOf(it);
  sheet(t('{name} · set {n}', { name: ex.name, n: i + 1 }), (b, close) => {
    const kg = numInput(s.w, { 'aria-label': t('Weight in kg'), placeholder: fmt(0), class: 'big-in' });
    const reps = numInput(s.r, { 'aria-label': t('Reps'), inputMode: 'numeric', placeholder: fmt(0), class: 'big-in' });
    add(b, h('p', { class: 'muted' }, s.done ? t('Plan: {set} · done ✓', { set: setText(plan) }) : t('Plan: {set}', { set: setText(plan) })),
      stepper(kg, kgStep(ex), t('kg')), stepper(reps, 1, t('reps')),
      h('div', { class: 'row gap' },
        s.done ? h('button', { class: 'btn ghost', onclick: async () => { s.done = false; w.cur = w.items.indexOf(it); await save(w); close(); refresh(); } }, t('Not done')) : null,
        h('button', { class: 'btn primary grow', onclick: async () => {
          const ck = checkSet(kg.value, reps.value);
          if (ck.err && (s.done || reps.value.trim() !== '')) return toast(ck.err, 'warn');
          if (ck.err) { s.w = kg.value; s.r = reps.value; } else { s.w = ck.w; s.r = ck.r; } // an unfinished plan may stay empty
          await save(w); close(); refresh();
        } }, t('Save'))));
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
  if (!sets) return toast(t('Do at least one set before finishing (tap Done after a set).'), 'warn');
  const open = w.items.reduce((a, it) => a + it.sets.filter(s => !s.done).length, 0);
  if (open && !(await confirmBox(tn(open, '{n} set is not done and will be left out. Finish anyway?', '{n} sets are not done and will be left out. Finish anyway?'), t('Finish')))) return;
  // keep only what was actually done
  w.items = w.items.map(it => ({ ...it, sets: it.sets.filter(s => s.done) })).filter(it => it.sets.length);
  const prs = [];
  for (const it of w.items) {
    const hist = await exerciseHistory(it.exId);
    const best = Math.max(...it.sets.map(setScore));
    if (hist.length && best > Math.max(...hist.map(x => x.score)) + 0.0001) prs.push(it);
  }
  w.finished = true; w.end = Date.now(); delete w.cur;
  const kgNow = await currentWeight();
  w.kcal = workoutBurn(w, kgNow); w.bonus = bonusOf(w.kcal);
  await save(w);
  const mins = Math.max(1, Math.round((w.end - w.start) / 60000));
  const summary = tn(sets, '{name} · {n} set · {kg} kg lifted · {mins} min', '{name} · {n} sets · {kg} kg lifted · {mins} min', { name: '\u2068' + wName(w) + '\u2069', kg: fmt(volume), mins });
  const sweat = await sweatGain(w.date, { skip: { w } }).catch(() => null); // 0.28.0: drink it back (what the day's goal gained)
  celebrate({ sport: 'gym', kcal: w.kcal, bonus: w.bonus, date: w.date, sweat,
    label: prs.length ? t('{summary} · ★ new best: {names}', { summary, names: prs.map(p => exOf(p).name).join(sep()) }) : summary });
  refresh();
}

function workoutSheet(w, closeList) {
  sheet(wName(w), (b, close) => {
    const v = workoutVolume(w);
    add(b, h('p', { class: 'muted' }, w.kcal
      ? tn(v.sets, '{date} · {n} set · {kg} kg lifted · ≈ {kcal} kcal burned (+{bonus} to the food budget)', '{date} · {n} sets · {kg} kg lifted · ≈ {kcal} kcal burned (+{bonus} to the food budget)', { date: niceDate(w.date), kg: fmt(v.volume), kcal: w.kcal, bonus: w.bonus })
      : tn(v.sets, '{date} · {n} set · {kg} kg lifted', '{date} · {n} sets · {kg} kg lifted', { date: niceDate(w.date), kg: fmt(v.volume) })),
      w.items.map(it => { const ex = exOf(it); return h('div', { class: 'row' },
        h('button', { class: 'thumb-btn', 'aria-label': t('How to do {name}', { name: ex.name }), onclick: () => exerciseSheet(ex) }, thumb(ex)),
        h('div', { class: 'grow' }, h('div', { class: 'nm' }, ex.name), h('div', { class: 'muted small num' }, it.sets.map(setText).join(sep())),
          (it.warm || []).some(x => x.done) ? h('div', { class: 'muted small num' }, t('Warm-up: {sets}', { sets: it.warm.filter(x => x.done).map(setText).join(sep()) })) : null)); }),
      h('div', { class: 'row gap' },
        h('button', { class: 'btn ghost grow', onclick: async () => {
          // in the shown language ("Workout" → "Træningspas"), and only once: a routine with the same name and exercises already exists → say so
          const name = wName(w), exIds = w.items.map(i => i.exId), all = await db.all('routines');
          if (all.some(r => r.name === name && r.exIds.join() === exIds.join())) { close(); toast(t('"{name}" is already one of your routines.', { name })); return; }
          const rid = await db.put('routines', { name, exIds });
          if (w.rid == null || !all.some(r => r.id === w.rid)) await save({ ...w, rid }); // keep a workout that belongs to an EXISTING routine with it (a deleted one's workout moves to the new routine, 0.20.2)
          close(); toast(t('Saved as a routine.')); refresh(); } }, t('Save as routine')),
        h('button', { class: 'btn danger', onclick: async () => {
          if (!(await confirmBox(t('Delete this workout? This cannot be undone.')))) return;
          await db.del('workouts', w.id); close(); closeList && closeList(); toast(t('Workout deleted')); refresh();
        } }, t('Delete'))));
  });
}

function routineSheet(r) {
  // items: [{ exId, plan }] — written back as exIds + plan (plan only when some exercise has one; 0.24.0)
  const cur = r ? { ...r, items: r.exIds.map((exId, i) => ({ exId, plan: planAt(r, i) })) } : { name: '', items: [] };
  sheet(r ? t('Edit routine') : t('New routine'), (b, close) => {
    const nm = h('input', { type: 'text', value: cur.name, placeholder: t('e.g. Push day'), maxLength: 40 });
    const list = h('div');
    const draw = () => list.replaceChildren(...cur.items.map((x, i) => {
      const ex = data.exById.get(x.exId), del = h('button', { class: 'round small', 'aria-label': ex ? t('Remove {name}', { name: ex.name }) : t('Remove missing exercise'), onclick: () => { cur.items.splice(i, 1); draw(); } }, '✕');
      if (!ex) return h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', { class: 'nm' }, t('Missing exercise')), h('div', { class: 'muted small' }, t('This exercise no longer exists. Remove it with ✕.'))), del);
      const vs = versionsOf(ex.id);
      return h('div', { class: 'row' }, h('button', { class: 'thumb-btn', 'aria-label': t('How to do {name}', { name: ex.name }), onclick: () => exerciseSheet(ex) }, thumb(ex)),
        h('div', { class: 'grow' }, h('div', { class: 'nm' }, ex.name),
          h('div', { class: 'row gap wrap' },
            h('button', { class: 'link', onclick: () => planSheet(x.plan, p => { x.plan = p; draw(); }, x.exId) }, x.plan && planText(x.plan) ? planText(x.plan) : t('Sets & reps: from last time')),
            vs && vs.list.length > 1 ? h('button', { class: 'link', onclick: () => versionPicker(ex.id, e => { x.exId = e.id; if (x.plan) x.plan = { ...x.plan, exId: e.id }; draw(); }) }, t('Other versions')) : null)),
        del);
    }));
    draw();
    add(b, field(t('Name'), nm), list,
      h('button', { class: 'btn ghost block', onclick: () => pickExercise(ex => { cur.items.push({ exId: ex.id, plan: null }); draw(); }) }, t('+ Add exercise')),
      h('div', { class: 'row gap' },
        r ? h('button', { class: 'btn danger', onclick: async () => { if (!await confirmBox(t('Delete the routine "{name}"? Workouts you already did stay in your history.', { name: r.name }))) return; await db.del('routines', r.id); close(); toast(t('Routine deleted')); refresh(); } }, t('Delete')) : null,
        h('button', { class: 'btn primary grow', onclick: async () => {
          if (!nm.value.trim() || !cur.items.length) return toast(t('Add a name and at least one exercise.'), 'warn');
          const oldName = r ? r.name : null;
          const rec = withItems({ ...cur, name: nm.value.trim() }, cur.items); delete rec.items;
          await db.put('routines', rec);
          // renamed: older workouts (from before routine ids) are linked by the old name, so they keep counting for it
          if (r && oldName !== rec.name) for (const w of await db.all('workouts')) if (w.rid === undefined && w.name === oldName) await db.put('workouts', { ...w, rid: r.id });
          close(); refresh();
        } }, t('Save routine'))));
  }, { full: true });
}
// routine + [{exId, plan}] → routine with exIds and an aligned plan (left out when no exercise has one)
export function withItems(r, items) {
  const out = { ...r, exIds: items.map(x => x.exId) };
  if (items.some(x => x.plan)) out.plan = items.map(x => (x.plan ? { ...x.plan, exId: x.exId } : { exId: x.exId }));
  else delete out.plan;
  return out;
}
// Sets / reps of one exercise in a routine (from an imported program, or typed here). Empty = "from last time".
export function planSheet(plan, done, exId = null) {
  sheet(t('Sets & reps'), (b, close) => {
    const p = plan || {};
    const sets = numInput(p.sets ? String(p.sets) : '', { 'aria-label': t('Sets'), inputMode: 'numeric', placeholder: '–' });
    const repsTxt = p.per && p.per.length ? p.per.join('/') : p.reps == null ? '' : String(p.reps) + (p.top ? '-' + p.top : '');
    const reps = h('input', { type: 'text', value: repsTxt, placeholder: t('e.g. 8-12'), maxLength: 20, 'aria-label': t('Reps') });
    const note = h('input', { type: 'text', value: p.note || '', placeholder: t('Note (optional)'), maxLength: 120 });
    // 0.25.0: rest between sets for this exercise (seconds or m:ss); empty = Settings → Rest timer
    const rest = h('input', { type: 'text', inputMode: 'numeric', value: p.rest ? (p.rest % 60 ? String(p.rest) : `${p.rest / 60}:00`) : '', placeholder: t('{s} s (your normal rest)', { s: settings.rest }), maxLength: 6, 'aria-label': t('Rest between sets') });
    add(b, h('p', { class: 'muted' }, t('Leave both empty to use your numbers from last time.')),
      field(t('Sets'), sets), field(t('Reps (8, 8-12, 12/10/8 or AMRAP)'), reps), field(t('Rest between sets (seconds, or 2:00)'), rest), field(t('Note'), note),
      h('button', { class: 'btn primary block', onclick: () => {
        const sv = normDigits(sets.value).trim(), n = sv === '' ? null : /^\d{1,2}$/.test(sv) ? +sv : NaN, rt = normDigits(reps.value).trim().replace(/[–—]/g, '-');
        if (n != null && !(Number.isInteger(n) && n >= 1 && n <= 20)) return toast(t('Sets: a whole number from 1 to 20.'), 'warn');
        let r = null, top = null, per = null;
        if (rt) {
          let m;
          if ((m = /^(\d{1,3})(?:\s*-\s*(\d{1,3}))?\+?$/.exec(rt))) { r = +m[1]; top = m[2] ? +m[2] : null; if (top != null && top < r) [r, top] = [top, r]; if (top === r) top = null; }
          else if (/^\d{1,3}(\s*\/\s*\d{1,3})+$/.test(rt)) { per = rt.split('/').map(Number); r = per[0]; }
          else if (/^(amrap|max)$/i.test(rt)) r = 'AMRAP';
          else if (/^\d{1,3}\s*(s|sec|min)$/i.test(rt)) r = rt.replace(/\s*(sec)$/i, ' s').replace(/(\d)(s|min)$/i, '$1 $2');
          else return toast(t('Reps: like 8, 8-12, 12/10/8 or AMRAP.'), 'warn');
          if ([r, top, ...(per || [])].some(x => typeof x === 'number' && !(x >= 1 && x <= 100))) return toast(t('Reps must be 100 or fewer.'), 'warn');
        }
        const rv = normDigits(rest.value).trim().replace(/[.,]/g, ':'); let rs = null, mr;
        if (rv) {
          if ((mr = /^(\d{1,3})\s*(s|sek|sec)?$/i.exec(rv))) rs = +mr[1];
          else if ((mr = /^(\d{1,2}):(\d{2})$/.exec(rv))) rs = +mr[1] * 60 + +mr[2];
          else if ((mr = /^(\d{1,2})\s*min$/i.exec(rv))) rs = +mr[1] * 60;
          if (!(rs >= 10 && rs <= 900)) return toast(t('Rest: 10 seconds to 15 minutes (like 90 or 2:00).'), 'warn');
        }
        const sOut = per ? (n || per.length) : n;
        if (exId && rs && rs !== p.rest) forgetRest(exId);
        const out = { ...(plan || {}), sets: sOut, reps: r, top, per, note: note.value.trim() };
        if (rs) out.rest = rs; else delete out.rest;
        close(); done(sOut == null && r == null && !out.note && !rs ? null : out);
      } }, t('Save')));
  });
}

export function pickExercise(onPick, { browse = false, query = '' } = {}) {
  sheet(browse ? t('Exercises') : t('Choose exercise'), (b, close) => {
    let part = 'All', equip = 'All';
    const q = h('input', { type: 'search', value: query, placeholder: t('Search {n} exercises', { n: data.exercises.filter(e => !e.hidden).length }), autocomplete: 'off' });
    const chipRow = (items, get, set) => { const row = h('div', { class: 'chips scroll' }); const d = () => row.replaceChildren(...items.map(v => h('button', { class: 'chip' + (get() === v ? ' on' : ''), onclick: () => { set(v); d(); draw(); } }, t(v)))); d(); return row; }; // v (English) filters; only the shown text is translated
    const list = h('div', { class: 'results' });
    let all = false; // 0.20.2: the list stopped at 80 without saying so ("All": 80 of 823) → "Show all N" button
    const draw = () => {
      const found = searchExercises(q.value.trim(), part, equip, Infinity), res = all ? found : found.slice(0, 80);
      list.replaceChildren(...(res.length ? res.map(ex => h('div', { class: 'row' },
        h('button', { class: 'ex-open', onclick: () => { if (browse) exerciseSheet(ex, draw); else { close(); onPick(ex); } } }, thumb(ex), h('div', { class: 'grow' }, h('div', { class: 'nm' }, ex.name), h('div', { class: 'muted small' }, `${muscles(ex)} · ${t(ex.equipment)}`))),
        browse ? null : h('button', { class: 'round small', 'aria-label': t('How to do {name}', { name: ex.name }), onclick: () => exerciseSheet(ex, draw) }, 'i')))
        : [h('p', { class: 'muted' }, t('No exercise matches.'))]),
        ...(found.length > res.length ? [h('button', { class: 'btn ghost block', onclick: () => { all = true; draw(); } }, t('Show all {n}', { n: fmt(found.length) }))] : []),
        h('button', { class: 'btn ghost block', onclick: () => customExSheet(q.value.trim(), ex => { if (browse) draw(); else { close(); onPick(ex); } }) }, t('+ Create my own exercise')));
    };
    q.addEventListener('input', () => { all = false; draw(); });
    add(b, q, chipRow(['All', ...Object.keys(BODY_PARTS)], () => part, v => { part = v; all = false; }), chipRow(['All', 'Barbell', 'Dumbbell', 'Cable', 'Machine', 'Bodyweight', 'Kettlebell', 'Bands'], () => equip, v => { equip = v; all = false; }), list);
    draw();
  }, { full: true });
}

// Create an own exercise, or change one (old = its customExercises record). Body part is stored as its muscle list.
export function customExSheet(name, done, old) {
  sheet(old ? t('Change my exercise') : t('My own exercise'), (b, close) => {
    const nm = h('input', { type: 'text', value: old ? old.name : name || '', placeholder: t('Exercise name'), maxLength: 50 });
    const partNow = old ? Object.keys(BODY_PARTS).find(p => BODY_PARTS[p].join() === (old.primary || []).join()) || Object.keys(BODY_PARTS).find(p => BODY_PARTS[p].includes((old.primary || [])[0])) : null; // own exercises saved as "Arms" (before 0.25.0) open as Biceps
    const part = h('select', {}, Object.keys(BODY_PARTS).map(p => h('option', { value: p, selected: p === partNow }, t(p))));
    const eqs = ['Barbell', 'Dumbbell', 'Cable', 'Machine', 'Bodyweight', 'Other'];
    const eq = h('select', {}, eqs.map(p => h('option', { value: p, selected: old && old.equipment === p }, t(p))));
    add(b, field(t('Name'), nm), field(t('Body part'), part), field(t('Equipment'), eq),
      h('button', { class: 'btn primary block', onclick: async () => {
        if (!nm.value.trim()) return toast(t('Give the exercise a name.'), 'warn');
        const rec = { ...(old || {}), name: nm.value.trim(), primary: BODY_PARTS[part.value], equipment: eq.value };
        rec.id = await db.put('customExercises', rec);
        const row = customExRow(rec), had = data.exById.get(row.id);
        if (had) Object.assign(had, row); else { data.exercises.unshift(row); data.exById.set(row.id, row); }
        close(); done(had || row);
      } }, old ? t('Save changes') : t('Save exercise')));
  });
}

// Own exercises: change or delete. Deleting only hides it: past workouts keep their sets and name; it is taken out of routines.
async function customExButtons(ex, closeInfo, changed) {
  const id = Number(ex.id.slice(2)), rec = await db.get('customExercises', id);
  if (!rec || rec.deleted) return null;
  return h('div', { class: 'row gap' },
    h('button', { class: 'btn', onclick: () => customExSheet('', () => { closeInfo(); toast(t('Exercise changed')); refresh(); changed && changed(); }, rec) }, t('Change')),
    h('button', { class: 'btn danger', onclick: async () => {
      const routines = (await db.all('routines')).filter(r => r.exIds.includes(ex.id));
      const inR = !routines.length ? '' : ' ' + (routines.length === 1 ? t('It is also taken out of your routine "{name}".', { name: routines[0].name }) : t('It is also taken out of {n} routines.', { n: routines.length }));
      if (!await confirmBox(t('Delete "{name}"? Workouts you already did keep it.', { name: ex.name }) + inR)) return;
      await db.put('customExercises', { ...rec, deleted: true });
      for (const r of routines) await db.put('routines', withItems(r, r.exIds.map((exId, i) => ({ exId, plan: planAt(r, i) })).filter(x => x.exId !== ex.id)));
      ex.hidden = true; closeInfo(); toast(t('Exercise deleted')); refresh(); changed && changed();
    } }, t('Delete')));
}

// Where each muscle is, in plain words (shown under the body diagram).
const WHERE = { chest: 'the chest', abs: 'the belly (six-pack)', obliques: 'the sides of the belly', biceps: 'front of the upper arm', triceps: 'back of the upper arm',
  forearm: 'lower arm and grip', front_deltoids: 'front of the shoulder', back_deltoids: 'back of the shoulder', upper_back: 'upper back and lats (the "wings")',
  lower_back: 'lower back', trapezius: 'between neck and shoulders', quadriceps: 'front of the thigh', hamstring: 'back of the thigh', gluteal: 'the bum (glutes)',
  calves: 'back of the lower leg', adductor: 'inner thigh', abductors: 'outer hip', neck: 'the neck' };
// Front + back body with the worked muscles in red, and a list of them (every exercise, with or without a drawing).
function musclesSection(ex) {
  const row = (m, cls, kind) => h('div', { class: 'mm-item' }, h('i', { class: 'dot ' + cls }),
    h('div', {}, h('b', {}, t(MUSCLE_LABEL[m] || m)), h('span', { class: 'muted small' }, ` · ${kind} · ${t(WHERE[m] || '')}`)));
  return h('section', { class: 'mm-section' },
    h('h3', {}, t('Muscles worked')),
    h('div', { class: 'mm-big', html: muscleSvg(ex.primary, ex.secondary, 230) }),
    h('div', { class: 'mm-caps' }, h('span', {}, t('Front|view')), h('span', {}, t('Back|view'))),
    h('div', { class: 'mm-list' },
      ex.primary.length ? ex.primary.map(m => row(m, 'hot', t('main'))) : h('p', { class: 'muted small' }, t('Works the whole body.')),
      ex.secondary.filter(m => !ex.primary.includes(m)).map(m => row(m, 'warm', t('helps')))));
}

// "Other versions": chips for the rest of the family (tap = that version's info)
function versionChips(ex, close, changed) {
  const vs = versionsOf(ex.id);
  if (!vs || vs.list.length < 2) return null;
  return h('div', { class: 'versions' }, h('div', { class: 'muted small' }, t('Other versions')),
    h('div', { class: 'chips wrap' }, vs.list.map(v => h('button', { class: 'chip' + (v.id === ex.id ? ' on' : ''), 'aria-pressed': String(v.id === ex.id),
      onclick: () => { if (v.id === ex.id) return; close(); setTimeout(() => exerciseSheet(v.ex, changed), 60); } }, v.label))));
}
/* ---------- history of one exercise (0.25.0) ---------- */
// Records with their dates, a chart (1-rep max / heaviest / total kg), every session newest first (★ = a record that day,
// tap = that workout), and the other versions of the exercise that have their own history.
export function historySheet(ex) {
  sheet(t('History'), async b => {
    const hist = await exerciseHistory(ex.id), all = await db.all('workouts');
    add(b, h('h2', { class: 'ex-title' }, ex.name));
    if (!hist.length) add(b, h('p', { class: 'muted' }, t('You haven\'t done this exercise yet. Your sets show up here after a workout.')));
    else {
      const weighted = hist.some(x => x.top > 0);
      const vol = x => x.sets.reduce((a, s) => a + num(s.w) * num(s.r), 0), totReps = x => x.sets.reduce((a, s) => a + num(s.r), 0);
      const best = f => hist.reduce((a, x) => (f(x) > f(a) ? x : a), hist[0]); // the FIRST time a record was reached
      const heavy = best(x => x.top), many = best(x => x.reps), e1 = best(x => x.best), big = best(weighted ? vol : totReps);
      const heavySet = heavy.sets.filter(s => num(s.w) === heavy.top).reduce((a, s) => (num(s.r) > num(a.r) ? s : a));
      const rec = (label, value, x) => h('div', { class: 'rec' }, h('span', { class: 'muted small' }, label), h('b', {}, value), h('span', { class: 'muted small' }, niceDate(x.date)));
      add(b, h('div', { class: 'recs' },
        weighted ? rec(t('Heaviest'), t('{kg} kg × {reps}', { kg: fmt(heavy.top, 1), reps: repsShown(heavySet.r) }), heavy) : null,
        rec(t('Most reps in a set'), fmt(many.reps), many),
        weighted && e1.best > 0 ? rec(t('Best 1-rep max (estimated)'), t('{kg} kg', { kg: fmt(e1.best, 1) }), e1) : null,
        rec(weighted ? t('Most kg in one workout') : t('Most reps in one workout'), weighted ? t('{kg} kg', { kg: fmt(vol(big)) }) : fmt(totReps(big)), big)));
      // chart
      const kinds = weighted ? [['e1', t('1-rep max')], ['top', t('Heaviest')], ['vol', t('Total kg')]] : [['reps', t('Most reps')], ['tot', t('Total reps')]];
      let kind = kinds[0][0];
      const val = { e1: x => x.best, top: x => x.top, vol, reps: x => x.reps, tot: totReps };
      const seg = h('div', { class: 'seg' }), chart = h('div');
      const drawChart = () => {
        seg.replaceChildren(...kinds.map(([k, l]) => h('button', { class: kind === k ? 'on' : '', onclick: () => { kind = k; drawChart(); } }, l)));
        const pts = hist.filter(x => !weighted || x.top > 0).slice(-30).map(x => ({ label: niceDate(x.date), y: Math.round(val[kind](x) * 10) / 10 }));
        chart.replaceChildren(lineChart(pts, { unit: kind === 'reps' || kind === 'tot' ? t('reps') : t('kg') }));
      };
      drawChart();
      add(b, seg, chart);
      // sessions, newest first
      const recIds = new Set([heavy, many, e1, big].map(x => x.workoutId + '|' + x.date));
      add(b, h('h3', {}, tn(hist.length, '{n} time', '{n} times')), h('div', { class: 'hist-list' }, hist.slice().reverse().map(x => {
        const wk = all.find(z => z.id === x.workoutId);
        return h('button', { class: 'row tap hist-row', onclick: () => wk && workoutSheet(wk) },
          h('div', { class: 'grow' }, h('div', { class: 'nm' }, niceDate(x.date), recIds.has(x.workoutId + '|' + x.date) ? h('span', { class: 'star', 'aria-label': t('record') }, ' ★') : null),
            h('div', { class: 'muted small' }, x.sets.map(setText).join(sep()))));
      })));
    }
    // the other versions with their own history ("Rope pushdown · 6 times ›")
    const vs = versionsOf(ex.id);
    if (vs) {
      const others = [];
      for (const v of vs.list) if (v.id !== ex.id) { const n = (await exerciseHistory(v.id)).length; if (n) others.push([v, n]); }
      if (others.length) add(b, h('h3', {}, t('Other versions')), others.map(([v, n]) => h('button', { class: 'link block', onclick: () => historySheet(v.ex) }, tn(n, '{name} · {n} time ›', '{name} · {n} times ›', { name: v.ex.name }))));
    }
  }, { full: true });
}

export function exerciseSheet(ex, changed) {
  sheet(t('Exercise'), async (b, close) => {
    const hist = await exerciseHistory(ex.id);
    add(b,
      h('h2', { class: 'ex-title' }, ex.name),
      h('div', { class: 'muted' }, t(ex.equipment)),
      versionChips(ex, close, changed),
      animation(ex) || (ex.drawings.length ? (() => { const one = h('div', { class: 'draw-pair one' }, h('figure', {}, h('img', { class: 'draw', src: ex.drawings[0], alt: ex.name, onerror: () => one.remove() }))); return one; })() : null),
      musclesSection(ex),
      hist.length ? (hist.some(x => x.top > 0)
        ? h('div', {}, h('h3', {}, t('Your progress · estimated 1-rep max')),
          lineChart(hist.filter(x => x.top > 0).map(x => ({ label: niceDate(x.date), y: x.best })), { unit: t('kg') }), // a bodyweight day is not a 0 kg max
          h('div', { class: 'muted small' }, tn(hist.length, 'Heaviest set: {kg} kg · logged {n} time', 'Heaviest set: {kg} kg · logged {n} times', { kg: fmt(Math.max(...hist.map(x => x.top)), 1) })))
        : h('div', {}, h('h3', {}, t('Your progress · most reps in a set')),
          lineChart(hist.map(x => ({ label: niceDate(x.date), y: x.reps })), { unit: t('reps') }),
          h('div', { class: 'muted small' }, tn(hist.length, 'Best set: {reps} reps · logged {n} time', 'Best set: {reps} reps · logged {n} times', { reps: Math.max(...hist.map(x => x.reps)) })))) : null,
      hist.length ? h('button', { class: 'btn soft block', onclick: () => historySheet(ex) }, t('History · records and every session ›')) : null,
      ex.steps.length ? h('div', {}, h('h3', {}, t('How to do it')), h('ol', { class: 'steps' }, ex.steps.map(s => String(s).replace(/<[^>]*>|&nbsp;/g, ' ').trim()).filter(s => s && !/^(steps|tips?|trin|tip|مراحل|نکته):?$/i.test(s)).map(s => h('li', {}, s)))) : null,
      ex.tips && ex.tips.length ? h('div', {}, h('h3', {}, t('Tips')), h('ul', { class: 'steps' }, ex.tips.map(s => h('li', {}, s)))) : null,
      ex.custom ? h('div', {}, h('h3', {}, t('Your own exercise')), await customExButtons(ex, close, changed)) : null);
  }, { full: true });
}
