// Sports & activities (running, basketball, volleyball...): minutes + how hard → calories burned.
// Burned calories are estimated with MET values (energy cost of an activity compared with sitting still) from the
// Compendium of Physical Activities (Ainsworth et al.): kcal = (MET − 1) × body weight (kg) × hours. The "− 1"
// leaves out what the body burns anyway at rest, which is already part of the daily calorie goal.
// HALF of the burned calories is added to the day's food budget (owner's choice): estimates tend to run high.
import { h, add, db, fmt, signed, num, today, addDays, niceDate, dayInText, settings } from './core.js';
import { sheet, numInput, toast, confirmBox, backable } from './ui.js';
import { t, tn } from './i18n.js';
import { sweatGain, sweatWaterOn, litresOf } from './sweat.js';

// [id, name, [[level, MET, hint], ...], extra]  (Padel has no Compendium entry; it uses the doubles racket-sport values.)
// extra (0.26.1): { note: a line shown under the levels, min: the minutes filled in when it is picked }
export const SPORTS = [
  // owner 0.26.1: a whole gym session in one entry (for days the workout was not logged set by set). 2024 Compendium:
  // light = old code 02130 "weightlifting, light or moderate effort" 3.0 (1993/2000; 2024 has no light code, 02056 is 3.0 too),
  // moderate = 02054 "resistance training, multiple exercises, 8-15 reps" 3.5 (the same MET as logged workouts),
  // heavy = 02052 "squats, deadlift, slow or explosive effort" 5.0 (not 02050's 6.0: heavy sessions rest 2-5 min a set).
  ['gym', 'Gym workout', [['Light', 3.0, 'easy pace, long breaks'], ['Moderate', 3.5, 'several exercises, 8⁠–⁠15 reps'], ['Heavy lifting', 5.0, 'big lifts, low reps']],
    { min: 60, note: 'Count the whole session, breaks included. Logged the workout set by set? Then it is already counted.' }],
  ['running', 'Running', [['Easy jog', 7.0, '≈ 8 km/h'], ['Steady', 9.8, '≈ 10 km/h'], ['Fast', 11.8, '≈ 13 km/h']]],
  ['basketball', 'Basketball', [['Shooting around', 4.5], ['Game', 8.0], ['Hard game', 10.0]]],
  ['volleyball', 'Volleyball', [['Casual', 3.0], ['Competitive', 6.0], ['Beach', 8.0]]],
  ['football', 'Football', [['Casual', 7.0], ['Match', 10.0]]],
  ['handball', 'Handball', [['Casual', 8.0], ['Match', 12.0]]],
  ['padel', 'Padel', [['Easy', 5.0], ['Game', 6.0], ['Hard game', 7.3]]],
  ['tennis', 'Tennis', [['Doubles', 6.0], ['Singles', 8.0]]],
  ['badminton', 'Badminton', [['Social', 5.5], ['Competitive', 7.0]]],
  ['tabletennis', 'Table tennis', [['Casual', 4.0], ['Competitive', 6.0]]],
  ['cycling', 'Cycling', [['Easy', 4.0, '< 16 km/h'], ['Moderate', 6.8, '16–19 km/h'], ['Fast', 8.0, '19–22 km/h']]],
  ['walking', 'Walking', [['Easy', 3.0, '≈ 4 km/h'], ['Brisk', 4.3, '≈ 5.5 km/h'], ['Uphill', 6.0]]],
  ['hiking', 'Hiking', [['Easy trail', 5.3], ['Hills', 6.0], ['Heavy pack', 7.8]]],
  ['swimming', 'Swimming', [['Easy', 5.8], ['Steady laps', 8.3], ['Hard laps', 9.8]]],
  ['rowing', 'Rowing machine', [['Easy', 4.8], ['Moderate', 7.0], ['Hard', 8.5]]],
  ['boxing', 'Boxing', [['Bag work', 5.5], ['Sparring', 7.8]]],
  // owner 0.20.0: indoor climbing gym ("going up the levels"). 2024 Compendium: 15537 low-moderate ascent 5.8, 15535
  // high-difficulty ascent 7.3, 15534 free bouldering 8.8. Count the minutes ON the wall, not the breaks between routes.
  ['indoorclimb', 'Indoor climbing', [['Easy routes', 5.8, 'on the wall, not breaks'], ['Hard routes', 7.3, 'on the wall, not breaks'], ['Bouldering', 8.8, 'on the wall, not breaks']]],
  ['climbing', 'Outdoor climbing', [['Easy', 5.8], ['Hard', 8.0]]],
  ['dancing', 'Dancing', [['Social', 4.5], ['Energetic', 7.8]]],
  ['yoga', 'Yoga', [['Calm', 2.5], ['Power', 4.0]]],
  ['skating', 'Skating', [['Easy', 5.5], ['Fast', 7.0]]],
  ['golf', 'Golf', [['Walking the course', 4.8]]],
  // owner 0.26.1. The 2024 Compendium has no sauna; closest = 13010 "bathing, sitting" 1.5. Measured: a 40 °C bath for 1 h
  // raised energy use by 61 kcal/h ≈ 0.7 kcal/kg/h (Faulkner et al. 2017, calorimetry), so 1.5 (= 0.5 counted) is on the low
  // side. Heart-rate-watch sauna studies (Podstawski 2019-2024: 4-6 MET) are rejected: heat raises the pulse, not oxygen use.
  ['sauna', 'Sauna', [['Sitting in the heat', 1.5]],
    { min: 15, note: 'Count only the minutes inside the heat. The weight you lose in a sauna is sweat (water), not fat: it comes back when you drink.' }],
  ['other', 'Other', [['Light', 3.5], ['Moderate', 5.0], ['Hard', 8.0]]],
].map(([id, name, levels, extra]) => ({ id, name, ...(extra || {}), levels: levels.map(([label, met, hint]) => ({ label, met, hint: hint || '' })) }));
export const sportById = id => SPORTS.find(s => s.id === id) || SPORTS[SPORTS.length - 1];

