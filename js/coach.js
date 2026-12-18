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
import { data } from './data.js';
import { h, add, db, fmt, signed, num, today, addDays, parseIso, niceDate, settings, saveSettings, sumNutrients, workoutVolume, exerciseHistory } from './core.js';
import { sheet, field, numInput, toast, card, confirmBox } from './ui.js';
import { refresh } from './app.js';
import { t, tn, locale } from './i18n.js';

const KCAL_PER_KG = 7700;
const WINDOW = 21;        // days of data the burn estimate looks at
const MIN_FOOD_DAYS = 10; // fully logged days needed in that window
const MIN_WEIGHINS = 3;   // weigh-ins needed, at least 10 days apart from first to last
const FULL_DAY = 800;     // a day with less than this logged is "not fully logged" and left out of the average
// Labels stay English here (data); they are translated when shown: t(label), and t(label.toLowerCase()) inside sentences.
export const PACES = [[-0.75, 'Lose 0.75 kg a week'], [-0.5, 'Lose 0.5 kg a week'], [-0.25, 'Lose 0.25 kg a week'], [0, 'Stay the same'], [0.25, 'Gain 0.25 kg a week'], [0.5, 'Gain 0.5 kg a week']]; // 0.5 since 0.20.1 (the target planner offers it)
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
  // food days stop at yesterday (today is not finished), but a weigh-in this morning already counts
  const wEnd = addDays(end, 1);
  const inWin = weights.filter(w => w.date >= start && w.date <= wEnd);
  const span = inWin.length > 1 ? days(inWin[0].date, inWin[inWin.length - 1].date) : 0;
  const base = { days: full.length, weighins: inWin.length, window: WINDOW };
  if (full.length < MIN_FOOD_DAYS || inWin.length < MIN_WEIGHINS || span < 10) {
    const need = [];
    if (full.length < MIN_FOOD_DAYS) need.push(tn(MIN_FOOD_DAYS - full.length, 'log all your food on {n} more day', 'log all your food on {n} more days'));
    if (inWin.length < MIN_WEIGHINS) need.push(tn(MIN_WEIGHINS - inWin.length, 'weigh in {n} more time', 'weigh in {n} more times'));
    else if (span < 10) need.push(t('keep weighing in for a few more days'));
    return { ...base, ready: false, need: need.length === 2 ? t('{a} and {b}', { a: need[0], b: need[1] }) : need.join('') };
  }
  // weight change per day: best-fit line through the window's weigh-ins (the smoothed trend lags ~10 days, too slow here)
  const perDay = fitLine(weights, start, wEnd).perDay;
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
  return Math.round(Math.max(settings.profile && settings.profile.sex === 'm' ? 1500 : 1200, goal) / 10) * 10; // 0.28.0: men 1,500 (Harvard Health)
}
// Macros for a new calorie goal: keep protein, fat 25 % of calories, the rest carbs (like the first-launch goals).
export const macrosFor = kcal => { const protein = settings.protein, fat = Math.round(kcal * 0.25 / 9); return { kcal, protein, fat, carbs: Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4)) }; };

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
const longDay = d => parseIso(d).toLocaleDateString(locale(), { day: 'numeric', month: 'long', ...(d.slice(0, 4) !== today().slice(0, 4) ? { year: 'numeric' } : {}) });
export function forecastLine(weights, goalKg) {
  const f = forecast(weights, goalKg);
  if (!f) return null;
  if (f.done) return t('🎯 You are at your goal of {kg} kg.', { kg: fmt(goalKg, 1) });
  if (f.stalled) return t('Goal {kg} kg: your trend is not moving that way yet ({left} kg to go).', { kg: fmt(goalKg, 1), left: fmt(Math.abs(f.left), 1) });
  return t('On track to reach {kg} kg around {date} ({pace} kg a week).', { kg: fmt(goalKg, 1), date: longDay(f.date), pace: signed(f.perWeek, 2) });
}

