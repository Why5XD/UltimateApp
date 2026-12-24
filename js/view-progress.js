// Progress screen (the app opens here): body weight, this week's calories and training, strength trends.
// Also: weigh-in sheet, weigh-in history, and the first-launch goal setup.
import { h, add, db, fmt, signed, num, today, addDays, parseIso, niceDate, dayInText, settings, saveSettings, sumNutrients, exerciseHistory, workoutVolume } from './core.js';
import { data, dataReady } from './data.js';
import { sheet, field, numInput, toast, header, card, spark, confirmBox } from './ui.js';
import { refresh, openSettings, go, state } from './app.js';
import { sportIcon, activityLabel, loadSportIcons, dayBonus } from './activity.js';
import { exerciseSheet, wName } from './view-train.js';
import { habitsMini } from './habits.js';
import { coachCard, weeklyReportCard, trendSeries, forecastLine, coachSettings } from './coach.js';
import { targetLine } from './target.js';
import { t, tn, locale, rtl } from './i18n.js';

// This week, Monday to Sunday (owner, 0.9.2: Monday always on the left; the week fills up day by day).
const thisWeek = () => { const td = today(), mon = addDays(td, -((parseIso(td).getDay() + 6) % 7)); return [0, 1, 2, 3, 4, 5, 6].map(i => addDays(mon, i)); };
const dayLetter = d => parseIso(d).toLocaleDateString(locale(), { weekday: 'narrow' }); // S M T W T F S in English
const kg1 = v => (Math.round(v * 10) / 10).toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }); // 78.4 (78,4 in Danish); showing only
const longDate = () => new Date().toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });

