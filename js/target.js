// Target weight planner (0.20.0). Owner: "you're this weight, you want to reach this weight with a calorie reduction,
// and then it calculates that for you ... and you can select something that makes your calories decrease when your
// weight decreases instead of restricting to 1 calorie [number]".
//
// Maths: 1 kg of body weight ≈ 7700 kcal. Daily goal = what you burn now + pace × 7700 / 7.
//   What you burn: the coach's MEASURED burn when it is ready (food log + weight trend), else Mifflin-St Jeor × activity.
//   A lighter body burns less: about 10 kcal × activity factor less per kg lost (the weight part of Mifflin-St Jeor).
//   - Fixed goal: the loss slows down as you get lighter (the projection is worked out day by day).
//   - "Lower my calories as my weight goes down" (settings.target.adaptive): after each weigh-in the goal drops by that
//     amount per kg lost, so the pace stays the same (like the NIH Body Weight Planner's "keep losing" mode).
// Limits like the coach: never under 1,200 kcal, never faster than 1 % of body weight a week.
// settings.target = { kg (target), startKg, startKcal, lastSet, pace (kg/week, − = lose), adaptive, since }
import { h, add, db, fmt, signed, num, today, addDays, parseIso, settings, saveSettings } from './core.js';
import { sheet, field, numInput, toast } from './ui.js';
import { refresh } from './app.js';
import { t, locale } from './i18n.js';
import { estimateBurn, macrosFor, coachSettings } from './coach.js';

const KCAL_PER_KG = 7700, FLOOR = 1200;
export const LOSE = [[-0.25, 'Slow', '0.25 kg a week'], [-0.5, 'Steady', '0.5 kg a week'], [-0.75, 'Fast', '0.75 kg a week']];
export const GAIN = [[0.25, 'Slow', '0.25 kg a week'], [0.5, 'Faster', '0.5 kg a week']];
export const targetSettings = () => ({ kg: 0, startKg: 0, startKcal: 0, lastSet: 0, pace: -0.5, adaptive: false, since: '', ...(settings.target || {}) });
const ACT = [[1.2, 'Mostly sitting'], [1.375, 'Lightly active'], [1.55, 'Train 3–5 days a week'], [1.725, 'Train 6–7 days a week'], [1.9, 'Hard physical job + training']];
const r10 = v => Math.round(v / 10) * 10;
const ageOf = pf => (pf.born ? new Date().getFullYear() - pf.born : 0);
const hasProfile = pf => !!(pf && (pf.sex === 'm' || pf.sex === 'f') && ageOf(pf) >= 10 && pf.height >= 100);
// Mifflin-St Jeor (1990) × activity
export const tdee = (kg, pf) => (10 * kg + 6.25 * pf.height - 5 * ageOf(pf) + (pf.sex === 'm' ? 5 : -161)) * (pf.act || 1.55);
// kcal a day less burned for every kg lighter
export const perKg = pf => 10 * ((pf && pf.act) || 1.55);

// The plan for now → target at a pace. burn = { kcal, measured, bonus }. Returns everything the sheet shows.
export function plan({ nowKg, targetKg, pace, burn, pf, adaptive }) {
  const dir = Math.sign(targetKg - nowKg);
  if (!dir || Math.abs(targetKg - nowKg) < 0.3) return { keep: true, kcal: r10(Math.max(FLOOR, burn.kcal - (burn.bonus || 0))) };
  let p = dir < 0 ? -Math.abs(pace) : Math.abs(pace);
  const maxLoss = 0.01 * nowKg;
  const capped = dir < 0 && -p > maxLoss;
  if (capped) p = -maxLoss;
  let kcal = burn.kcal + p * KCAL_PER_KG / 7 - (burn.bonus || 0);
  const floored = kcal < FLOOR;
  kcal = r10(Math.max(FLOOR, kcal));
  const gap = kcal - (burn.kcal - (burn.bonus || 0)); // − = deficit
  if (floored) p = gap * 7 / KCAL_PER_KG; // the floor makes the real pace slower (0.20.1: it showed and saved the asked pace)
  const slope = perKg(pf);
  let days, endKcal = kcal, levelOff = null;
  if (adaptive) {
    // the goal follows the weight down, so the gap (and the pace) stays the same
    days = dir * gap > 0 ? Math.ceil(Math.abs(targetKg - nowKg) * KCAL_PER_KG / Math.abs(gap)) : Infinity; // (a burn under the floor never gets there)
    if (!Number.isFinite(days)) levelOff = nowKg;
    endKcal = r10(Math.max(FLOOR, kcal - slope * (nowKg - targetKg)));
  } else {
    // fixed goal: every kg lost burns `slope` kcal less, so the gap shrinks and the loss slows down
    let w = nowKg; days = 0;
    while (days < 3 * 365 && (dir < 0 ? w > targetKg : w < targetKg)) {
      const burnW = burn.kcal - (burn.bonus || 0) - slope * (nowKg - w);
      const step = (kcal - burnW) / KCAL_PER_KG;
      if (Math.abs(step) < 1e-4) break;
      w += step; days++;
    }
    if (dir < 0 ? w > targetKg + 0.05 : w < targetKg - 0.05) { days = Infinity; levelOff = nowKg + gap / slope; } // never gets there
  }
  return { kcal, gap, days, date: Number.isFinite(days) ? addDays(today(), days) : null, endKcal, levelOff, capped: capped && !floored, floored, pace: p }; // floored: the 1 % cap no longer matters
}

