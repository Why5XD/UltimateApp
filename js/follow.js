// Goals that follow your weight (0.28.0, owner: "I want everything to be up to date based on that current weight ...
// if my starter weight was 95 [and the goal] 2020 calories, then if I gain weight and get on 99, then it still should be
// on 2020 ... if my weight goes down till 93, then the calories go down as well ... from 93 [back] to 95, the calorie
// stays at the lower calorie").
//
// Your weight now (W): the average of the weigh-ins of the last 7 days, so one light or heavy morning moves nothing.
//   Left out: a weigh-in saved within 6 hours after a sauna, a sport or a finished workout that day (sweat = water, it comes
//   back), and ONE weigh-in more than 1.5 kg under or 3 kg over the middle of the others (a typo, an ill morning; two that
//   agree stay). Fewer than 3 weigh-ins in 7 days: the last 3 weigh-ins of the last 21 days.
// Calories only go down (settings.kcalDown, on unless switched off; not for a plan to GAIN weight):
//   the first time (and whenever the goal is changed by hand somewhere else) the app notes W and the goal as the starting
//   point (settings.down = { startKg, startKcal, lastSet }). After that: goal = start goal − 22 kcal × kilos under the
//   starting weight (Hall 2011, Lancet: 10 kcal a day per pound for an average overweight adult), rounded to 10, only ever
//   lower (by at least 20 kcal), never under 1,500 (men) / 1,200 kcal (women or not known; Harvard Health: not below that
//   "except under the supervision of a health professional"), never below the target weight's level. When the weight trend
//   of the last 3 weeks already drops faster than 1 % of body weight a week (Helms 2014: 0.5-1 % keeps muscle), it waits.
//   Checked by a second researcher (0.28.0): an "at least 3 weigh-ins in 7 days" rule alone never fired for people who
//   weigh in once a week, hence the 21-day fallback below.
// Protein follows the weight both ways (settings.proteinFollow, on unless switched off): grams per kg of a reference
//   weight (W, but at most the weight of BMI 30 when the height is known: protein is for muscle, not fat tissue).
//   The grams per kg are taken from the user's own protein goal the first time and whenever it is changed by hand.
//   Moves in steps of 5 g; carbs take up the difference (fat stays), so the calories stay the same.
import { db, today, addDays, settings, saveSettings } from './core.js';
import { fitLine, coachSettings } from './coach.js';

const HOURS6 = 6 * 3600e3;
export const PER_KG = 22; // kcal a day per kg of body weight (Hall 2011, "10 kcal a day per pound"); no source scales it by activity
export const r10 = v => Math.round(v / 10) * 10;
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
// the weight used for protein and water: not over BMI 30 when the height is known
export const refKg = (kg, pf = settings.profile) => {
  const hm = pf && pf.height >= 100 && pf.height <= 250 ? pf.height / 100 : 0;
  return hm ? Math.min(kg, 30 * hm * hm) : kg;
};
export const floorKcal = (pf = settings.profile) => (pf && pf.sex === 'm' ? 1500 : 1200);
export const perKgDown = () => PER_KG;

// weigh-ins saved soon after sweating that day (sauna, sport, gym): the scale shows water, not body weight
const sweaty = (w, acts, gyms) => !!w.at && (acts.some(a => a.date === w.date && a.created && w.at >= a.created && w.at - a.created <= HOURS6)
  || gyms.some(g => g.date === w.date && g.end && w.at >= g.end && w.at - g.end <= HOURS6));
// Everything the weight maths needs, read once
async function loadAll() {
  const weights = (await db.all('weights')).filter(w => w.kg > 0).sort((a, b) => a.date.localeCompare(b.date));
  if (!weights.length) return { weights, acts: [], gyms: [] };
  return { weights, acts: await db.all('activities'), gyms: (await db.all('workouts')).filter(g => g.finished) };
}
// Cleaned weigh-ins of the 21 days up to `day`, oldest first (keep = an extra filter)
function cleanOf(all, day, keep) {
  const from = addDays(day, -21);
  const ws = all.weights.filter(w => w.date >= from && w.date <= day && (!keep || keep(w)));
  if (!ws.length) return [];
  const ok = ws.filter(w => !sweaty(w, all.acts, all.gyms));
  return ok.length ? ok : ws.slice(-1); // only sweaty ones: better than nothing
}
function nowOf(ok, day) {
  const last = ok[ok.length - 1];
  let win = ok.filter(w => w.date > addDays(day, -7));
  if (win.length < 3) win = ok.slice(-3);
  if (win.length >= 3) { // ONE weigh-in far from the others (a much lighter morning, ill, or a typo: 59 for 95) is left out;
    // two that agree are not (that is a real change)
    const m = median(win.map(w => w.kg)), keep = win.filter(w => w.kg >= m - 1.5 && w.kg <= m + 3);
    if (keep.length >= 2 && keep.length >= win.length - 1) win = keep;
  }
  return { kg: Math.round(mean(win.map(w => w.kg)) * 10) / 10, n: win.length, last: last.kg, date: last.date };
}
function bodyFrom(all, day) {
  const ok = cleanOf(all, day);
  if (!ok.length) {
    const before = all.weights.filter(w => w.date <= day), l = before[before.length - 1];
    return l ? { kg: l.kg, n: 1, last: l.kg, date: l.date, old: true } : null;
  }
  return nowOf(ok, day);
}
// Your weight on a day: { kg, n (weigh-ins averaged), last (latest weigh-in kg), date }, { ..., old: true } when the newest
// weigh-in is more than 21 days before it, or null when there is no weigh-in on or before that day
export async function bodyNow(day = today()) { return bodyFrom(await loadAll(), day); }
// Weight on a day for sums of that day (workout sweat): only weigh-ins on or before it (a later one would change the past)
export async function weightOn(day) { const b = await bodyNow(day); return b ? b.kg : 0; }