export async function progressView(root) {
  const td = today();
  const weights = (await db.all('weights')).sort((a, b) => a.date.localeCompare(b.date));
  const week = thisWeek();
  const log = await db.all('foodLog');
  const kcalByDay = week.map(d => Math.round(sumNutrients(log.filter(e => e.date === d)).kcal || 0));
  const workouts = (await db.all('workouts')).filter(w => w.finished);
  const weekW = workouts.filter(w => w.date >= week[0] && w.date <= week[6]);

  add(root, header(t('Progress'), longDate(), { gear: openSettings }));
  // weekly report (last Monday-Sunday, until hidden) + calorie coach (0.14.0)
  const wr = await weeklyReportCard(); if (wr) add(root, wr);
  if (settings.onboarded) add(root, await coachCard());

  // ----- body weight
  const last = weights[weights.length - 1];
  const recent = weights.filter(w => w.date >= addDays(td, -28));
  const base = recent.length > 1 ? recent[0] : weights[weights.length - 2];
  const change = last && base ? last.kg - base.kg : null;
  add(root, card(t('Body weight'), recent.length > 1 ? t('4 weeks') : '',
    last ? h('div', { class: 'bigrow' },
      h('div', { class: 'num big' }, kg1(last.kg), h('small', {}, ' ' + t('kg'))),
      change !== null && Math.abs(change) >= 0.05 ? h('div', { class: 'delta ' + (change < 0 ? 'down' : 'up') }, `${change < 0 ? '▼' : '▲'} ` + t('{kg} kg', { kg: fmt(Math.abs(change), 1) })) : null)
      : h('p', { class: 'muted' }, t('Weigh yourself to start your trend line. Mornings, before breakfast, give the steadiest numbers.')),
    spark((recent.length > 1 ? recent : weights.slice(-12)).map(w => w.kg)),
    // smoothed trend (what the coach uses) + "on track to reach X kg around <date>"
    (() => { const ser = trendSeries(weights); if (weights.length < 3 || !ser.length) return null; const tr = ser[ser.length - 1].trend, fl = forecastLine(weights, coachSettings().goalKg);
      return h('div', { class: 'muted small trend-line' }, t('Trend {kg} kg (smoothed, so one heavy day doesn\'t fool you).', { kg: kg1(tr) }), fl ? h('div', { class: 'forecast' }, fl) : null); })(),
    h('div', { class: 'row gap' },
      h('button', { class: 'btn soft grow', 'data-tour': 'progress', onclick: () => weighSheet() }, weights.some(w => w.date === td) ? t('Update today') : t('+ Weigh in')),
      weights.length ? h('button', { class: 'btn ghost', onclick: () => weightList() }, t('History')) : null),
    h('button', { class: 'link small target-link', onclick: () => import('./target.js').then(m => m.targetSheet()) }, targetLine() ? '🎯 ' + targetLine() + ' ›' : t('🎯 Set a target weight ›'))));

  // ----- water & supplements (small version; full version on Food)
  const hm = await habitsMini();
  if (hm) add(root, hm);

  // ----- this week: calories + training (tap a day to see it)
  // average over finished days that have food logged (today is still in progress, so it is left out)
  const logged = kcalByDay.filter((k, i) => k > 0 && week[i] < td);
  const avg = logged.length ? Math.round(logged.reduce((a, b) => a + b, 0) / logged.length) : 0;
  const hi = Math.max(settings.kcal * 1.1, ...kcalByDay);
  const volume = weekW.reduce((a, w) => a + workoutVolume(w).volume, 0);
  const trainedDays = new Set(weekW.map(w => w.date));
  const acts = (await db.all('activities')).filter(a => a.date >= week[0] && a.date <= week[6]), actDays = new Set(acts.filter(a => a.sport !== 'sauna').map(a => a.date)); // 0.26.1: a sauna is not a training day
  // the food budget of a day includes half of what was burned that day (same as on Food), so "over" uses that budget
  const goalByDay = await Promise.all(week.map(async d => settings.kcal + ((await dayBonus(d)).bonus || 0)));
  const dayBtn = (d, kids, onclick, label) => h('button', { class: 'wkd' + (d === td ? ' on' : '') + (d > td ? ' future' : ''), 'aria-label': label, onclick }, kids, h('span', { class: 'lt' }, dayLetter(d)));
  // full width each (0.11.1): a day button is about as wide as a finger (was ~15 px side by side)
  add(root, h('div', { class: 'wkcards' },
    h('section', { class: 'card' },
      h('div', { class: 'lbl col' }, h('span', {}, t('Calories')), h('small', {}, t('this week · tap a day'))),
      h('div', { class: 'num mid' }, avg ? fmt(avg) : kcalByDay[week.indexOf(td)] ? fmt(kcalByDay[week.indexOf(td)]) : '–'),
      h('div', { class: 'muted small' }, avg ? t('avg / day · goal {kcal}', { kcal: fmt(settings.kcal) }) : kcalByDay[week.indexOf(td)] ? t('today so far · goal {kcal}', { kcal: fmt(settings.kcal) }) : t('nothing logged yet')),
      h('div', { class: 'wk' }, h('div', { class: 'goal', style: { top: (1 - settings.kcal / hi) * 56 + 'px' } }),
        week.map((d, i) => dayBtn(d, h('span', { class: 'barbox' }, h('i', { class: (kcalByDay[i] > goalByDay[i] * 1.1 ? 'over' : ''), style: { height: Math.max(kcalByDay[i] ? 4 : 0, (kcalByDay[i] / hi) * 100) + '%' } })),
          () => { state.foodDate = d; go('food'); }, t('{day}: {kcal} kcal. Open this day\'s food.', { day: niceDate(d), kcal: fmt(kcalByDay[i]) }))))),
    h('section', { class: 'card' },
      h('div', { class: 'lbl col' }, h('span', {}, t('Training')), h('small', {}, t('this week · tap a day'))),
      h('div', { class: 'num mid' }, fmt(weekW.length), h('small', {}, ' ' + (weekW.length === 1 ? t('workout') : t('workouts')))),
      h('div', { class: 'muted small' }, (volume ? t('{kg} kg lifted', { kg: fmt(volume) }) : t('no workouts yet')) + (acts.length ? ' · ' + tn(acts.length, '{n} activity', '{n} activities') : '')),
      h('div', { class: 'wk sq' }, week.map(d => dayBtn(d, h('span', { class: 'sqbox' }, h('i', { class: trainedDays.has(d) || actDays.has(d) ? 'done' : d === td ? 'today' : '' })),
        () => trainingDay(d), t('{day}: training. Show this day.', { day: niceDate(d) })))))));

  // ----- strength
  const counts = new Map();
  for (const w of workouts) for (const it of w.items) counts.set(it.exId, (counts.get(it.exId) || 0) + 1);
  const lifts = [];
  for (const [id] of [...counts].sort((a, b) => b[1] - a[1]).slice(0, 6)) {
    // 0.25.0: the exercise list may still be loading at start: the name saved in the workout is used, and Progress is
    // drawn again once the list is there (app.js boot)
    let ex = data.exById.get(id);
    if (!ex && !data.loaded) { const it = workouts.flatMap(w => w.items).find(x => x.exId === id); if (it) { ex = { id, name: it.name, wait: true }; state.needData = true; } }
    const hist = await exerciseHistory(id);
    if (!hist.length || !ex) continue;
    const weighted = hist.some(x => x.top > 0);
    // a bodyweight-only day of a weighted lift (dips without the belt) is not "can lift 0 kg"
    const hs = weighted ? hist.filter(x => x.best > 0) : hist;
    const all = hs.map(x => (weighted ? x.best : x.reps)), vals = all.slice(-10); // chart: last 10 sessions
    lifts.push({ ex, weighted, now: all[all.length - 1], best: Math.max(...all), first: all[0], vals });
  }
  add(root, card(t('Strength'), t('latest · change since you started'),
    lifts.length ? lifts.map(l => h('button', { class: 'row tap', onclick: async () => { await dataReady(); const ex = data.exById.get(l.ex.id); if (ex) exerciseSheet(ex); } },
      h('div', { class: 'grow' }, h('div', { class: 'nm' }, l.ex.name), h('div', { class: 'muted small' }, (l.weighted ? t('can lift about {kg} kg once', { kg: fmt(l.now, 1) }) : t('latest: {n} reps', { n: fmt(l.now) })) + (l.best > l.now ? ' · ' + t('best {v}', { v: fmt(l.best, l.weighted ? 1 : 0) }) : ''))),
      spark(l.vals, { w: 90, hgt: 30, fill: false, cls: 'mini' }),
      (() => { const dl = l.now - l.first, dp = l.weighted ? 1 : 0, ud = v => (l.weighted ? t('{v} kg', { v: signed(v, dp) }) : t('{v} reps', { v: signed(v, dp) }));
        return Math.abs(dl) < (l.weighted ? 0.05 : 0.5) ? h('div', { class: 'delta flat' }, '±' + fmt(0)) : dl > 0 ? h('div', { class: 'delta up good' }, ud(dl)) : h('div', { class: 'delta up' }, ud(dl)); })()))
      : h('p', { class: 'muted' }, t('Finish a workout and your strongest lifts show up here, with how much they have grown.'))));
}