const longDay = d => parseIso(d).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' });

// What you burn now: measured by the coach, or the formula from "About you".
async function burnNow(kg, pf) {
  const est = await estimateBurn().catch(() => null);
  if (est && est.ready) return { kcal: est.burn, measured: true, bonus: est.bonus || 0 };
  if (hasProfile(pf) && kg) return { kcal: tdee(kg, pf), measured: false, bonus: 0 };
  return null;
}

export async function targetSheet() {
  const ws = (await db.all('weights')).sort((a, b) => a.date.localeCompare(b.date));
  const lastKg = ws.length ? ws[ws.length - 1].kg : 0;
  const tg = targetSettings(), c = coachSettings();
  const pf = { act: 1.55, ...(settings.profile || {}) };
  sheet(t('Target weight'), (b, close) => {
    const nowIn = numInput(lastKg || '', { inputMode: 'decimal', placeholder: t('kg'), 'aria-label': t('Your weight now (kg)') });
    const tgtIn = numInput(tg.kg || c.goalKg || '', { inputMode: 'decimal', placeholder: t('e.g. 75'), 'aria-label': t('Target weight (kg)') });
    let pace = Math.abs(tg.pace || c.pace || 0.5) || 0.5, adaptive = !!tg.adaptive;
    // "About you" (only asked when the app doesn't know it yet; the Tools tab uses the same answers)
    const sexSel = h('select', { 'aria-label': t('Sex') }, h('option', { value: '' }, '–'), h('option', { value: 'm', selected: pf.sex === 'm' }, t('Male')), h('option', { value: 'f', selected: pf.sex === 'f' }, t('Female')));
    const ageIn = numInput(ageOf(pf) || '', { inputMode: 'numeric', placeholder: t('years'), 'aria-label': t('Age') });
    const hIn = numInput(pf.height || '', { inputMode: 'numeric', placeholder: t('cm'), 'aria-label': t('Height (cm)') });
    const actSel = h('select', { 'aria-label': t('Activity') }, ACT.map(([v, l]) => h('option', { value: v, selected: v === pf.act }, t(l))));
    const about = h('div', { class: 'tg-about' });
    const paceRow = h('div', { class: 'seg wrap', role: 'group', 'aria-label': t('Pace') });
    const adaptBox = h('input', { type: 'checkbox', checked: adaptive, onchange: e => { adaptive = e.target.checked; calc(); } });
    const out = h('div', { class: 'tool-out tg-out' });
    const adaptRow = h('label', { class: 'check-row' }, adaptBox, h('span', {}, h('b', {}, t('Lower my calories as my weight goes down')), h('br'),
        h('small', { class: 'muted' }, t('A lighter body burns less. With this on, your daily goal drops a little after each weigh-in, so you keep losing at the same pace.'))));
    let cur = null;
    const readPf = () => {
      const a = num(ageIn.value), hc = num(hIn.value);
      const p = { ...pf, act: num(actSel.value) || 1.55 };
      if (sexSel.value) p.sex = sexSel.value;
      if (a >= 10 && a <= 100) p.born = new Date().getFullYear() - Math.round(a);
      if (hc >= 100 && hc <= 250) p.height = Math.round(hc);
      return p;
    };
    const drawPace = (dir) => {
      const list = dir > 0 ? GAIN : LOSE;
      if (!list.some(([v]) => Math.abs(v) === pace)) pace = dir > 0 ? 0.25 : 0.5;
      paceRow.replaceChildren(...list.map(([v, l, sub]) => h('button', { class: Math.abs(v) === pace ? 'on' : '', 'aria-pressed': Math.abs(v) === pace ? 'true' : 'false', onclick: () => { pace = Math.abs(v); calc(); } }, h('b', {}, t(l)), h('small', {}, t(sub)))));
    };
    let seq = 0, burnMemo = null; // seq: only the newest calc() may draw (the burn is read from the whole food log)
    const calc = async () => {
      const id = ++seq;
      const now = num(nowIn.value), tgt = num(tgtIn.value), p = readPf();
      cur = null;
      const dir = tgt ? Math.sign(tgt - now) : -1;
      drawPace(dir);
      adaptRow.hidden = dir > 0; // "lower my calories" only exists for losing weight
      const adapt = adaptive && dir < 0;
      if (!(now >= 30 && now <= 300)) { out.replaceChildren(h('p', { class: 'muted' }, t('Type your weight now (or weigh in on Progress).'))); return; }
      if (!(tgt >= 30 && tgt <= 300)) { out.replaceChildren(h('p', { class: 'muted' }, t('Type the weight you want to reach.'))); return; }
      const memoKey = JSON.stringify([now, p]);
      const burn = burnMemo && burnMemo.key === memoKey ? burnMemo.burn : await burnNow(now, p);
      if (id !== seq) return; // a newer keystroke already started its own calc()
      burnMemo = { key: memoKey, burn };
      if (!burn) { out.replaceChildren(h('p', { class: 'muted' }, t('Fill in sex, age and height above, so the app can work out what you burn.'))); return; }
      const r = plan({ nowKg: now, targetKg: tgt, pace, burn, pf: p, adaptive: adapt });
      cur = { r, now, tgt, p, burn, adapt };
      const burnText = burn.measured ? t('You burn about {kcal} kcal a day (measured by your coach from your food log and weight).', { kcal: fmt(r10(burn.kcal)) })
        : t('You burn about {kcal} kcal a day (worked out from your age, height, weight and activity).', { kcal: fmt(r10(burn.kcal)) })
        // 0.20.2: say why the gap is not burn − goal (the coach's workout bonus is already added on workout days)
        + (burn.bonus ? ' ' + t('Workouts add about {bonus} a day to your budget already, so that is taken off.', { bonus: fmt(Math.round(burn.bonus)) }) : '');
      if (r.keep) {
        out.replaceChildren(h('div', { class: 'tool-big' }, h('b', { class: 'num' }, fmt(r.kcal)), h('span', {}, ' ' + t('kcal a day')), h('small', {}, t('to stay at {kg} kg', { kg: fmt(tgt, 1) }))), h('p', { class: 'muted small' }, burnText));
        return;
      }
      const weeks = Number.isFinite(r.days) ? Math.max(1, Math.round(r.days / 7)) : 0;
      out.replaceChildren(...[
        h('div', { class: 'tool-big' }, h('b', { class: 'num' }, fmt(r.kcal)), h('span', {}, ' ' + t('kcal a day')),
          h('small', {}, r.gap < 0 ? t('{n} kcal under what you burn', { n: fmt(r10(-r.gap)) }) : t('{n} kcal over what you burn', { n: fmt(r10(r.gap)) }))),
        r.date ? h('p', { class: 'lead' }, t('🎯 {kg} kg around {date} (about {weeks} weeks).', { kg: fmt(tgt, 1), date: longDay(r.date), weeks: fmt(weeks) }))
          : h('p', { class: 'lead warn-text' }, r.gap < 0 ? t('With the same calories every day you would level off around {kg} kg. Switch on "Lower my calories as my weight goes down" to get all the way.', { kg: fmt(r.levelOff, 1) })
            : t('With the same calories every day you would level off around {kg} kg. Pick a faster pace, or raise your goal when you get close.', { kg: fmt(r.levelOff, 1) })),
        adapt && r.date ? h('p', { class: 'muted small' }, t('Your goal goes down step by step as you weigh in, to about {kcal} kcal at {kg} kg. The pace stays the same.', { kcal: fmt(r.endKcal), kg: fmt(tgt, 1) }))
          : !adaptive && r.date && r.gap < 0 ? h('p', { class: 'muted small' }, t('With the same calories every day, the last kilos come off slower: a lighter body burns about {n} kcal less a day for every kg.', { n: fmt(Math.round(perKg(p))) })) : null,
        r.capped ? h('p', { class: 'note' }, t('Limited to {kg} kg a week (1 % of your weight) so you lose fat, not muscle.', { kg: fmt(-r.pace, 2) })) : null,
        r.floored ? h('p', { class: 'note' }, t('Not under {kcal} kcal a day: eating less than that makes it hard to get enough protein, vitamins and minerals. It takes a bit longer instead.', { kcal: fmt(FLOOR) })) : null,
        h('p', { class: 'muted small' }, burnText)].filter(Boolean));
    };
    for (const el of [nowIn, tgtIn, ageIn, hIn]) el.addEventListener('input', calc);
    for (const el of [sexSel, actSel]) el.addEventListener('change', calc);
    // ask "about you" only for what is missing; activity is always shown (it changes the burn a lot)
    add(about, hasProfile(pf) ? null : h('div', { class: 'grid2' }, field(t('Sex'), sexSel), field(t('Age'), ageIn), field(t('Height (cm)'), hIn)), field(t('Activity'), actSel));
    add(b,
      h('p', { class: 'muted' }, t('Type where you are and where you want to be. The app works out how much to eat each day and when you get there.')),
      h('div', { class: 'grid2' }, field(t('Weight now (kg)'), nowIn), field(t('Target (kg)'), tgtIn)),
      about,
      h('div', { class: 'field' }, h('span', {}, t('Pace')), paceRow),
      adaptRow,
      out,
      h('button', { class: 'btn primary block', onclick: async () => {
        if (!cur) return toast(t('Fill in your weight now and your target first.'), 'warn');
        const { r, now, tgt, p, adapt } = cur;
        if (!hasProfile(settings.profile) && hasProfile(p)) await saveSettings({ profile: { ...(settings.profile || {}), ...p } });
        else if (settings.profile && p.act !== settings.profile.act) await saveSettings({ profile: { ...settings.profile, act: p.act } });
        await saveSettings({ ...macrosFor(r.kcal), target: { kg: tgt, startKg: now, startKcal: r.kcal, lastSet: r.kcal, pace: r.keep ? 0 : r.pace, adaptive: !r.keep && adapt, since: today() },
          coach: { ...coachSettings(), goalKg: tgt, pace: r.keep ? 0 : Math.max(-0.75, Math.min(0.5, Math.round(r.pace * 4) / 4)) } });
        close(); toast(t('New daily goal: {kcal} kcal (protein stays {protein} g).', { kcal: fmt(r.kcal), protein: settings.protein })); refresh();
      } }, t('Use this as my daily goal')));
    calc();
  }, { full: true });
}