/* ---------- pixel icons (data/sport-icons.json, drawn by tools/sport-icons/build.py) ---------- */
let icons = null; const urls = new Map();
export async function loadSportIcons() {
  if (icons) return;
  try { const r = await fetch('data/sport-icons.json'); icons = (await r.json()).icons; } catch { icons = {}; }
}
export function sportIconUrl(id) {
  if (!icons || !icons[id]) return '';
  if (urls.has(id)) return urls.get(id);
  const def = icons[id], c = document.createElement('canvas'); c.width = c.height = 16;
  const g = c.getContext('2d');
  def.rows.forEach((row, y) => [...row].forEach((ch, x) => { const col = def.palette[ch]; if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); } }));
  const u = c.toDataURL(); urls.set(id, u); return u;
}
export const sportIcon = (id, cls = 'px') => { const u = sportIconUrl(id); return u ? h('img', { class: cls, src: u, alt: '' }) : h('span', { class: cls + ' ph' }); };

/* ---------- maths ---------- */
async function bodyWeight() {
  const w = (await db.all('weights')).sort((a, b) => a.date.localeCompare(b.date));
  return w.length ? { kg: w[w.length - 1].kg, known: true } : { kg: 75, known: false };
}
export const burned = (met, kg, minutes) => Math.max(0, Math.round((met - 1) * kg * minutes / 60));
export const bonusOf = kcal => Math.round(kcal / 2);
// Gym workouts: a deliberately LOW estimate (owner: "this is a weight-loss app, rather too low than too high").
// Two estimates, the lower one wins:
//  - time: moderate weight training, MET 3.5 → (3.5 − 1) × kg × hours, counting at most 3 minutes per done set
//    (so a workout left running in the background does not count),
//  - weight lifted: 0.03 kcal per kg moved (kg × reps, all done sets).
export function workoutBurn(w, kg) {
  let sets = 0, volume = 0;
  for (const it of w.items || []) for (const s of it.sets || []) if (s.done) { sets++; volume += num(s.w) * num(s.r); }
  const minutes = Math.min(Math.max(1, ((w.end || Date.now()) - w.start) / 60000), sets * 3);
  const byTime = (3.5 - 1) * kg * minutes / 60;
  const byVolume = volume > 0 ? volume * 0.03 : sets * 4; // bodyweight-only work: about 4 kcal a set
  return Math.max(0, Math.round(Math.min(byTime, byVolume)));
}
export const currentWeight = async () => (await bodyWeight()).kg;
// Extra calories you may eat on a day because of activities and gym workouts (half of what they burned).
export async function dayBonus(date) {
  const list = await db.by('activities', 'date', date);
  const gym = (await db.by('workouts', 'date', date)).filter(w => w.finished && w.kcal);
  const all = [...list, ...gym];
  return { list, gym, burned: all.reduce((a, x) => a + (x.kcal || 0), 0), bonus: all.reduce((a, x) => a + (x.bonus || 0), 0) };
}
// "💧 About 0.6 L of sweat: drink 2 extra glasses of water" (0.28.0). ml = sweat; null under 0.1 L or when switched off.
// g = sweatGain(): { ml, n } — what this activity adds to its day (so the line says what the water goal really gained)
export function drinkLine(g) {
  if (!g || !sweatWaterOn() || g.ml < 100) return null;
  const l = fmt(litresOf(g.ml), 1), n = g.n;
  return n ? tn(n, '💧 About {l} L of sweat: drink {n} extra glass of water', '💧 About {l} L of sweat: drink {n} extra glasses of water', { l })
    : t('💧 About {l} L of sweat: drink that much extra', { l });
}
export const activityLabel = a => a.level
  ? t('{sport} · {level} · {n} min', { sport: t(sportById(a.sport).name), level: t(a.level).toLowerCase(), n: a.minutes })
  : t('{sport} · {n} min', { sport: t(sportById(a.sport).name), n: a.minutes });

