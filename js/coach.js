// Smart calorie coach + weekly report (owner picked these for the "huge update", 0.14.0).
//
// Coach: learns the user's REAL daily burn from what they ate and how their weight TREND moved (MacroFactor idea):
//   burn ≈ average intake on fully logged days − (trend change in kg × 7700 kcal) ÷ days.
// The trend is an exponentially smoothed weight (10 % per day, like "The Hacker's Diet"), so one salty dinner or a
// missed weigh-in doesn't swing it. Each new week (Monday) it suggests a goal for the chosen pace; nothing changes
// until the user taps "Use". On workout days the app already adds half of the burned kcal to the budget, so the
// suggestion takes that average bonus off (otherwise exercise would be counted twice).
// Settings: settings.coach = { pace: kg per week (−0.5 = lose half a kilo), goalKg, burn (last estimate), checked (Monday
// of the last check-in), hidden (Monday of the hidden weekly report) }.
import { h, add, db, fmt, num, today, addDays, parseIso, niceDate, settings, saveSettings, sumNutrients, workoutVolume, exerciseHistory } from './core.js';
import { sheet, field, numInput, toast, card, confirmBox } from './ui.js';
import { refresh } from './app.js';

const KCAL_PER_KG = 7700;
const WINDOW = 21;        // days of data the burn estimate looks at
const MIN_FOOD_DAYS = 10; // fully logged days needed in that window
const MIN_WEIGHINS = 3;   // weigh-ins needed, at least 10 days apart from first to last
const FULL_DAY = 800;     // a day with less than this logged is "not fully logged" and left out of the average
export const PACES = [[-0.75, 'Lose 0.75 kg a week'], [-0.5, 'Lose 0.5 kg a week'], [-0.25, 'Lose 0.25 kg a week'], [0, 'Stay the same'], [0.25, 'Gain 0.25 kg a week']];
export const coachSettings = () => ({ pace: -0.5, goalKg: 0, burn: 0, checked: '', hidden: '', ...(settings.coach || {}) });
const saveCoach = patch => saveSettings({ coach: { ...coachSettings(), ...patch } });
export const mondayOf = d => addDays(d, -((parseIso(d).getDay() + 6) % 7));
const days = (a, b) => Math.round((parseIso(b) - parseIso(a)) / 864e5);

/* ---------- weight trend ---------- */
// Smoothed weight for every day from the first weigh-in to `until` (missing days are filled in a straight line).
export function trendSeries(weights, until = today()) {
  const ws = [...weights].sort((a, b) => a.date.localeCompare(b.date));
  if (!ws.length) return [];
  const out = []; let tr = ws[0].kg, i = 0;
  for (let d = ws[0].date; d <= until; d = addDays(d, 1)) {
    while (i + 1 < ws.length && ws[i + 1].date <= d) i++;
    const a = ws[i], b = ws[i + 1];
    const raw = a.date === d || !b ? a.kg : a.kg + (b.kg - a.kg) * days(a.date, d) / days(a.date, b.date); // straight line between weigh-ins
    tr += 0.1 * (raw - tr);
    out.push({ date: d, trend: tr, kg: a.date === d ? a.kg : null });
  }
  return out;
}
// Straight best-fit line through the weigh-ins between two dates (least squares). No lag, and one heavy day only moves
// it a little. { perDay, at(date) } or null with fewer than 3 weigh-ins / less than 10 days.
export function fitLine(weights, from, to) {
  const ws = weights.filter(w => w.date >= from && w.date <= to);
  if (ws.length < 3 || days(ws[0].date, ws[ws.length - 1].date) < 10) return null;
  const xs = ws.map(w => days(from, w.date)), ys = ws.map(w => w.kg), n = ws.length;
  const mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n;
  const slope = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  return { perDay: slope, at: d => my + slope * (days(from, d) - mx) };
}
export const trendOn = (series, d) => { const x = series.find(s => s.date === d); return x ? x.trend : null; };