/* ---------- coach card on Progress ---------- */
// 💬 the AI coach you can talk to (0.19.0; loaded only when tapped)
const talk = () => h('button', { class: 'btn soft block coach-talk', onclick: () => import('./ai-coach.js').then(m => m.coachChat()) }, t('💬 Talk to your coach'));
export async function coachCard() {
  const c = coachSettings(), mon = mondayOf(today());
  const est = await estimateBurn();
  if (!est.ready) {
    return card(t('Calorie coach'), t('learning'), h('p', { class: 'muted' }, t('The coach learns how much you really burn from your food log and your weight trend. To start: {need} (over about 3 weeks).', { need: est.need }) + ' ' +
        t('So far: {days}, {weighins}.', { days: tn(est.days, '{n} fully logged day', '{n} fully logged days'), weighins: tn(est.weighins, '{n} weigh-in', '{n} weigh-ins') })),
      h('button', { class: 'link small', onclick: () => coachSheet() }, t('Pace and goal weight ›')), talk());
  }
  const weights = await db.all('weights'), kg = weights.length ? [...weights].sort((a, b) => a.date.localeCompare(b.date)).pop().kg : 0;
  const goal = goalFor(est, c.pace, kg), diff = goal - settings.kcal;
  // 0.28.0: "calories only go down" (owner: "always the calories at the least as possible"): a higher suggestion is not offered
  const { downOn } = await import('./follow.js'), noRaise = diff > 0 && downOn();
  const due = c.checked !== mon && Math.abs(diff) >= 50 && !noRaise; // a new week and a real change: weekly check-in
  const known = PACES.find(p => p[0] === c.pace);
  const paceText = known ? t(known[1].toLowerCase()) : t('{pace} kg a week', { pace: fmt(c.pace, 2) }); // 'lose 0.5 kg a week'
  const ev = { burn: fmt(est.burn), intake: fmt(est.intake), days: est.days, kg: fmt(Math.abs(est.kgPerWeek), 2) };
  const explain = h('p', { class: 'muted small' }, (est.kgPerWeek <= -0.02 ? t('Your real burn is about {burn} kcal a day: you ate {intake} on average ({days} fully logged days) and your weight trend went down {kg} kg a week.', ev)
    : est.kgPerWeek >= 0.02 ? t('Your real burn is about {burn} kcal a day: you ate {intake} on average ({days} fully logged days) and your weight trend went up {kg} kg a week.', ev)
    : t('Your real burn is about {burn} kcal a day: you ate {intake} on average ({days} fully logged days) and your weight trend stayed level.', ev))
    + (est.bonus ? ' ' + t('Workouts add about {bonus} a day to your budget already, so that is taken off.', { bonus: fmt(est.bonus) }) : ''));
  if (!due && noRaise && diff >= 50) {
    return card(t('Calorie coach'), t('real burn ≈ {burn}', { burn: fmt(est.burn) }), h('p', {}, t('Your goal stays at {kcal} kcal: it only goes down as your weight goes down. (The coach would allow {goal}.)', { kcal: fmt(settings.kcal), goal: fmt(goal) })), explain,
      h('button', { class: 'link small', onclick: () => coachSheet() }, t('Pace and goal weight ›')), talk());
  }
  if (!due) {
    return card(t('Calorie coach'), t('real burn ≈ {burn}', { burn: fmt(est.burn) }), h('p', {}, Math.abs(diff) < 50 ? t('Your goal of {kcal} kcal fits: {pace}.', { kcal: fmt(settings.kcal), pace: paceText }) : t('To {pace}: eat {goal} kcal a day', { pace: paceText, goal: fmt(goal) }) + ' ' + t('(now {kcal}, {diff})', { kcal: fmt(settings.kcal), diff: signed(diff) })), explain,
      h('div', { class: 'row gap' }, Math.abs(diff) >= 50 ? h('button', { class: 'btn soft', onclick: () => useGoal(goal) }, t('Use {kcal}', { kcal: fmt(goal) })) : null,
        h('button', { class: 'link small', onclick: () => coachSheet() }, t('Pace and goal weight ›'))), talk());
  }
  return h('section', { class: 'card coach-due' },
    h('div', { class: 'lbl' }, h('span', {}, t('Weekly check-in')), h('small', {}, t('calorie coach'))),
    h('p', { class: 'lead' }, t('To {pace}: eat {goal} kcal a day', { pace: paceText, goal: fmt(goal) }), h('small', { class: 'muted' }, ' ' + t('(now {kcal}, {diff})', { kcal: fmt(settings.kcal), diff: signed(diff) }))),
    explain,
    h('div', { class: 'row gap' },
      h('button', { class: 'btn primary grow', onclick: () => useGoal(goal) }, t('Use {kcal}', { kcal: fmt(goal) })),
      h('button', { class: 'btn ghost', onclick: async () => { await saveCoach({ checked: mon, burn: est.burn }); toast(t('Kept {kcal} kcal. The coach asks again next week.', { kcal: fmt(settings.kcal) })); refresh(); } }, t('Keep {kcal}', { kcal: fmt(settings.kcal) }))),
    h('button', { class: 'link small', onclick: () => coachSheet() }, t('Pace and goal weight ›')), talk());
}
async function useGoal(kcal) {
  const est = await estimateBurn();
  await saveSettings(macrosFor(kcal));
  await saveCoach({ checked: mondayOf(today()), burn: est.burn || 0 });
  toast(t('New daily goal: {kcal} kcal (protein stays {protein} g).', { kcal: fmt(kcal), protein: settings.protein }));
  refresh();
}
export function coachSheet() {
  const c = coachSettings();
  sheet(t('Calorie coach'), (b, close) => {
    let pace = c.pace;
    const seg = h('div', { class: 'seg col', role: 'group', 'aria-label': t('Pace') });
    const drawSeg = () => seg.replaceChildren(...PACES.map(([v, l]) => h('button', { class: v === pace ? 'on' : '', 'aria-pressed': v === pace ? 'true' : 'false', onclick: () => { pace = v; drawSeg(); } }, t(l))));
    drawSeg();
    const goalIn = numInput(c.goalKg || '', { inputMode: 'decimal', placeholder: t('e.g. 75'), 'aria-label': t('Goal weight in kg') }); // plain number, never fmt()
    add(b, h('p', { class: 'muted' }, t('The coach works out how much you really burn from your food log and weight trend, and suggests a daily goal every Monday. Nothing changes until you tap "Use".')),
      h('div', { class: 'field' }, h('span', {}, t('Pace')), seg),
      field(t('Goal weight in kg (optional)'), goalIn),
      h('button', { class: 'btn primary block', onclick: async () => {
        const v = String(goalIn.value).trim(), g = v === '' ? 0 : num(v); // num() understands Persian digits too
        if (v !== '' && !(g >= 30 && g <= 300)) return toast(t('Goal weight: a number from 30 to 300 kg, or leave it empty.'), 'warn');
        await saveCoach({ pace, goalKg: g, checked: '' }); close(); toast(t('Coach saved')); refresh();
      } }, t('Save')));
  });
}