export async function weighSheet(date = today()) {
  const cur = await db.get('weights', date);
  sheet(t('Weigh-in'), (b, close) => {
    const inp = numInput(cur ? cur.kg : '', { placeholder: t('e.g. 78.4') }); // plain number (never fmt) so it reads back
    add(b, field(date === today() ? t('Body weight today (kg)') : t('Body weight on {day} (kg)', { day: dayInText(date) }), inp),
      h('button', { class: 'btn primary block', onclick: () => saveW() }, t('Save')));
    let busy = false;
    const saveW = async () => {
      if (busy) return;
      const kg = num(inp.value);
      if (kg < 20 || kg > 400) return toast(t('Enter a weight between 20 and 400 kg.'), 'warn');
      busy = true;
      // 0.28.0: at = when it was weighed (today only): a weigh-in right after a sauna or sport shows sweat, not body weight;
      // the same weight saved again keeps its time (a morning weigh-in re-saved after training stays a morning one).
      // saved = when it was typed in (a past day typed in later must not lower the goal for nothing, see follow.js)
      const at = date !== today() ? undefined : cur && cur.at && cur.kg === kg ? cur.at : Date.now();
      // a different weight saved more than 30 min later is a NEW weighing (evening after the morning), not a typo fix: the
      // first one of the day is kept for "calories only go down" (else weighing heavier in the evening raised the goal again)
      const late = cur && cur.kg !== kg && cur.saved && Date.now() - cur.saved > 30 * 60e3;
      const first = cur && (cur.first || (late ? { kg: cur.kg, ...(cur.at ? { at: cur.at } : {}) } : null));
      await db.put('weights', { date, kg, ...(at ? { at } : {}), saved: Date.now(), ...(first ? { first } : {}) });
      close();
      // 0.28.0: the goals that follow the weight (calories only down, protein both ways): one toast for everything
      const r = await import('./follow.js').then(m => m.followWeight()).catch(() => ({}));
      toast([t('Saved: {kg} kg', { kg: kg1(kg) }), followTexts(r).join(' ')].filter(Boolean).join(' · '));
      refresh();
    };
    // 0.27.1: the keyboard's Done / Enter key saves (the Save button can be under the keyboard)
    inp.enterKeyHint = 'done';
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); saveW(); } });
    setTimeout(() => inp.focus(), 250);
  });
}