/* ---------- real burn ---------- */
// { ready, burn, days, weighins, intake, kgPerWeek, need: text when not ready }
export async function estimateBurn(end = addDays(today(), -1)) {
  const start = addDays(end, -(WINDOW - 1));
  const weights = (await db.all('weights')).sort((a, b) => a.date.localeCompare(b.date));
  const log = (await db.all('foodLog')).filter(e => e.date >= start && e.date <= end);
  const byDay = new Map();
  for (const e of log) byDay.set(e.date, (byDay.get(e.date) || 0) + (sumNutrients([e]).kcal || 0));
  const full = [...byDay.entries()].filter(([, k]) => k >= FULL_DAY);
  const inWin = weights.filter(w => w.date >= start && w.date <= end);
  const span = inWin.length > 1 ? days(inWin[0].date, inWin[inWin.length - 1].date) : 0;
  const base = { days: full.length, weighins: inWin.length, window: WINDOW };
  if (full.length < MIN_FOOD_DAYS || inWin.length < MIN_WEIGHINS || span < 10) {
    const need = [];
    if (full.length < MIN_FOOD_DAYS) need.push(`log all your food on ${MIN_FOOD_DAYS - full.length} more day${MIN_FOOD_DAYS - full.length === 1 ? '' : 's'}`);
    if (inWin.length < MIN_WEIGHINS) need.push(`weigh in ${MIN_WEIGHINS - inWin.length} more time${MIN_WEIGHINS - inWin.length === 1 ? '' : 's'}`);
    else if (span < 10) need.push('keep weighing in for a few more days');
    return { ...base, ready: false, need: need.join(' and ') };
  }
  // weight change per day: best-fit line through the window's weigh-ins (the smoothed trend lags ~10 days, too slow here)
  const perDay = fitLine(weights, start, end).perDay;
  const intake = full.reduce((a, [, k]) => a + k, 0) / full.length;
  let burn = intake - perDay * KCAL_PER_KG;
  burn = Math.max(1200, Math.min(5000, burn));
  // average workout bonus (half of burned kcal is added to the budget on those days)
  const acts = (await db.all('activities')).filter(a => a.date >= start && a.date <= end);
  const gyms = (await db.all('workouts')).filter(w => w.finished && w.date >= start && w.date <= end);
  const bonus = [...acts, ...gyms].reduce((a, x) => a + (x.bonus || 0), 0) / WINDOW;
  return { ...base, ready: true, burn: Math.round(burn / 10) * 10, intake: Math.round(intake), kgPerWeek: perDay * 7, bonus: Math.round(bonus) };
}
// Daily goal for a pace (kg per week), with the average workout bonus taken off and safe limits.
export function goalFor(est, pace, kg) {
  const maxLoss = kg ? -0.01 * kg : -1; // at most 1 % of body weight a week
  const p = Math.max(pace, maxLoss);
  const goal = est.burn + p * KCAL_PER_KG / 7 - (est.bonus || 0);
  return Math.round(Math.max(1200, goal) / 10) * 10;
}
// Macros for a new calorie goal: keep protein, fat 25 % of calories, the rest carbs (like the first-launch goals).
const macrosFor = kcal => { const protein = settings.protein, fat = Math.round(kcal * 0.25 / 9); return { kcal, protein, fat, carbs: Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4)) }; };

/* ---------- "On track to reach X kg around <date>" ---------- */
export function forecast(weights, goalKg) {
  if (!goalKg) return null;
  const fit = fitLine([...weights].sort((a, b) => a.date.localeCompare(b.date)), addDays(today(), -28), today());
  if (!fit) return null;
  const perDay = fit.perDay, left = goalKg - fit.at(today());
  if (Math.abs(left) < 0.3) return { done: true };
  if (!perDay || Math.sign(perDay) !== Math.sign(left) || Math.abs(perDay) < 0.005) return { stalled: true, left };
  const n = Math.round(left / perDay);
  return n > 730 ? { stalled: true, left } : { date: addDays(today(), n), perWeek: perDay * 7 };
}
const longDay = d => parseIso(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(d.slice(0, 4) !== today().slice(0, 4) ? { year: 'numeric' } : {}) });
export function forecastLine(weights, goalKg) {
  const f = forecast(weights, goalKg);
  if (!f) return null;
  if (f.done) return `🎯 You are at your goal of ${fmt(goalKg, 1)} kg.`;
  if (f.stalled) return `Goal ${fmt(goalKg, 1)} kg: your trend is not moving that way yet (${fmt(Math.abs(f.left), 1)} kg to go).`;
  return `On track to reach ${fmt(goalKg, 1)} kg around ${longDay(f.date)} (${f.perWeek < 0 ? '−' : '+'}${fmt(Math.abs(f.perWeek), 2)} kg a week).`;
}