/* ---------- calories only go down ---------- */
const gainPlan = () => { const tg = settings.target || {}; return (tg.kg && tg.pace > 0) || coachSettings().pace > 0; };
export const downOn = () => settings.kcalDown !== false && !gainPlan();
export const downState = () => ({ startKg: 0, startKcal: 0, lastSet: 0, since: '', t: 0, ...(settings.down || {}) });

// A fresh starting point: now (the weight now and the goal now)
export const startDown = (kg, kcal = settings.kcal) => saveSettings({ down: { startKg: kg, startKcal: kcal, lastSet: kcal, since: today(), t: Date.now() } });

// One step of "calories only go down". Returns { before, now, kg } when the goal changed ({ fixed } when it went back UP
// because weigh-ins were corrected or deleted), { held } when it waited, else null.
// The lowest weight since the start is worked out again every time, day by day, from the weigh-ins as they are NOW: so a
// typo (59 for 95) that is corrected or deleted afterwards also undoes the lower goal it caused, while a real gain never
// raises the goal (the lower days are still there).
export async function kcalStep(b, all) {
  if (!downOn() || !b) return null;
  all = all || await loadAll();
  const st = downState();
  if (!st.lastSet || !st.since) { await startDown(b.kg); return null; } // first time (or switched on again): starts from now
  if (settings.kcal !== st.lastSet) { await startDown(b.kg); return null; } // changed by hand (Settings, coach, planner)
  const tg = settings.target || {};
  const lowest = tg.kg && tg.pace < 0 ? tg.kg : 0; // stops at the target weight
  // a weigh-in typed in AFTER the start for a day BEFORE it would lower the goal for nothing lost since: left out
  const fresh = w => !(w.date < st.since && (w.saved || 0) > (st.t || 0));
  // a day weighed twice (the second more than 30 min later, see weighSheet) counts its FIRST weighing here
  all = { ...all, weights: all.weights.map(w => (w.first ? { ...w, kg: w.first.kg, at: w.first.at } : w)) };
  const td = today();
  let low = st.startKg, held = false;
  for (let d = st.since; d <= td; d = addDays(d, 1)) {
    const ok = cleanOf(all, d, fresh);
    if (!ok.length) continue;
    const w = nowOf(ok, d);
    if (w.n < 2 || w.kg >= low) continue; // one weigh-in is too little to lower the goal for good
    // already losing more than 1 % of body weight a week (Helms 2014): no need to eat even less then
    const fit = fitLine(ok, addDays(d, -21), d);
    if (fit && fit.perDay * 7 < -0.01 * w.kg) { if (d === td) held = true; continue; }
    low = w.kg;
  }
  const goal = Math.min(st.startKcal, r10(Math.max(floorKcal(), st.startKcal - perKgDown() * Math.max(0, st.startKg - Math.max(low, lowest)))));
  const before = settings.kcal;
  if (goal <= before && goal > before - 20) return held ? { held: true } : null; // lower only by 20 kcal or more
  const fat = Math.round(goal * 0.25 / 9);
  await saveSettings({ kcal: goal, fat, carbs: Math.max(0, Math.round((goal - settings.protein * 4 - fat * 9) / 4)), down: { ...st, lastSet: goal } });
  return { before, now: goal, kg: low, fixed: goal > before };
}

/* ---------- protein follows the weight ---------- */
export const proteinOn = () => settings.proteinFollow !== false;
export async function proteinStep(b) {
  if (!proteinOn() || !b) return null;
  const ref = refKg(b.kg);
  if (!(ref > 0)) return null;
  const per = settings.proteinPerKg, hNow = (settings.profile && settings.profile.height) || 0;
  // first time, the protein goal changed by hand, or a height typed in later (it changes the reference weight): learn the
  // grams per kg from the goal as it is now, without moving it
  if (!per || settings.protein !== settings.proteinSet || (settings.proteinH || 0) !== hNow) {
    await saveSettings({ proteinPerKg: Math.round(settings.protein / ref * 1000) / 1000, proteinSet: settings.protein, proteinH: hNow });
    return null;
  }
  let next = 5 * Math.round(per * ref / 5);
  // protein + fat may not add up to more than the calorie goal (carbs would go below 0): then less protein
  const room = Math.floor((settings.kcal - settings.fat * 9) / 4 / 5) * 5;
  if (next > room) next = Math.max(0, room);
  if (Math.abs(next - settings.protein) < 5) return null;
  const before = settings.protein;
  const carbs = Math.max(0, Math.round((settings.kcal - next * 4 - settings.fat * 9) / 4));
  await saveSettings({ protein: next, proteinSet: next, carbs });
  return { before, now: next };
}

// After a weigh-in, at start-up and when coming back: both steps. Returns the changes (for one toast).
let running = null;
export function followWeight() {
  if (!running) running = (async () => {
    const all = await loadAll(), b = bodyFrom(all, today());
    if (!b || b.old) return {};
    const kcal = await kcalStep(b, all).catch(() => null), protein = await proteinStep(b).catch(() => null);
    return { kcal: kcal && kcal.now ? kcal : null, held: !!(kcal && kcal.held), protein, kg: b.kg };
  })().finally(() => { running = null; });
  return running;
}