// What changed because of the weight (after a weigh-in or at start-up)
export function followTexts(r) {
  return [r && r.kcal ? (r.kcal.fixed ? t('Worked out again from your weigh-ins: your daily goal is now {kcal} kcal ({diff}).', { kcal: fmt(r.kcal.now), diff: signed(r.kcal.now - r.kcal.before) })
    : t('Your weight is going down, so your daily goal is now {kcal} kcal ({diff}).', { kcal: fmt(r.kcal.now), diff: signed(r.kcal.now - r.kcal.before) })) : null,
    r && r.protein ? t('Protein goal now {g} g: it follows your weight.', { g: fmt(r.protein.now) }) : null,
    r && r.held ? t('You are losing more than 1 % of your weight a week, so your calorie goal stays where it is for now.') : null].filter(Boolean);
}

async function weightList() {
  const weights = (await db.all('weights')).sort((a, b) => b.date.localeCompare(a.date));
  sheet(t('Weigh-ins'), (b, close) => {
    add(b, weights.map((w, i) => {
      const prev = weights[i + 1], d = prev ? w.kg - prev.kg : 0;
      return h('div', { class: 'row' },
        h('div', { class: 'grow' }, h('div', { class: 'nm' }, t('{kg} kg', { kg: kg1(w.kg) })), h('div', { class: 'muted small' }, niceDate(w.date))),
        prev ? h('span', { class: 'muted small' }, signed(d, 1)) : null,
        h('button', { class: 'round small', 'aria-label': t('Delete {day}', { day: niceDate(w.date) }), onclick: async () => { if (!await confirmBox(t('Delete the weigh-in from {day} ({kg} kg)?', { day: niceDate(w.date), kg: fmt(w.kg, 1) }))) return; await db.del('weights', w.date); close(); const r = await import('./follow.js').then(m => m.followWeight()).catch(() => ({})); toast([t('Weigh-in deleted'), followTexts(r).join(' ')].filter(Boolean).join(' · ')); refresh(); } }, '✕'));
    }));
  }, { full: true });
}

