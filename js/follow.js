// Goals that follow your weight (0.28.0, owner: "I want everything to be up to date based on that current weight ...
// if my starter weight was 95 [and the goal] 2020 calories, then if I gain weight and get on 99, then it still should be
// on 2020 ... if my weight goes down till 93, then the calories go down as well ... from 93 [back] to 95, the calorie
// stays at the lower calorie").
//
// Your weight now (W): the average of the weigh-ins of the last 7 days, so one light or heavy morning moves nothing.
//   Left out: a weigh-in saved within 6 hours after a sauna, a sport or a finished workout that day (sweat = water, it comes
//   back), and one more than 1.5 kg under the middle of the others (needs 3 others). Fewer than 3 weigh-ins in 7 days:
//   the last 3 weigh-ins of the last 21 days.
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
// Cleaned weigh-ins up to `day`, oldest first
async function cleanWeights(day = today()) {
  const from = addDays(day, -21);
  const ws = (await db.all('weights')).filter(w => w.date >= from && w.date <= day && w.kg > 0).sort((a, b) => a.date.localeCompare(b.date));
  if (!ws.length) return [];
  const acts = (await db.all('activities')).filter(a => a.date >= from), gyms = (await db.all('workouts')).filter(g => g.finished && g.date >= from);
  let ok = ws.filter(w => !sweaty(w, acts, gyms));
  if (!ok.length) ok = ws.slice(-1); // only sweaty ones: better than nothing
  return ok;
}
// Your weight now: { kg, n (weigh-ins averaged), last (latest weigh-in kg), date } or null when there is none
export async function bodyNow(day = today()) {
  let ok = await cleanWeights(day);
  if (!ok.length) {
    const all = (await db.all('weights')).filter(w => w.date <= day).sort((a, b) => a.date.localeCompare(b.date));
    return all.length ? { kg: all[all.length - 1].kg, n: 1, last: all[all.length - 1].kg, date: all[all.length - 1].date, old: true } : null;
  }
  const last = ok[ok.length - 1];
  let win = ok.filter(w => w.date > addDays(day, -7));
  if (win.length < 3) win = ok.slice(-3);
  if (win.length >= 4) { // one much lighter morning (dehydrated, ill) is left out
    const m = median(win.map(w => w.kg)), keep = win.filter(w => w.kg >= m - 1.5);
    if (keep.length >= 3) win = keep;
  }
  return { kg: Math.round(mean(win.map(w => w.kg)) * 10) / 10, n: win.length, last: last.kg, date: last.date };
}
// Weight on a day (for water goals of earlier days): the latest weigh-in on or before it, else the first one after it
export async function weightOn(day) {
  const all = (await db.all('weights')).filter(w => w.kg > 0).sort((a, b) => a.date.localeCompare(b.date));
  if (!all.length) return 0;
  const before = all.filter(w => w.date <= day);
  return (before.length ? before[before.length - 1] : all[0]).kg;
}

/* ---------- calories only go down ---------- */
const gainPlan = () => { const tg = settings.target || {}; return (tg.kg && tg.pace > 0) || coachSettings().pace > 0; };
export const downOn = () => settings.kcalDown !== false && !gainPlan();
export const downState = () => ({ startKg: 0, startKcal: 0, lastSet: 0, ...(settings.down || {}) });

// One step of "calories only go down". Returns { before, now, kg } when the goal went down, { held } when it waited, else null.
export async function kcalStep(b) {
  if (!downOn() || !b) return null;
  let st = downState();
  if (!st.lastSet) { // first time: the target planner's own starting point (0.20.0) when it is still the goal, else now
    const tg = settings.target || {};
    st = tg.adaptive && tg.startKg && tg.lastSet === settings.kcal ? { startKg: tg.startKg, startKcal: tg.startKcal, lastSet: tg.lastSet } : { startKg: b.kg, startKcal: settings.kcal, lastSet: settings.kcal };
    await saveSettings({ down: st });
    if (st.startKg === b.kg) return null;
  }
  if (settings.kcal !== st.lastSet) { // changed by hand (Settings, coach, target planner): start again from here
    await saveSettings({ down: { startKg: b.kg, startKcal: settings.kcal, lastSet: settings.kcal } });
    return null;
  }
  if (b.n < 2) return null; // one weigh-in is too little to lower the goal for good
  const tg = settings.target || {};
  const lowest = tg.kg && tg.pace < 0 ? tg.kg : 0; // stops at the target weight
  const lost = st.startKg - Math.max(b.kg, lowest);
  if (lost <= 0) return null;
  const next = r10(Math.max(floorKcal(), st.startKcal - perKgDown() * lost));
  if (next > settings.kcal - 20) return null;
  // already losing more than 1 % of body weight a week: no need to eat even less now
  const ws = await cleanWeights();
  const fit = ws.length >= 3 ? fitLine(ws, addDays(today(), -21), today()) : null;
  if (fit && fit.perDay * 7 < -0.01 * b.kg) return { held: true };
  const before = settings.kcal, fat = Math.round(next * 0.25 / 9);
  await saveSettings({ kcal: next, fat, carbs: Math.max(0, Math.round((next - settings.protein * 4 - fat * 9) / 4)), down: { ...st, lastSet: next } });
  return { before, now: next, kg: b.kg };
}

/* ---------- protein follows the weight ---------- */
export const proteinOn = () => settings.proteinFollow !== false;
export async function proteinStep(b) {
  if (!proteinOn() || !b) return null;
  const ref = refKg(b.kg);
  if (!(ref > 0)) return null;
  const per = settings.proteinPerKg;
  if (!per || settings.protein !== settings.proteinSet) { // first time, or the protein goal was changed by hand: keep its g/kg
    await saveSettings({ proteinPerKg: Math.round(Math.max(0.8, Math.min(3.0, settings.protein / ref)) * 100) / 100, proteinSet: settings.protein });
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
    const b = await bodyNow();
    if (!b || b.old) return {};
    const kcal = await kcalStep(b).catch(() => null), protein = await proteinStep(b).catch(() => null);
    return { kcal: kcal && kcal.now ? kcal : null, held: !!(kcal && kcal.held), protein, kg: b.kg };
  })().finally(() => { running = null; });
  return running;
}