/* ---------- weekly report ---------- */
// Everything about one week (Monday..Sunday).
export async function weekReport(mon) {
  const sun = addDays(mon, 6), ds = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(mon, i));
  const log = (await db.all('foodLog')).filter(e => e.date >= mon && e.date <= sun);
  const perDay = ds.map(d => sumNutrients(log.filter(e => e.date === d)));
  const logged = perDay.map((n, i) => ({ d: ds[i], kcal: n.kcal || 0, protein: n.protein || 0, fibre: n.fibre || 0 })).filter(x => x.kcal >= FULL_DAY);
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
    const gain = prev ? top.best - prev : 0, name = (data.exById.get(id) || workouts.flatMap(w => w.items).find(it => it.exId === id)).name; // in the app's language
    if (!best || gain > best.gain || (gain === best.gain && top.best > best.e1rm)) best = { name, gain, e1rm: top.best, isNew: prev > 0 && gain > 0, top: top.top };
  }
  const water = (settings.habits || []).find(x => x.id === 'water' && x.on);
  let waterDays = 0;
  const { waterDay } = await import('./habits.js'); // 0.28.0: each day's own goal (weight + sweat)
  if (water) for (const d of ds) { const r = await db.get('habitLog', d); if (r && r.c && (r.c.water || 0) >= (await waterDay(d, water)).goal) waterDays++; }
  return { mon, sun, days: logged.length, kcal: Math.round(avg('kcal')), protein: Math.round(avg('protein')), goal: settings.kcal, proteinGoal: settings.protein, fibre: Math.round(avg('fibre')), fibreGoal: settings.fibre || 30,
    over: logged.filter(x => x.kcal > settings.kcal * 1.1).length, lowProtein: logged.filter(x => x.protein < settings.protein * 0.8).length, lowFibre: logged.filter(x => x.fibre < (settings.fibre || 30) * 0.7).length,
    trendChange: fit ? fit.perDay * 7 : null, workouts: workouts.length, activities: acts.length, training: workouts.length + acts.filter(a => a.sport !== 'sauna').length, lifted, best, water: water ? { days: waterDays, goal: water.goal } : null };
}
// One tip, the most useful first.
export function tipFor(r) {
  if (r.days < 4) return t('Log your food on more days ({days} of 7 last week): the coach and these numbers get much better with full weeks.', { days: r.days });
  if (r.lowProtein >= 3) return t('Protein was under goal on {low} of {days} days. Easy wins: skyr, chicken, eggs, tuna or a protein shake.', { low: r.lowProtein, days: r.days });
  if (r.lowFibre >= 4) return t('Fibre was low on {low} of {days} days. Fibre keeps you full: oats, rye bread, beans, lentils, vegetables and fruit.', { low: r.lowFibre, days: r.days });
  if (r.over >= 3) return t('{n} days went more than 10 % over your calories. Planning dinner first or saving a usual meal can help.', { n: r.over });
  if (!r.training) return t('No workouts or activities logged last week. Even two short sessions keep your strength going.');
  if (r.water && r.water.days < 4) return t('You hit your water goal on {n} of 7 days. A glass with every meal makes it easy.', { n: r.water.days });
  if (r.best && r.best.isNew) return t('New best on {name}. Strong week, keep it going!', { name: r.best.name });
  return t('A steady week. Keep logging and weighing in, and the coach keeps your goal right.');
}
const dShort = d => parseIso(d).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
export async function weeklyReportCard() {
  const lastMon = addDays(mondayOf(today()), -7), c = coachSettings();
  if (c.hidden === lastMon) return null;
  const r = await weekReport(lastMon);
  if (!r.days && !r.workouts && !r.activities) return null; // nothing to report
  const line = (label, value, cls = '') => h('div', { class: 'wr-row' }, h('span', {}, label), h('b', { class: cls }, value));
  return h('section', { class: 'card week-report' },
    h('div', { class: 'lbl' }, h('span', {}, t('Last week · {from} – {to}', { from: dShort(r.mon), to: dShort(r.sun) })), h('button', { class: 'link small', 'aria-label': t('Hide until next week'), onclick: async () => { await saveCoach({ hidden: lastMon }); refresh(); } }, t('Hide'))),
    r.days ? line(t('Calories'), t('{kcal} a day · goal {goal}', { kcal: fmt(r.kcal), goal: fmt(r.goal) }), r.kcal > r.goal * 1.05 ? 'warn-text' : 'good-text') : null,
    r.days ? line(t('Protein'), t('{g} g a day · goal {goal}', { g: fmt(r.protein), goal: fmt(r.proteinGoal) }), r.protein < r.proteinGoal * 0.9 ? 'warn-text' : 'good-text') : null,
    r.days ? line(t('Fibre'), t('{g} g a day · goal {goal}', { g: fmt(r.fibre), goal: fmt(r.fibreGoal) }), r.fibre < r.fibreGoal * 0.8 ? 'warn-text' : 'good-text') : null,
    line(t('Food logged'), t('{n} of 7 days', { n: r.days })),
    r.trendChange != null ? line(t('Weight trend'), `${r.trendChange <= -0.05 ? '▼ ' : r.trendChange >= 0.05 ? '▲ ' : ''}${Math.abs(r.trendChange) < 0.05 ? t('steady') : t('{kg} kg a week', { kg: fmt(Math.abs(r.trendChange), 1) })}`) : null,
    line(t('Training'), tn(r.workouts, '{n} workout', '{n} workouts') + (r.activities ? ' · ' + tn(r.activities, '{n} activity', '{n} activities') : '') + (r.lifted ? ' · ' + t('{kg} kg lifted', { kg: fmt(r.lifted) }) : '')),
    r.best ? line(t('Best lift'), `${r.best.name} · ` + t('{kg} kg', { kg: fmt(r.best.top, 1) }) + (r.best.isNew ? ' ' + t('★ new best') : '')) : null,
    r.water ? line(t('Water goal'), t('{n} of 7 days', { n: r.water.days })) : null,
    h('p', { class: 'tip' }, '💡 ' + tipFor(r)));
}
