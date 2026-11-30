// Progress screen (the app opens here): body weight, this week's calories and training, strength trends.
// Also: weigh-in sheet, weigh-in history, and the first-launch goal setup.
import { h, add, db, fmt, num, today, addDays, parseIso, niceDate, settings, saveSettings, sumNutrients, exerciseHistory, workoutVolume } from './core.js';
import { data } from './data.js';
import { sheet, field, numInput, toast, header, card, spark } from './ui.js';
import { refresh, openSettings, go } from './app.js';
import { exerciseSheet } from './view-train.js';

// The last 7 days, ending today (a rolling week reads well on any weekday, unlike Monday–Sunday).
const lastWeek = () => [6, 5, 4, 3, 2, 1, 0].map(i => addDays(today(), -i));
const dayLetter = d => 'SMTWTFS'[parseIso(d).getDay()];
const kg1 = v => (Math.round(v * 10) / 10).toFixed(1);
const longDate = () => new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

export async function progressView(root) {
  const t = today();
  const weights = (await db.all('weights')).sort((a, b) => a.date.localeCompare(b.date));
  const week = lastWeek();
  const log = await db.all('foodLog');
  const kcalByDay = week.map(d => Math.round(sumNutrients(log.filter(e => e.date === d)).kcal || 0));
  const workouts = (await db.all('workouts')).filter(w => w.finished);
  const weekW = workouts.filter(w => w.date >= week[0] && w.date <= week[6]);

  add(root, header('Progress', longDate(), { gear: openSettings }));

  // ----- body weight
  const last = weights[weights.length - 1];
  const recent = weights.filter(w => w.date >= addDays(t, -28));
  const base = recent.length > 1 ? recent[0] : weights[weights.length - 2];
  const change = last && base ? last.kg - base.kg : null;
  add(root, card('Body weight', recent.length > 1 ? '4 weeks' : '',
    last ? h('div', { class: 'bigrow' },
      h('div', { class: 'num big' }, kg1(last.kg), h('small', {}, ' kg')),
      change !== null && Math.abs(change) >= 0.05 ? h('div', { class: 'delta ' + (change < 0 ? 'down' : 'up') }, `${change < 0 ? '▼' : '▲'} ${fmt(Math.abs(change), 1)} kg`) : null)
      : h('p', { class: 'muted' }, 'Weigh yourself to start your trend line. Mornings, before breakfast, give the steadiest numbers.'),
    spark((recent.length > 1 ? recent : weights.slice(-12)).map(w => w.kg)),
    h('div', { class: 'row gap' },
      h('button', { class: 'btn soft grow', onclick: () => weighSheet() }, weights.some(w => w.date === t) ? 'Update today' : '+ Weigh in'),
      weights.length ? h('button', { class: 'btn ghost', onclick: () => weightList() }, 'History') : null)));

  // ----- this week: calories + training
  // average over finished days that have food logged (today is still in progress, so it is left out)
  const logged = kcalByDay.filter((k, i) => k > 0 && week[i] < t);
  const avg = logged.length ? Math.round(logged.reduce((a, b) => a + b, 0) / logged.length) : 0;
  const hi = Math.max(settings.kcal * 1.1, ...kcalByDay);
  const volume = weekW.reduce((a, w) => a + workoutVolume(w).volume, 0);
  const trainedDays = new Set(weekW.map(w => w.date));
  const acts = (await db.all('activities')).filter(a => a.date >= week[0] && a.date <= t), actDays = new Set(acts.map(a => a.date));
  add(root, h('div', { class: 'duo' },
    h('button', { class: 'card tap', onclick: () => go('food') },
      h('div', { class: 'lbl col' }, h('span', {}, 'Calories'), h('small', {}, 'last 7 days')),
      h('div', { class: 'num mid' }, avg ? fmt(avg) : kcalByDay[6] ? fmt(kcalByDay[6]) : '–'),
      h('div', { class: 'muted small' }, avg ? `avg / day · goal ${fmt(settings.kcal)}` : kcalByDay[6] ? `today so far · goal ${fmt(settings.kcal)}` : 'nothing logged yet'),
      h('div', { class: 'bars' }, h('div', { class: 'goal', style: { bottom: (settings.kcal / hi) * 100 + '%' } }),
        kcalByDay.map((k, i) => h('i', { class: (k > settings.kcal * 1.1 ? 'over' : '') + (week[i] === t ? ' today' : ''), style: { height: Math.max(k ? 4 : 0, (k / hi) * 100) + '%' } }))),
      h('div', { class: 'days' }, week.map(d => h('span', { class: d === t ? 'on' : '' }, dayLetter(d))))),
    h('button', { class: 'card tap', onclick: () => go('train') },
      h('div', { class: 'lbl col' }, h('span', {}, 'Training'), h('small', {}, 'last 7 days')),
      h('div', { class: 'num mid' }, weekW.length, h('small', {}, weekW.length === 1 ? ' workout' : ' workouts')),
      h('div', { class: 'muted small' }, (volume ? `${fmt(volume)} kg lifted` : 'no workouts yet') + (acts.length ? ` · ${acts.length} activit${acts.length === 1 ? 'y' : 'ies'}` : '')),
      h('div', { class: 'week' }, week.map(d => h('i', { class: trainedDays.has(d) || actDays.has(d) ? 'done' : d === t ? 'today' : '' }))),
      h('div', { class: 'days' }, week.map(d => h('span', { class: d === t ? 'on' : '' }, dayLetter(d)))))));

  // ----- strength
  const counts = new Map();
  for (const w of workouts) for (const it of w.items) counts.set(it.exId, (counts.get(it.exId) || 0) + 1);
  const lifts = [];
  for (const [id] of [...counts].sort((a, b) => b[1] - a[1]).slice(0, 6)) {
    const hist = await exerciseHistory(id), ex = data.exById.get(id);
    if (!hist.length || !ex) continue;
    const weighted = hist.some(x => x.top > 0);
    const vals = hist.map(x => (weighted ? x.best : x.reps)).slice(-10);
    lifts.push({ ex, weighted, now: vals[vals.length - 1], best: Math.max(...vals), first: vals[0], vals });
  }
  add(root, card('Strength', lifts.some(l => l.weighted) ? 'best lift · growth since you started' : 'growth since you started',
    lifts.length ? lifts.map(l => h('button', { class: 'row tap', onclick: () => exerciseSheet(l.ex) },
      h('div', { class: 'grow' }, h('div', { class: 'nm' }, l.ex.name), h('div', { class: 'muted small' }, l.weighted ? `can lift about ${fmt(l.best, 1)} kg once` : `best: ${fmt(l.best)} reps`)),
      spark(l.vals, { w: 90, hgt: 30, fill: false, cls: 'mini' }),
      l.best > l.first ? h('div', { class: 'delta up good' }, `+${fmt(l.best - l.first, l.weighted ? 1 : 0)} ${l.weighted ? 'kg' : 'reps'}`) : h('div', { class: 'delta flat' }, '±0')))
      : h('p', { class: 'muted' }, 'Finish a workout and your strongest lifts show up here, with how much they have grown.')));
}

