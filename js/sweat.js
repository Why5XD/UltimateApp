// Sweat: extra water and salt on days with sport, gym or sauna (0.28.0, owner: "find out if your body needs more water
// when you do sports or go in the sauna, or more salt ... based on how many minutes I did it and the intensity").
// Research notes (sources) were checked by a second reader before this was built (its corrections are in):
// - Sports from 4 MET up: sweat ≈ 1.4 ml for every kcal burned above rest = 1.4 × (MET − 1) × kg × hours (Montain 2006's
//   sweat table refitted with the app's own Compendium METs gives 1.28-1.48; measured tennis / football / rowing run even
//   higher, so 1.4 is a careful middle). Swimming × 0.6 (the water cools you; training measured 0.33-0.41 L/h).
//   Lighter activities (walking, yoga, golf under 4 MET) add nothing: the everyday water goal already covers moving around.
// - Gym (whole session, not one set): 4 / 6 / 8 ml per kg an hour for light / moderate / heavy. No study of everyday lifters
//   exists; athletes measured 9-12 ml per kg an hour, so this is a deliberate discount for the long rests between sets.
//   A workout logged set by set counts its minutes like its calories: at most 3 minutes per done set. The same session
//   logged both as a workout and as a "Gym workout" activity is counted once (the bigger of the two).
// - Sauna: about 0.25 ml per kg a minute in the heat (studies 0.19-0.45; Hannuksela 2001: 0.6-1.0 kg an hour, ~0.5 kg in
//   a usual visit; Podstawski 2014, 674 people: more in heavier people).
// - Drink it back over the day: the day's water goal grows by the sweat (at most 1.5 L per activity hour, 2.5 L a day;
//   more than about 1 L in one hour is too much — too much water too fast lowers blood salt).
// - Salt: sweat has about 40 mmol/L sodium (Baker 2022; ~2.3 g salt a litre); the app counts a careful 1.75 g a litre
//   (30 mmol/L, about mean − 1 SD, because it RAISES a health limit). Danes already eat 7-11 g salt a day (advice 5-6 g),
//   and WHO / IOM say food covers the sweat of normal sessions. The day's salt LIMIT (the 6 g reference in Vitamins &
//   minerals) grows by what was sweated out (from 0.4 L of sweat, at most +4 g); it is not a reason to eat more salt.
//   A tip only on a long, really sweaty day when the food logged that day has little salt. No salt tablets (no evidence).
//   Switch off with high blood pressure, heart / kidney / liver disease, water pills or lithium.
import { h, add, db, fmt, signed, num, today, dayInText, settings, saveSettings, sumNutrients } from './core.js';
import { sheet } from './ui.js';
import { refresh } from './app.js';
import { t, tn } from './i18n.js';
import { weightOn } from './follow.js';
import { activityLabel, sportIcon, loadSportIcons } from './activity.js';

export const SWEAT = {
  mlPerKcal: 1.4, minMet: 4, swim: 0.6, gym: [4, 6, 8], sauna: 0.25, // see above
  maxPerHour: 1500, maxDay: 2500,                          // ml
  saltPerL: 1.75, saltFromL: 0.4, saltMax: 4, saltBase: 6, // salt: g per litre; the limit grows from 0.4 L of sweat
  bigDay: 2000, longMin: 120, longMl: 1500,                // the "long, sweaty day" tip
};
export const sweatWaterOn = () => settings.sweatWater !== false;
export const sweatSaltOn = () => settings.sweatSalt !== false;

// Minutes a workout counts: the time it ran, but at most 3 minutes per done set (one left running counts no more)
export function workoutMinutes(w) {
  let sets = 0;
  for (const it of w.items || []) for (const s of it.sets || []) if (s.done) sets++;
  return Math.min(Math.max(1, ((w.end || Date.now()) - w.start) / 60000), sets * 3);
}
const gymLevel = met => (met <= 3.0 ? 0 : met < 4.5 ? 1 : 2);
// ml of sweat for one logged activity { sport, met, minutes, kg }
export function activitySweat(a) {
  const kg = a.kg || 75, min = Math.max(0, num(a.minutes)), hrs = min / 60;
  let ml;
  if (a.sport === 'sauna') ml = SWEAT.sauna * kg * min;
  else if (a.sport === 'gym') ml = SWEAT.gym[gymLevel(a.met)] * kg * hrs;
  else if ((a.met || 0) < SWEAT.minMet) ml = 0;
  else ml = SWEAT.mlPerKcal * ((a.met || 0) - 1) * kg * hrs * (a.sport === 'swimming' ? SWEAT.swim : 1);
  return Math.round(Math.min(ml, SWEAT.maxPerHour * hrs));
}
// ml of sweat for a finished gym workout (moderate: 6 ml per kg an hour)
export const workoutSweat = (w, kg) => Math.round(Math.min(SWEAT.gym[1] * (kg || 75) * workoutMinutes(w) / 60, SWEAT.maxPerHour * workoutMinutes(w) / 60));