// First launch: optional name + calorie/macro goals. after: how the quick tour before it ended ('done' / 'skip', 0.29.0):
// then it is "Your daily goals" without the welcome line (the tour said it already).
export function onboarding({ after = null } = {}) {
  return new Promise(async res => {
    // filled in from what the app already knows (Tools "About you", last weigh-in), so redoing it never resets anything
    const pf = settings.profile || {}, ws = (await db.all('weights')).sort((a, b) => a.date.localeCompare(b.date)), lastKg = ws.length ? ws[ws.length - 1].kg : '';
    sheet(after ? t('Your daily goals') : t('Welcome'), (b, close) => {
      const name = h('input', { type: 'text', placeholder: t('Your name (optional)'), maxLength: 24, value: settings.name || '' });
      const sex = h('select', {}, h('option', { value: 'm' }, t('Male')), h('option', { value: 'f', selected: pf.sex === 'f' }, t('Female')));
      const age = numInput(pf.born ? String(new Date().getFullYear() - pf.born) : '', { placeholder: t('years') }), height = numInput(pf.height ? String(pf.height) : '', { placeholder: t('cm') }), weight = numInput(lastKg ? String(lastKg) : '', { placeholder: t('kg') });
      const act = h('select', {}, [['1.2', 'Mostly sitting'], ['1.375', 'Lightly active'], ['1.55', 'Train 3–5 days a week'], ['1.725', 'Train 6–7 days a week'], ['1.9', 'Hard physical job + training']].map(([v, l]) => h('option', { value: v, selected: v === String(pf.act || '1.55') }, t(l))));
      const goalOf = { lose: '-400', keep: '0', build: '300' }, pgoal = goalOf[pf.goal] || '0'; // from Tools → protein needs, if set
      const goal = h('select', {}, [['-400', 'Lose fat'], ['0', 'Stay the same'], ['300', 'Build muscle']].map(([v, l]) => h('option', { value: v, selected: v === pgoal }, t(l))));
      const finish = async patch => { await saveSettings({ ...patch, name: name.value.trim(), onboarded: true }); close(); res(); };
      add(b,
        after ? null : h('p', { class: 'lead' }, t('Track what you eat and what you lift, and watch your progress. Everything stays on this phone.')),
        after === 'skip' ? h('p', { class: 'muted small' }, t('You can see the quick tour any time in Settings › About.')) : null,
        field(t('Name'), name),
        h('p', { class: 'muted' }, t('Optional: fill these in and the app works out your daily calorie and protein goals. You can change them any time in Settings.')),
        h('div', { class: 'grid2' }, field(t('Sex'), sex), field(t('Age'), age), field(t('Height'), height), field(t('Weight'), weight)),
        field(t('Activity'), act), field(t('Goal'), goal),
        h('button', { class: 'btn primary block', onclick: () => {
          const a = num(age.value), hgt = num(height.value), w = num(weight.value);
          if (!a && !hgt && !w) return finish({});
          if (a < 10 || a > 100 || hgt < 100 || hgt > 250 || w < 30 || w > 300) return toast(t('Check age (years), height (cm) and weight (kg), or clear all three to skip.'), 'warn');
          const bmr = 10 * w + 6.25 * hgt - 5 * a + (sex.value === 'm' ? 5 : -161);
          const kcal = Math.round((bmr * num(act.value) + num(goal.value)) / 10) * 10;
          const protein = Math.round(w * 1.8), fat = Math.round(kcal * 0.25 / 9);
          const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
          if (w && w !== lastKg) db.put('weights', { date: today(), kg: w }); // an unchanged prefilled weight is not a new weigh-in
          const profile = { ...(settings.profile || {}), sex: sex.value, born: new Date().getFullYear() - Math.round(a), height: Math.round(hgt), act: num(act.value), goal: { '-400': 'lose', '0': 'keep', '300': 'build' }[goal.value] }; // remembered for the Tools tab (0.18.0)
          finish({ kcal, protein, fat, carbs, profile });
        } }, t('Get started')));
    }, { full: true, onClose: () => { if (!settings.onboarded) saveSettings({ onboarded: true }).then(res); } });
  });
}

// Workouts and activities of one day (from the Training card).
async function trainingDay(d) {
  await loadSportIcons();
  const ws = (await db.by('workouts', 'date', d)).filter(w => w.finished), as = await db.by('activities', 'date', d);
  sheet(niceDate(d), (b, close) => add(b,
    !ws.length && !as.length ? h('p', { class: 'muted' }, d > today() ? t('This day has not come yet.') : t('No training this day.')) : null,
    ws.map(w => { const v = workoutVolume(w); return h('div', { class: 'row' }, sportIcon('gym'),
      h('div', { class: 'grow' }, h('div', { class: 'nm' }, wName(w)), h('div', { class: 'muted small' }, tn(v.sets, '{n} set', '{n} sets') + ' · ' + t('{kg} kg lifted', { kg: fmt(v.volume) }) + (w.end ? ' · ' + t('{n} min', { n: Math.max(1, Math.round((w.end - w.start) / 60000)) }) : ''))),
      w.kcal ? h('b', { class: 'num kc burnt' }, t('{kcal} kcal', { kcal: fmt(w.kcal) })) : null); }),
    as.map(a => h('div', { class: 'row' }, sportIcon(a.sport), h('div', { class: 'grow' }, h('div', { class: 'nm' }, activityLabel(a))), h('b', { class: 'num kc burnt' }, t('{kcal} kcal', { kcal: fmt(a.kcal) })))),
    h('button', { class: 'btn ghost block', onclick: () => { close(); state.foodDate = d; go('food'); } }, t('See the food for this day ›'))));
}