// After a weigh-in: with "Lower my calories as my weight goes down" on, lower the goal by perKg kcal for every kg lost
// since the plan started (only ever down; stops at the target). The weight used = average of the last 7 days' weigh-ins,
// so one light morning doesn't drop the goal. A goal changed by hand (Settings, coach) becomes the new starting point.
export async function adaptGoal() {
  const tg = targetSettings();
  if (!tg.adaptive || !tg.kg || !tg.startKg || !(tg.pace < 0)) return null;
  const ws = (await db.all('weights')).filter(w => w.date > addDays(today(), -7) && w.date <= today());
  if (!ws.length) return null;
  const kg = ws.reduce((a, w) => a + w.kg, 0) / ws.length;
  if (settings.kcal !== tg.lastSet) { // the goal was changed somewhere else: start again from here
    await saveSettings({ target: { ...tg, startKg: kg, startKcal: settings.kcal, lastSet: settings.kcal } });
    return null;
  }
  const lost = tg.startKg - Math.max(kg, tg.kg); // kilos lost since the start, counted only down to the target
  if (lost <= 0) return null;
  const next = r10(Math.max(FLOOR, tg.startKcal - perKg(settings.profile) * lost));
  if (next >= settings.kcal) return null;
  const before = settings.kcal;
  await saveSettings({ ...macrosFor(next), target: { ...tg, lastSet: next } });
  return { before, now: next, kg };
}
export async function adaptAfterWeighIn() {
  const r = await adaptGoal().catch(() => null);
  if (r) toast(t('Your weight is going down, so your daily goal is now {kcal} kcal ({diff}).', { kcal: fmt(r.now), diff: signed(r.now - r.before) }));
  return r;
}

// One line for the Body weight card
export function targetLine() {
  const tg = targetSettings();
  if (!tg.kg) return null;
  return t('Target {kg} kg', { kg: fmt(tg.kg, 1) }) + (tg.adaptive ? ' · ' + t('goal lowers as you lose') : '');
}