/* ---------- Add activity ---------- */
export async function activitySheet(done) {
  await loadSportIcons();
  const { kg, known } = await bodyWeight();
  let sport = null, level = 0, date = today();
  sheet(t('Add activity'), (b, close) => {
    const grid = h('div', { class: 'sportgrid' });
    const rest = h('div', { class: 'act-rest' });
    const drawGrid = () => grid.replaceChildren(...SPORTS.map(s => h('button', { class: 'sport' + (sport === s ? ' on' : ''), 'aria-pressed': sport === s ? 'true' : 'false', onclick: () => { sport = s; level = Math.min(1, s.levels.length - 1); if (!typed) mins.value = String(s.min || 45); drawGrid(); drawRest(); rest.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } },
      sportIcon(s.id, 'px big'), h('span', {}, t(s.name)))));
    const mins = numInput('45', { 'aria-label': t('Minutes'), inputMode: 'numeric', class: 'big-in' });
    const go = h('button', { class: 'btn burn block' });
    const est = h('p', { class: 'muted small center' }), wet = h('p', { class: 'muted small center sweat-est' });
    let wetSeq = 0;
    const update = () => {
      if (!sport) return;
      const m = Math.round(num(mins.value)), kcal = burned(sport.levels[level].met, kg, m);
      go.replaceChildren(t('🔥 Add {kcal} kcal burned', { kcal }));
      go.disabled = m <= 0 || m > 600; // the same limit as saving (0.20.2: 6,311 kcal showed as a live button)
      est.textContent = t('You can eat {kcal} kcal more that day (half of what you burn, because estimates often run high).', { kcal: bonusOf(kcal) }) + ' ' +
        (known ? t('Based on your weight, {kg} kg.', { kg: fmt(kg, 1) }) : t('Add a weigh-in on Progress for a better estimate.'));
      const my = ++wetSeq; // typing fast: only the newest answer is shown
      if (!(m > 0 && m <= 600)) wet.textContent = '';
      else sweatGain(date, { add: { sport: sport.id, met: sport.levels[level].met, minutes: m, kg } }).then(g => { if (my === wetSeq) wet.textContent = drinkLine(g) || ''; }).catch(() => {});
    };
    let typed = false; // 0.26.1: picking a sport fills in its usual minutes (sauna 15) until the user changes them
    mins.addEventListener('input', () => { typed = true; update(); drawChips(); }); // the chip for the typed minutes lights up
    const step = d => { typed = true; mins.value = Math.max(5, Math.min(600, Math.round(num(mins.value) / 5) * 5 + d)); update(); drawChips(); };
    const chips = h('div', { class: 'chips center-row' });
    const drawChips = () => chips.replaceChildren(...[15, 30, 45, 60, 90].map(v => h('button', { class: 'chip' + (num(mins.value) === v ? ' on' : ''), onclick: () => { typed = true; mins.value = v; update(); drawChips(); } }, fmt(v))));
    const dayChips = h('div', { class: 'seg', role: 'group', 'aria-label': t('Day') });
    const drawDays = () => dayChips.replaceChildren(...[[today(), t('Today')], [addDays(today(), -1), t('Yesterday')]].map(([d, l]) => h('button', { class: d === date ? 'on' : '', 'aria-pressed': d === date ? 'true' : 'false', onclick: () => { date = d; drawDays(); update(); } }, l))); // the other day may already have sweat
    const drawRest = () => {
      if (!sport) return rest.replaceChildren(h('p', { class: 'muted center' }, t('Pick what you did.')));
      const levels = h('div', { class: 'seg wrap', role: 'group', 'aria-label': t('How hard') }, sport.levels.map((l, i) => h('button', { class: i === level ? 'on' : '', 'aria-pressed': i === level ? 'true' : 'false', onclick: () => { level = i; drawRest(); } }, t(l.label), l.hint ? h('small', {}, t(l.hint)) : null)));
      rest.replaceChildren(...[ // .filter: a null child became the text "null" (golf / sauna have one level; 0.26.1 fix)
        sport.levels.length > 1 ? h('h3', {}, t('How hard?')) : null, sport.levels.length > 1 ? levels : null,
        sport.note ? h('p', { class: 'muted small act-note' }, t(sport.note)) : null,
        h('h3', {}, t('How long? (minutes)')),
        h('div', { class: 'stepper' }, h('button', { class: 'pm', 'aria-label': t('5 minutes less'), onclick: () => step(-5) }, '−'), h('label', { class: 'numbox' }, mins, h('span', {}, t('minutes'))), h('button', { class: 'pm', 'aria-label': t('5 minutes more'), onclick: () => step(5) }, '+')),
        chips, h('h3', {}, t('When?')), dayChips, go, est, wet].filter(Boolean));
      update(); drawChips(); drawDays();
    };
    let saving = false; // a double tap must not log the activity twice
    go.onclick = async () => {
      if (saving) return;
      const m = Math.round(num(mins.value));
      if (m <= 0 || m > 600) return toast(t('Enter between 1 and 600 minutes.'), 'warn');
      const kcal = burned(sport.levels[level].met, kg, m);
      const rec = { date, sport: sport.id, level: sport.levels.length > 1 ? sport.levels[level].label : '', minutes: m, met: sport.levels[level].met, kg, kcal, bonus: bonusOf(kcal), created: Date.now() };
      saving = true;
      rec.id = await db.put('activities', rec);
      rec.sweat = await sweatGain(date, { skip: { a: rec } }).catch(() => null); // for the pop-up only (not saved)
      close(); celebrate(rec); done && done(rec);
    };
    add(b, grid, rest); drawGrid(); drawRest();
  }, { full: true });
}