// Salt lost with a given amount of sweat, and what it adds to the day's limit
export function saltFor(ml) {
  const lost = ml / 1000 * SWEAT.saltPerL;
  const extra = ml / 1000 >= SWEAT.saltFromL ? Math.min(SWEAT.saltMax, lost) : 0; // decided on the litres (a 15 min sauna: nothing)
  return { lost: Math.round(lost * 10) / 10, extra: Math.round(extra * 10) / 10 };
}

// Everything sweaty on a day: { parts: [{ a | w, ml }], ml (capped), raw, capped, salt: { lost, extra }, saltLimit, tip }
// opts.add = one activity not saved yet (the Add activity sheet), opts.skip = { a } or { w }: one saved record left out
export async function daySweat(date, opts = {}) {
  const sk = opts.skip || {};
  const acts = (await db.by('activities', 'date', date)).filter(a => !(sk.a && a.id === sk.a.id)).concat(opts.add ? [opts.add] : []);
  const gyms = (await db.by('workouts', 'date', date)).filter(w => w.finished && !(sk.w && w.id === sk.w.id));
  const kg = gyms.length ? (await weightOn(date)) || 75 : 75;
  let parts = [...acts.map(a => ({ a, ml: activitySweat(a) })), ...gyms.map(w => ({ w, ml: workoutSweat(w, kg) }))].filter(p => p.ml > 0);
  // one gym session logged twice (set by set AND as a "Gym workout" activity) counts once: the bigger of the two
  const gymActs = parts.filter(p => p.a && p.a.sport === 'gym'), logged = parts.filter(p => p.w);
  if (gymActs.length && logged.length) { const sum = l => l.reduce((s, p) => s + p.ml, 0), drop = sum(gymActs) >= sum(logged) ? logged : gymActs; parts = parts.filter(p => !drop.includes(p)); }
  const raw = parts.reduce((s, p) => s + p.ml, 0), ml = Math.min(raw, SWEAT.maxDay);
  const salt = saltFor(ml);
  return { parts, ml, raw, capped: raw > SWEAT.maxDay, salt, saltLimit: Math.round((SWEAT.saltBase + (sweatSaltOn() ? salt.extra : 0)) * 10) / 10,
    // the salt tip: only a long, really sweaty day (2 L+, or one session of 2 hours+ with 1.5 L+); the sheet also checks the food
    tip: ml >= SWEAT.bigDay || parts.some(p => p.a && p.a.sport !== 'sauna' && num(p.a.minutes) >= SWEAT.longMin && p.ml >= SWEAT.longMl) };
}
// What ONE activity / workout adds to its day, with the day's cap and "a gym session logged twice counts once":
// { ml, n (glasses of water added to the goal; 0 when water isn't tracked) }. opts as daySweat: { add } before saving it,
// { skip } after (the day with it − the day without it)
export async function sweatGain(date, opts) {
  const [withIt, without] = opts.add ? [await daySweat(date, opts), await daySweat(date)] : [await daySweat(date), await daySweat(date, opts)];
  const w = (settings.habits || []).find(x => x.id === 'water' && x.on), glass = (w && w.ml) || 250;
  return { ml: Math.max(0, withIt.ml - without.ml), n: w ? Math.max(0, Math.round(withIt.ml / glass) - Math.round(without.ml / glass)) : 0 };
}
// Litres for display: 0.6, 1.25 → "1.3"
export const litresOf = ml => Math.round(ml / 100) / 10;