/* ---------- coach card on Progress ---------- */
export async function coachCard() {
  const c = coachSettings(), t = today(), mon = mondayOf(t);
  const est = await estimateBurn();
  if (!est.ready) {
    return card('Calorie coach', 'learning', h('p', { class: 'muted' }, `The coach learns how much you really burn from your food log and your weight trend. To start: ${est.need} (over about 3 weeks). So far: ${est.days} fully logged day${est.days === 1 ? '' : 's'}, ${est.weighins} weigh-in${est.weighins === 1 ? '' : 's'}.`),
      h('button', { class: 'link small', onclick: () => coachSheet() }, 'Pace and goal weight ›'));
  }
  const weights = await db.all('weights'), kg = weights.length ? [...weights].sort((a, b) => a.date.localeCompare(b.date)).pop().kg : 0;
  const goal = goalFor(est, c.pace, kg), diff = goal - settings.kcal;
  const due = c.checked !== mon && Math.abs(diff) >= 50; // a new week and a real change: weekly check-in
  const paceText = (PACES.find(p => p[0] === c.pace) || [0, `${c.pace} kg a week`])[1].toLowerCase();
  const explain = h('p', { class: 'muted small' }, `Your real burn is about ${fmt(est.burn)} kcal a day: you ate ${fmt(est.intake)} on average (${est.days} fully logged days) and your weight trend ${est.kgPerWeek <= -0.02 ? 'went down' : est.kgPerWeek >= 0.02 ? 'went up' : 'stayed level'} ${Math.abs(est.kgPerWeek) >= 0.02 ? fmt(Math.abs(est.kgPerWeek), 2) + ' kg a week' : ''}.` + (est.bonus ? ` Workouts add about ${fmt(est.bonus)} a day to your budget already, so that is taken off.` : ''));
  if (!due) {
    return card('Calorie coach', `real burn ≈ ${fmt(est.burn)}`, h('p', {}, Math.abs(diff) < 50 ? `Your goal of ${fmt(settings.kcal)} kcal fits: ${paceText}.` : `For ${paceText}: ${fmt(goal)} kcal a day (you use ${fmt(settings.kcal)}).`), explain,
      h('div', { class: 'row gap' }, Math.abs(diff) >= 50 ? h('button', { class: 'btn soft', onclick: () => useGoal(goal) }, `Use ${fmt(goal)}`) : null,
        h('button', { class: 'link small', onclick: () => coachSheet() }, 'Pace and goal weight ›')));
  }
  return h('section', { class: 'card coach-due' },
    h('div', { class: 'lbl' }, h('span', {}, 'Weekly check-in'), h('small', {}, 'calorie coach')),
    h('p', { class: 'lead' }, `To ${paceText}: eat ${fmt(goal)} kcal a day`, h('small', { class: 'muted' }, ` (now ${fmt(settings.kcal)}, ${diff > 0 ? '+' : '−'}${fmt(Math.abs(diff))})`)),
    explain,
    h('div', { class: 'row gap' },
      h('button', { class: 'btn primary grow', onclick: () => useGoal(goal) }, `Use ${fmt(goal)}`),
      h('button', { class: 'btn ghost', onclick: async () => { await saveCoach({ checked: mon, burn: est.burn }); toast(`Kept ${fmt(settings.kcal)} kcal. The coach asks again next week.`); refresh(); } }, `Keep ${fmt(settings.kcal)}`)),
    h('button', { class: 'link small', onclick: () => coachSheet() }, 'Pace and goal weight ›'));
}
async function useGoal(kcal) {
  const est = await estimateBurn();
  await saveSettings(macrosFor(kcal));
  await saveCoach({ checked: mondayOf(today()), burn: est.burn || 0 });
  toast(`New daily goal: ${fmt(kcal)} kcal (protein stays ${settings.protein} g).`);
  refresh();
}
export function coachSheet() {
  const c = coachSettings();
  sheet('Calorie coach', (b, close) => {
    let pace = c.pace;
    const seg = h('div', { class: 'seg col', role: 'group', 'aria-label': 'Pace' });
    const drawSeg = () => seg.replaceChildren(...PACES.map(([v, l]) => h('button', { class: v === pace ? 'on' : '', 'aria-pressed': v === pace ? 'true' : 'false', onclick: () => { pace = v; drawSeg(); } }, l)));
    drawSeg();
    const goalIn = numInput(c.goalKg || '', { inputMode: 'decimal', placeholder: 'e.g. 75', 'aria-label': 'Goal weight in kg' });
    add(b, h('p', { class: 'muted' }, 'The coach works out how much you really burn from your food log and weight trend, and suggests a daily goal every Monday. Nothing changes until you tap "Use".'),
      h('div', { class: 'field' }, h('span', {}, 'Pace'), seg),
      field('Goal weight in kg (optional)', goalIn),
      h('button', { class: 'btn primary block', onclick: async () => {
        const t = String(goalIn.value).trim(), g = t === '' ? 0 : num(t);
        if (t !== '' && !(g >= 30 && g <= 300)) return toast('Goal weight: a number from 30 to 300 kg, or leave it empty.', 'warn');
        await saveCoach({ pace, goalKg: g, checked: '' }); close(); toast('Coach saved'); refresh();
      } }, 'Save'));
  });
}