/* ---------- The fun part: big "+414 kcal" pop-up with confetti ---------- */
export function celebrate(a) { // a: { kcal, bonus, date, sport (icon id), label? }
  if (navigator.vibrate) navigator.vibrate([40, 60, 80]);
  const colours = ['#ffd166', '#8b8cff', '#3ddc97', '#ff8a3d', '#ff4d6d', '#5bc0ff'];
  const confetti = Array.from({ length: 36 }, (_, i) => h('i', { class: 'confetti', style:
    `left:${(i * 37) % 100}%;background:${colours[i % colours.length]};animation-delay:${(i % 9) * 60}ms;` +
    `--dx:${((i * 53) % 120) - 60}px;--rot:${(i * 97) % 720}deg;width:${8 + (i % 3) * 3}px;height:${8 + ((i + 1) % 3) * 3}px` }));
  const wrap = h('div', { class: 'celebrate', role: 'dialog', 'aria-label': t('{kcal} kcal burned', { kcal: a.kcal }) });
  // Android Back closes the pop-up (instead of leaving the app)
  let release = null, gone = false;
  const close = () => { if (gone) return; gone = true; if (release) { const r = release; release = null; r(); } wrap.classList.add('out'); setTimeout(() => wrap.remove(), 250); };
  release = backable(() => { release = null; close(); });
  const counter = h('b', { class: 'count' }, signed(0) || '+0');
  wrap.append(h('div', { class: 'confetti-box' }, confetti),
    h('div', { class: 'burst' },
      sportIcon(a.sport, 'px huge'),
      counter, h('span', { class: 'unit' }, t('kcal burned')),
      h('div', { class: 'what' }, a.label || activityLabel(a)),
      h('div', { class: 'bonus' }, a.date === today() ? t('+{kcal} kcal added to today\'s food budget', { kcal: a.bonus })
        : t('+{kcal} kcal added to {day}\'s food budget', { kcal: a.bonus, day: dayInText(a.date) })),
      (() => { const d = drinkLine(a.sweat); return d ? h('div', { class: 'bonus sweat' }, d) : null; })(),
      h('button', { class: 'btn block', onclick: close }, t('Nice!'))));
  const opened = Date.now(); // the 2nd tap of a double tap on "Add" must not close it straight away (0.20.2)
  wrap.addEventListener('click', e => { if (e.target === wrap && Date.now() - opened > 400) close(); });
  document.getElementById('sheets').append(wrap);
  // count up
  const t0 = performance.now(), dur = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 900;
  const tick = now => { const k = dur ? Math.min(1, (now - t0) / dur) : 1; counter.textContent = signed(Math.round(a.kcal * (1 - Math.pow(1 - k, 3)))) || '+0'; if (k < 1) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  requestAnimationFrame(() => wrap.classList.add('in'));
}

// Details of a logged activity, with Delete.
export function activityDetail(a, done) {
  sheet(t(sportById(a.sport).name), (b, close) => {
    add(b, h('div', { class: 'row' }, sportIcon(a.sport, 'px big'), h('div', { class: 'grow' }, h('div', { class: 'nm' }, activityLabel(a)), h('div', { class: 'muted small' }, niceDate(a.date)))),
      h('div', { class: 'preview' }, h('div', {}, h('b', {}, fmt(a.kcal)), h('span', {}, t('kcal burned'))), h('div', {}, h('b', {}, signed(a.bonus)), h('span', {}, t('food budget'))), h('div', {}, h('b', {}, fmt(a.minutes)), h('span', {}, t('minutes')))),
      (() => { const p = h('p', { class: 'muted small' }); sweatGain(a.date, { skip: { a } }).then(g => { const d = drinkLine(g); if (d) p.textContent = d; else p.remove(); }).catch(() => p.remove()); return p; })(),
      h('button', { class: 'btn danger block', onclick: async () => { if (!await confirmBox(t('Delete this activity?'))) return; await db.del('activities', a.id); close(); toast(t('Activity deleted')); done && done(); } }, t('Delete')));
  });
}