/* ---------- the "Sweat: water and salt" sheet (Food, water card, Settings) ---------- */
export async function sweatSheet(date = today()) {
  await loadSportIcons();
  const { waterDay } = await import('./habits.js'), { wName } = await import('./view-train.js');
  const draw = async (b) => {
    const sw = await daySweat(date), wd = (settings.habits || []).some(x => x.id === 'water' && x.on) ? await waterDay(date) : null;
    const td = date === today(), l = litresOf(sw.ml);
    const eatenSalt = sumNutrients(await db.by('foodLog', 'date', date)).salt || 0; // the tip is only for a day with little salt eaten
    const box = (big, small) => h('div', {}, h('b', { class: 'num' }, big), h('span', {}, small));
    b.replaceChildren();
    add(b,
      h('p', { class: 'muted' }, t('When you sweat you lose water and some salt. The app adds them to the day, by minutes and how hard.')),
      sw.parts.length ? [
        sw.parts.map(p => h('div', { class: 'row' }, sportIcon(p.a ? p.a.sport : 'gym'), h('div', { class: 'grow' }, h('div', { class: 'nm' }, p.a ? activityLabel(p.a) : wName(p.w)),
          h('div', { class: 'muted small' }, p.a && p.a.sport === 'sauna' ? t('in the heat') : p.a ? t('{n} kcal burned', { n: fmt(p.a.kcal || 0) }) : t('workout, counted like a moderate gym session'))),
          h('b', { class: 'num kc' }, t('{l} L', { l: fmt(litresOf(p.ml), 1) })))),
        h('div', { class: 'preview three' }, box(t('{l} L', { l: fmt(l, 1) }), t('sweat')),
          box(sweatWaterOn() ? (wd ? signed(wd.extra) : t('{l} L', { l: fmt(l, 1) })) : '–', wd ? t('glasses of water') : t('extra water')),
          box(t('{g} g', { g: fmt(sw.salt.lost, 1) }), t('salt lost'))),
        sw.capped ? h('p', { class: 'muted small' }, t('Counted up to 2.5 L a day: the body can only take up so much at once.')) : null,
        wd && sweatWaterOn() ? h('p', {}, tn(wd.goal, 'Water goal {when}: {n} glass ({base} + {extra} for sweat).', 'Water goal {when}: {n} glasses ({base} + {extra} for sweat).', { when: td ? t('today') : dayInText(date), base: wd.base, extra: wd.extra })) : null,
        !wd && sweatWaterOn() ? h('p', {}, t('Drink about {l} L more than usual over the day.', { l: fmt(l, 1) })) : null,
        h('p', {}, sw.salt.extra && sweatSaltOn()
          ? t('Salt: about {lost} g went out with the sweat, so your limit is {limit} g instead of 6 g (raised by at most 4 g). Normal meals usually cover it.', { limit: fmt(sw.saltLimit, 1), lost: fmt(sw.salt.lost, 1) })
          : t('Salt: about {g} g went out with the sweat. Normal meals cover that, no extra salt needed.', { g: fmt(sw.salt.lost, 1) })),
        sw.tip && sweatSaltOn() && eatenSalt < 3.75 + sw.salt.lost ? h('p', { class: 'note' }, t('Long, sweaty day: you lost about {g} g salt. Have a normal salted meal with your water, or a sports drink with salt (about 0.65 g salt per 500 ml). No salt tablets needed; electrolyte waters usually have very little salt.', { g: fmt(sw.salt.lost, 1) })) : null,
      ] : h('p', { class: 'muted' }, td ? t('No sport, gym or sauna logged today yet.') : t('No sport, gym or sauna logged that day.')),
      h('p', { class: 'muted small' }, t('Spread the extra water over the day: more than about 1 litre in one hour is too much. While you train (under an hour), just drink when you are thirsty. Weighing more after training than before means you drank too much.')),
      h('label', { class: 'check-row' }, h('input', { type: 'checkbox', checked: sweatWaterOn(), onchange: async e => { await saveSettings({ sweatWater: e.target.checked }); await draw(b); refresh(); } }),
        h('span', {}, h('b', {}, t('More water on sweaty days')))),
      h('label', { class: 'check-row' }, h('input', { type: 'checkbox', checked: sweatSaltOn(), onchange: async e => { await saveSettings({ sweatSalt: e.target.checked }); await draw(b); refresh(); } }),
        h('span', {}, h('b', {}, t('Raise my salt limit on sweaty days')))),
      h('p', { class: 'note' }, t('High blood pressure, heart, kidney or liver disease, water pills or lithium, or told by a doctor to limit salt or fluids? Then do not add salt or extra water for sport. Ask your doctor, and switch these off.')),
      h('p', { class: 'muted small' }, t('How it is counted: sport about 1.4 ml of sweat for every kcal burned (light activities like walking or yoga add nothing), gym 4–8 ml per kg an hour, sauna 0.25 ml per kg a minute; sweat has about 1.75 g salt per litre (a careful average). Real sweat varies a lot from person to person, and a warm day adds more. No alcohol in or right after the sauna.')));
  };
  sheet(t('Sweat: water and salt'), b => { draw(b); });
}