export async function weighSheet(date = today()) {
  const cur = await db.get('weights', date);
  sheet('Weigh-in', (b, close) => {
    const inp = numInput(cur ? cur.kg : '', { placeholder: 'e.g. 78.4' });
    add(b, field(`Body weight on ${niceDate(date).toLowerCase()} (kg)`, inp),
      h('button', { class: 'btn primary block', onclick: async () => {
        const kg = num(inp.value);
        if (kg < 20 || kg > 400) return toast('Enter a weight between 20 and 400 kg.', 'warn');
        await db.put('weights', { date, kg });
        close(); toast(`Saved: ${kg1(kg)} kg`); refresh();
      } }, 'Save'));
    setTimeout(() => inp.focus(), 250);
  });
}

async function weightList() {
  const weights = (await db.all('weights')).sort((a, b) => b.date.localeCompare(a.date));
  sheet('Weigh-ins', (b, close) => {
    add(b, weights.map((w, i) => {
      const prev = weights[i + 1], d = prev ? w.kg - prev.kg : 0;
      return h('div', { class: 'row' },
        h('div', { class: 'grow' }, h('div', { class: 'nm' }, `${kg1(w.kg)} kg`), h('div', { class: 'muted small' }, niceDate(w.date))),
        prev ? h('span', { class: 'muted small' }, `${d > 0 ? '+' : ''}${fmt(d, 1)}`) : null,
        h('button', { class: 'round small', 'aria-label': `Delete ${niceDate(w.date)}`, onclick: async () => { await db.del('weights', w.date); close(); refresh(); } }, '✕'));
    }));
  }, { full: true });
}

// First launch: optional name + calorie/macro goals.
export function onboarding() {
  return new Promise(res => {
    sheet('Welcome', (b, close) => {
      const name = h('input', { type: 'text', placeholder: 'Your name (optional)', maxLength: 24, value: settings.name || '' });
      const sex = h('select', {}, h('option', { value: 'm' }, 'Male'), h('option', { value: 'f' }, 'Female'));
      const age = numInput('', { placeholder: 'years' }), height = numInput('', { placeholder: 'cm' }), weight = numInput('', { placeholder: 'kg' });
      const act = h('select', {}, [['1.2', 'Mostly sitting'], ['1.375', 'Lightly active'], ['1.55', 'Train 3–5 days a week'], ['1.725', 'Train 6–7 days a week']].map(([v, t]) => h('option', { value: v, selected: v === '1.55' }, t)));
      const goal = h('select', {}, [['-400', 'Lose fat'], ['0', 'Stay the same'], ['300', 'Build muscle']].map(([v, t]) => h('option', { value: v, selected: v === '0' }, t)));
      const finish = async patch => { await saveSettings({ ...patch, name: name.value.trim(), onboarded: true }); close(); res(); };
      add(b,
        h('p', { class: 'lead' }, 'Track what you eat and what you lift, and watch your progress. Everything stays on this phone.'),
        field('Name', name),
        h('p', { class: 'muted' }, 'Optional: fill these in and the app works out your daily calorie and protein goals. You can change them any time in Settings.'),
        h('div', { class: 'grid2' }, field('Sex', sex), field('Age', age), field('Height', height), field('Weight', weight)),
        field('Activity', act), field('Goal', goal),
        h('button', { class: 'btn primary block', onclick: () => {
          const a = num(age.value), hgt = num(height.value), w = num(weight.value);
          if (!a && !hgt && !w) return finish({});
          if (a < 10 || a > 100 || hgt < 100 || hgt > 250 || w < 30 || w > 300) return toast('Check age (years), height (cm) and weight (kg), or clear all three to skip.', 'warn');
          const bmr = 10 * w + 6.25 * hgt - 5 * a + (sex.value === 'm' ? 5 : -161);
          const kcal = Math.round((bmr * num(act.value) + num(goal.value)) / 10) * 10;
          const protein = Math.round(w * 1.8), fat = Math.round(kcal * 0.25 / 9);
          const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
          if (w) db.put('weights', { date: today(), kg: w });
          finish({ kcal, protein, fat, carbs });
        } }, 'Get started'));
    }, { full: true, onClose: () => { if (!settings.onboarded) saveSettings({ onboarded: true }).then(res); } });
  });
}