/* ---------- weekly report ---------- */
// Everything about one week (Monday..Sunday).
export async function weekReport(mon) {
  const sun = addDays(mon, 6), ds = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(mon, i));
  const log = (await db.all('foodLog')).filter(e => e.date >= mon && e.date <= sun);
  const perDay = ds.map(d => sumNutrients(log.filter(e => e.date === d)));
  const logged = perDay.map((n, i) => ({ d: ds[i], kcal: n.kcal || 0, protein: n.protein || 0 })).filter(x => x.kcal >= FULL_DAY);
  const avg = k => (logged.length ? logged.reduce((a, x) => a + x[k], 0) / logged.length : 0);
  // weight pace: best-fit line through the weigh-ins of this week and the two before it (one week alone is too noisy)
  const weights = [...(await db.all('weights'))].sort((a, b) => a.date.localeCompare(b.date)), fit = fitLine(weights, addDays(mon, -14), sun);
  const workouts = (await db.all('workouts')).filter(w => w.finished && w.date >= mon && w.date <= sun);
  const acts = (await db.all('activities')).filter(a => a.date >= mon && a.date <= sun);
  const lifted = workouts.reduce((a, w) => a + workoutVolume(w).volume, 0);
  // best lift: the exercise whose best this week beats its best before the week by the most
  let best = null;
  for (const id of new Set(workouts.flatMap(w => w.items.map(it => it.exId)))) {
    const hist = await exerciseHistory(id), inW = hist.filter(x => x.date >= mon && x.date <= sun && x.top > 0), before = hist.filter(x => x.date < mon && x.top > 0);
    if (!inW.length) continue;
    const top = inW.reduce((a, x) => (x.best > a.best ? x : a)), prev = before.length ? Math.max(...before.map(x => x.best)) : 0;
    const gain = prev ? top.best - prev : 0, name = workouts.flatMap(w => w.items).find(it => it.exId === id).name;
    if (!best || gain > best.gain || (gain === best.gain && top.best > best.e1rm)) best = { name, gain, e1rm: top.best, isNew: prev > 0 && gain > 0, top: top.top };
  }
  const water = (settings.habits || []).find(x => x.id === 'water' && x.on);
  let waterDays = 0;
  if (water) for (const d of ds) { const r = await db.get('habitLog', d); if (r && r.c && (r.c.water || 0) >= water.goal) waterDays++; }
  return { mon, sun, days: logged.length, kcal: Math.round(avg('kcal')), protein: Math.round(avg('protein')), goal: settings.kcal, proteinGoal: settings.protein,
    over: logged.filter(x => x.kcal > settings.kcal * 1.1).length, lowProtein: logged.filter(x => x.protein < settings.protein * 0.8).length,
    trendChange: fit ? fit.perDay * 7 : null, workouts: workouts.length, activities: acts.length, lifted, best, water: water ? { days: waterDays, goal: water.goal } : null };
}
// One tip, the most useful first.
export function tipFor(r) {
  if (r.days < 4) return `Log your food on more days (${r.days} of 7 last week): the coach and these numbers get much better with full weeks.`;
  if (r.lowProtein >= 3) return `Protein was under goal on ${r.lowProtein} of ${r.days} days. Easy wins: skyr, chicken, eggs, tuna or a protein shake.`;
  if (r.over >= 3) return `${r.over} days went more than 10 % over your calories. Planning dinner first or saving a usual meal can help.`;
  if (r.workouts === 0 && r.activities === 0) return 'No workouts or activities logged last week. Even two short sessions keep your strength going.';
  if (r.water && r.water.days < 4) return `You hit your water goal on ${r.water.days} of 7 days. A glass with every meal makes it easy.`;
  if (r.best && r.best.isNew) return `New best on ${r.best.name}. Strong week, keep it going!`;
  return 'A steady week. Keep logging and weighing in, and the coach keeps your goal right.';
}
const dShort = d => parseIso(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
export async function weeklyReportCard() {
  const lastMon = addDays(mondayOf(today()), -7), c = coachSettings();
  if (c.hidden === lastMon) return null;
  const r = await weekReport(lastMon);
  if (!r.days && !r.workouts && !r.activities) return null; // nothing to report
  const line = (label, value, cls = '') => h('div', { class: 'wr-row' }, h('span', {}, label), h('b', { class: cls }, value));
  return h('section', { class: 'card week-report' },
    h('div', { class: 'lbl' }, h('span', {}, `Last week · ${dShort(r.mon)} – ${dShort(r.sun)}`), h('button', { class: 'link small', 'aria-label': 'Hide until next week', onclick: async () => { await saveCoach({ hidden: lastMon }); refresh(); } }, 'Hide')),
    r.days ? line('Calories', `${fmt(r.kcal)} a day · goal ${fmt(r.goal)}`, r.kcal > r.goal * 1.05 ? 'warn-text' : 'good-text') : null,
    r.days ? line('Protein', `${fmt(r.protein)} g a day · goal ${fmt(r.proteinGoal)}`, r.protein < r.proteinGoal * 0.9 ? 'warn-text' : 'good-text') : null,
    line('Food logged', `${r.days} of 7 days`),
    r.trendChange != null ? line('Weight trend', `${r.trendChange <= -0.05 ? '▼ ' : r.trendChange >= 0.05 ? '▲ ' : ''}${Math.abs(r.trendChange) < 0.05 ? 'steady' : fmt(Math.abs(r.trendChange), 1) + ' kg a week'}`) : null,
    line('Training', `${r.workouts} workout${r.workouts === 1 ? '' : 's'}${r.activities ? ` · ${r.activities} activit${r.activities === 1 ? 'y' : 'ies'}` : ''}${r.lifted ? ` · ${fmt(r.lifted)} kg lifted` : ''}`),
    r.best ? line('Best lift', `${r.best.name} · ${fmt(r.best.top, 1)} kg${r.best.isNew ? ' ★ new best' : ''}`) : null,
    r.water ? line('Water goal', `${r.water.days} of 7 days`) : null,
    h('p', { class: 'tip' }, '💡 ' + tipFor(r)));
}
