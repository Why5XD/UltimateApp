// Tools tab (owner 0.18.0: "a fourth one called tools ... scientific ones, something that you calculate").
// Body: body fat from skinfolds (Jackson-Pollock 3/7 sites + Siri), FFMI + lean mass, metabolism (BMR/TDEE, 3 formulas
// + the coach's measured burn). Gym: 1-rep max + % table, DOTS strength score, heart-rate zones + VO2max (Cooper test).
// Food: recipe builder (saved as an own food), protein + water needs, waist-to-height check (+ BMI).
// Profile (sex, birth year, height) lives in settings.profile; measurements in kv 'bodyLog' [{date, kind, ...}] (in backups).
import { h, add, db, fmt, num, numK, today, niceDate, dayInText, settings, saveSettings, oneRm } from './core.js';
import { header, card, sheet, field, numInput, toast, spark } from './ui.js';
import { data, searchFoods, foodName, customFoodRow } from './data.js';
import { suggestIcon } from './scan.js';
import { pickIngredient } from './recipes.js';
import { estimateBurn } from './coach.js';
import { baseWaterMl, autoWater, allHabits } from './habits.js';
import { activitySweat, sweatWaterOn } from './sweat.js';
import { bodyNow } from './follow.js';
import { openSettings, refresh } from './app.js';
import { t, tn, lang, sep, rtl } from './i18n.js';

/* ---------- profile + measurements ---------- */
const prof = () => settings.profile || {};
const ageOf = p => (p.born ? new Date().getFullYear() - p.born : null);
const lastWeight = async () => { const ws = (await db.all('weights')).sort((a, b) => a.date.localeCompare(b.date)); return ws.length ? ws[ws.length - 1].kg : null; };
const bodyLog = async () => (await db.kv('bodyLog', [])) || [];
async function logBody(entry) { const e = { date: today(), ...entry }; const l = (await bodyLog()).filter(x => !(x.kind === e.kind && x.date === e.date)); l.push(e); // one per kind per day: saving again replaces it
  l.sort((a, b) => a.date.localeCompare(b.date)); await db.setKv('bodyLog', l); }
const lastOf = (log, kind) => { const l = log.filter(x => x.kind === kind); return l.length ? l[l.length - 1] : null; };
const f1 = v => fmt(v, 1);
const n = (inp, lo, hi) => { if (!String(inp.value).trim()) return null; const v = numK(inp.value); return v >= lo && v <= hi ? v : null; }; // empty box = no value (not 0)
const res = () => h('div', { class: 'tool-out' });
const show = (out, ...kids) => { out.replaceChildren(); add(out, ...kids); }; // like replaceChildren, but skips null (no "null" text)
const big = (value, unit, sub) => h('div', { class: 'tool-big' }, h('b', { class: 'num' }, value), unit ? h('span', {}, ' ' + unit) : null, sub ? h('small', {}, sub) : null);
// Sex chooser used in several tools (saved in the profile)
function sexSeg(get, set) {
  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': t('Sex') });
  const draw = () => seg.replaceChildren(...[['m', t('Male')], ['f', t('Female')]].map(([v, l]) => h('button', { class: get() === v ? 'on' : '', 'aria-pressed': String(get() === v), onclick: () => { set(v); draw(); } }, l)));
  draw(); return seg;
}
const bandOf = (v, bands) => bands.find(([max]) => v < max)[1];

/* ---------- the tab ---------- */
export async function toolsView(root) {
  const log = await bodyLog(), w = await lastWeight(), p = prof();
  const bf = lastOf(log, 'bodyfat'), waist = lastOf(log, 'waist');
  const row = (icon, title, sub, open) => h('button', { class: 'row tap tool-row', onclick: open },
    h('span', { class: 'tool-ic', 'aria-hidden': 'true' }, icon), h('div', { class: 'grow' }, h('div', { class: 'nm' }, title), h('div', { class: 'muted small' }, sub)), h('span', { class: 'chev flip-rtl' }, '›'));
  add(root, header(t('Tools'), t('Calculators for body, gym and food'), { gear: openSettings }),
    profileCard(p, w),
    card(t('Body'), null,
      row('📏', t('Body fat (skinfold calipers)'), bf ? t('Last: {pct} % · {day}', { pct: f1(bf.pct), day: niceDate(bf.date) }) : t('Jackson-Pollock 3 or 7 sites'), () => bodyFatSheet()),
      row('💪', t('Lean mass + FFMI'), t('How muscular you are for your height'), () => ffmiSheet()),
      row('🔥', t('Metabolism (BMR / TDEE)'), t('What you burn at rest and per day, 3 formulas'), () => metabolismSheet()),
      row('🎯', t('Target weight'), t('How much to eat to reach your weight, and when'), () => import('./target.js').then(m => m.targetSheet()))),
    card(t('Gym'), null,
      row('🏋️', t('1-rep max + % table'), t('From any weight × reps, or your logged lifts'), () => oneRmSheet()),
      row('🏆', t('Strength score (DOTS)'), t('Squat + bench + deadlift, fair for every body weight'), () => dotsSheet()),
      row('❤️', t('Heart-rate zones + fitness'), t('Training zones and VO2max from a 12-minute run'), () => heartSheet())),
    card(t('Food'), null,
      row('🍲', t('Recipe builder'), t('Ingredients + pot weight → kcal per 100 g'), () => recipeSheet()),
      row('🥛', t('Protein + water needs'), t('Daily amounts for your goal, one tap to use them'), () => needsSheet()),
      row('📐', t('Waist-to-height check'), waist ? t('Last: waist {cm} cm · {day}', { cm: f1(waist.cm), day: niceDate(waist.date) }) : t('A better health sign than BMI'), () => waistSheet())),
    h('p', { class: 'muted small center' }, t('These are estimates from published formulas. They are good for following your own trend, not for a diagnosis.')));
}

function profileCard(p, w) {
  const age = numInput(ageOf(p) || '', { inputMode: 'numeric', 'aria-label': t('Age'), placeholder: t('years') });
  const hgt = numInput(p.height || '', { inputMode: 'numeric', 'aria-label': t('Height'), placeholder: t('cm') });
  let sex = p.sex || '';
  const save = async () => {
    const a = n(age, 10, 100), hc = n(hgt, 100, 250);
    const patch = { ...prof(), sex };
    if (sex !== prof().sex) await saveSettings({ profile: { ...prof(), sex } }); // the sex is kept even when another box is wrong
    if (age.value.trim()) { if (a == null) return toast(t('Age: a number from 10 to 100.'), 'warn'); patch.born = new Date().getFullYear() - Math.round(a); }
    if (hgt.value.trim()) { if (hc == null) return toast(t('Height: a number from 100 to 250 cm.'), 'warn'); patch.height = Math.round(hc); }
    await saveSettings({ profile: patch }); toast(t('Saved'));
  };
  age.addEventListener('change', save); hgt.addEventListener('change', save);
  return card(t('About you'), w ? t('Weight {kg} kg (last weigh-in)', { kg: f1(w) }) : t('Weigh in on Progress for the weight'),
    field(t('Sex'), sexSeg(() => sex, v => { sex = v; save(); })), h('div', { class: 'grid2' }, field(t('Age'), age), field(t('Height (cm)'), hgt)),
    h('p', { class: 'muted small' }, t('Used by every calculator below. Stays on this phone.')));
}
// Needs sex + age + height (+ weight): returns them, or shows what is missing
async function need(out, { sex = true, age = true, height = true, weight = true } = {}) { // only what this tool uses
  const p = prof(), a = ageOf(p), w = await lastWeight();
  const miss = [sex && !p.sex && t('sex'), age && !a && t('age'), height && !p.height && t('height'), weight && !w && t('a weigh-in')].filter(Boolean);
  if (miss.length) { out.replaceChildren(h('p', { class: 'warnline' }, t('Fill in {list} first (the "About you" card on Tools).', { list: miss.join(sep()) }))); return null; }
  return { sex: p.sex, age: a, height: p.height, kg: w };
}

/* ---------- Body fat: skinfolds ---------- */
// Jackson & Pollock 1978 (men) / Jackson, Pollock & Ward 1980 (women) body density, then Siri 1961: % = 495 / density − 450.
const SITES = {
  chest: ['Chest', 'Diagonal fold halfway between the front of the armpit and the nipple.'],
  abdomen: ['Belly', 'Up-and-down fold 2 cm to the side of the belly button.'],
  thigh: ['Thigh', 'Up-and-down fold on the front of the thigh, halfway between the hip crease and the kneecap.'],
  triceps: ['Back of the arm', 'Up-and-down fold on the back of the upper arm, halfway between shoulder and elbow.'],
  suprailiac: ['Above the hip bone', 'Diagonal fold just above the front of the hip bone.'],
  subscapular: ['Below the shoulder blade', 'Diagonal fold just below the tip of the shoulder blade.'],
  midaxillary: ['Side of the chest', 'Up-and-down fold on your side, in line with the armpit, at nipple height.'],
};
const SITES3 = { m: ['chest', 'abdomen', 'thigh'], f: ['triceps', 'suprailiac', 'thigh'] };
const SITES7 = ['chest', 'midaxillary', 'triceps', 'subscapular', 'abdomen', 'suprailiac', 'thigh'];
export function bodyFatPct(sex, age, sites, sum) {
  const S = sum;
  const bd = sites === 7
    ? (sex === 'm' ? 1.112 - 0.00043499 * S + 0.00000055 * S * S - 0.00028826 * age : 1.097 - 0.00046971 * S + 0.00000056 * S * S - 0.00012828 * age)
    : (sex === 'm' ? 1.10938 - 0.0008267 * S + 0.0000016 * S * S - 0.0002574 * age : 1.0994921 - 0.0009929 * S + 0.0000023 * S * S - 0.0001392 * age);
  return 495 / bd - 450;
}
// American Council on Exercise categories
const BF_BANDS = { m: [[6, 'Essential fat only'], [14, 'Athlete'], [18, 'Fit'], [25, 'Average'], [999, 'Above average (overweight)']], f: [[14, 'Essential fat only'], [21, 'Athlete'], [25, 'Fit'], [32, 'Average'], [999, 'Above average (overweight)']] };
async function bodyFatSheet() {
  sheet(t('Body fat (skinfold calipers)'), async b => {
    const out = res();
    let sites = 3;
    const box = h('div');
    add(b, h('p', { class: 'muted' }, t('Pinch the skin and the fat under it (not the muscle) with skinfold calipers, on the right side of the body, and read the millimetres after 1–2 seconds. Measure each spot twice and type the average. Best in the morning, before training.')),
      (() => { const seg = h('div', { class: 'seg' }); const d = () => seg.replaceChildren(...[[3, t('3 sites (quick)')], [7, t('7 sites (more exact)')]].map(([v, l]) => h('button', { class: sites === v ? 'on' : '', onclick: () => { sites = v; d(); draw(); } }, l))); d(); return seg; })(),
      box, out);
    const draw = async () => {
      const who = await need(out, { weight: false, height: false }); if (!who) return box.replaceChildren();
      const list = sites === 7 ? SITES7 : SITES3[who.sex];
      const inputs = list.map(k => numInput('', { 'aria-label': t(SITES[k][0]) + ' (mm)', placeholder: 'mm' }));
      const calc = async () => {
        const mm = inputs.map(i => n(i, 1, 80));
        if (mm.some(v => v == null)) return out.replaceChildren(h('p', { class: 'muted' }, t('Type all {n} measurements in mm (1–80).', { n: list.length })));
        const sum = mm.reduce((a, v) => a + v, 0), pct = bodyFatPct(who.sex, who.age, sites, sum), w = await lastWeight();
        // the formula is a curve made for normal folds: very small or very large sums give nonsense (below 2 %, or LESS fat for more mm)
        if (pct < 2 || sum > (sites === 7 ? 380 : 180)) return out.replaceChildren(h('p', { class: 'warnline' }, t('These folds give an impossible result. Measure again: pinch only skin + fat, and read the mm on the calipers.')));
        const fatKg = w ? w * pct / 100 : null;
        show(out, big(f1(pct), '%', t(bandOf(pct, BF_BANDS[who.sex]))),
          h('p', { class: 'muted small' }, t('Sum of folds {mm} mm · Jackson-Pollock {n}-site + Siri formula.', { mm: f1(sum), n: sites }) + (fatKg ? ' ' + t('About {fat} kg fat and {lean} kg lean mass.', { fat: f1(fatKg), lean: f1(w - fatKg) }) : '')),
          h('button', { class: 'btn primary block', onclick: async () => { await logBody({ kind: 'bodyfat', pct: Math.round(pct * 10) / 10, sites, mm }); toast(t('Saved: {pct} % body fat', { pct: f1(pct) })); refresh(); draw(); } }, t('Save to my history')));
      };
      inputs.forEach(i => i.addEventListener('input', () => calc()));
      box.replaceChildren(...list.map((k, i) => h('div', { class: 'site' }, field(t(SITES[k][0]) + ' (mm)', inputs[i], t(SITES[k][1])))));
      const hist = (await bodyLog()).filter(x => x.kind === 'bodyfat');
      out.replaceChildren(hist.length ? h('div', {}, h('p', { class: 'muted small' }, t('Your history: {list}', { list: hist.slice(-6).map(x => `${f1(x.pct)} % (${niceDate(x.date)})`).join(rtl() ? ' ← ' : ' → ') })), spark(hist.map(x => x.pct), { hgt: 48 })) : h('p', { class: 'muted small' }, t('Type the folds to see your body fat.')));
    };
    draw();
  }, { full: true });
}

/* ---------- FFMI ---------- */
async function ffmiSheet() {
  sheet(t('Lean mass + FFMI'), async b => {
    const out = res(), who0 = await need(out, { age: false });
    const bfLast = lastOf(await bodyLog(), 'bodyfat');
    const bfIn = numInput(bfLast ? String(bfLast.pct) : '', { 'aria-label': t('Body fat %'), placeholder: '%' });
    const calc = async () => {
      const who = await need(out, { age: false }); if (!who) return;
      const bf = n(bfIn, 3, 60); if (bf == null) return out.replaceChildren(h('p', { class: 'muted' }, t('Type your body fat % (measure it with the skinfold tool).')));
      const m = who.height / 100, lean = who.kg * (1 - bf / 100), ffmi = lean / (m * m), norm = ffmi + 6.1 * (1.8 - m);
      const sh = who.sex === 'f' ? 3 : 0;
      const band = bandOf(norm, [[18 - sh, 'Below average'], [20 - sh, 'Average'], [22 - sh, 'Above average'], [23 - sh, 'Excellent'], [25 - sh, 'Superior'], [999, 'Very rare without steroids']]);
      show(out, big(f1(norm), 'FFMI', t(band)),
        h('p', { class: 'muted small' }, t('Lean mass {lean} kg (everything except fat). FFMI = lean mass ÷ height², adjusted to 1.80 m so tall and short people compare fairly (raw {raw}). About 25 is the natural limit seen in studies of drug-free lifters (Kouri 1995).', { lean: f1(lean), raw: f1(ffmi) })));
    };
    bfIn.addEventListener('input', calc);
    add(b, h('p', { class: 'muted' }, t('Uses your last weigh-in, your height and your body fat %.')), field(t('Body fat %'), bfIn, bfLast ? t('From your skinfold measurement on {day}', { day: dayInText(bfLast.date) }) : null), out);
    if (who0) calc();
  });
}

/* ---------- Metabolism ---------- */
const ACT = [[1.2, 'Mostly sitting'], [1.375, 'Lightly active'], [1.55, 'Train 3–5 days a week'], [1.725, 'Train 6–7 days a week'], [1.9, 'Hard physical job + training']];
async function metabolismSheet() {
  sheet(t('Metabolism (BMR / TDEE)'), async b => {
    const out = res();
    let act = settings.profile && settings.profile.act || 1.55;
    const sel = h('select', { onchange: e => { act = num(e.target.value); saveSettings({ profile: { ...prof(), act } }); calc(); } }, ACT.map(([v, l]) => h('option', { value: v, selected: v === act }, t(l))));
    add(b, h('p', { class: 'muted' }, t('BMR = what your body burns lying still all day. TDEE = BMR × how active you are = what you burn on a normal day.')), field(t('Activity'), sel), out);
    const est = await estimateBurn().catch(() => null), bfLast = lastOf(await bodyLog(), 'bodyfat');
    const calc = async () => {
      const who = await need(out); if (!who) return;
      const { sex, age, height, kg } = who, m = sex === 'm';
      const rows = [
        ['Mifflin-St Jeor (1990)', 10 * kg + 6.25 * height - 5 * age + (m ? 5 : -161)],
        ['Harris-Benedict (revised 1984)', m ? 88.362 + 13.397 * kg + 4.799 * height - 5.677 * age : 447.593 + 9.247 * kg + 3.098 * height - 4.330 * age],
        bfLast ? ['Katch-McArdle (uses your body fat)', 370 + 21.6 * kg * (1 - bfLast.pct / 100)] : null,
      ].filter(Boolean);
      const avg = rows.reduce((a, r) => a + r[1], 0) / rows.length;
      show(out, big(fmt(Math.round(avg * act / 10) * 10), t('kcal a day'), t('TDEE: what you burn on a normal day')),
        ...rows.map(([name, v]) => h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', { class: 'nm' }, t('BMR · {name}', { name: t(name) }))), h('b', { class: 'num' }, t('{kcal} kcal', { kcal: fmt(Math.round(v)) })))),
        est && est.ready ? h('p', { class: 'note' }, t('Your coach MEASURED {burn} kcal a day from your food log and weight trend. When the two differ, trust the measured one: formulas are averages for people of your size.', { burn: fmt(est.burn) })) : h('p', { class: 'muted small' }, t('Tip: after about 3 weeks of logging, the coach on Progress measures your real burn — usually more exact than any formula.')),
        bfLast ? null : h('p', { class: 'muted small' }, t('Measure your body fat (skinfold tool) to add a third formula.')));
    };
    calc();
  });
}

/* ---------- 1-rep max ---------- */
const PCT = [[100, 1], [95, 2], [92.5, 3], [90, 4], [87.5, 5], [85, 6], [82.5, 7], [80, 8], [77.5, 9], [75, 10], [70, 12], [65, 15]];
const r25 = v => Math.round(v / 2.5) * 2.5;
// plate steps of 2.5 kg for barbell weights; light lifts (dumbbells, < 40 kg) in 0.5 kg steps (12 kg × 10 showed 15 at 100 %)
const step = (v, one) => (one < 40 ? Math.round(v * 2) / 2 : r25(v));
// estimated 1-rep max: average of Epley (w·(1 + r/30)) and Brzycki (w·36/(37 − r)); 1 rep = the weight itself
// oneRm moved to core.js in 0.20.2 (Progress uses it too)
async function bestLifts() {
  const ws = (await db.all('workouts')).filter(w => w.finished), best = new Map();
  for (const w of ws) for (const it of w.items) for (const s of it.sets) if (s.done) {
    const kg = num(s.w), r = num(s.r); if (!(kg > 0 && r > 0 && r <= 12)) continue;
    const e = oneRm(kg, r), cur = best.get(it.exId);
    if (!cur || e > cur.e) best.set(it.exId, { e, kg, r, date: w.date, exId: it.exId });
  }
  return [...best.values()].sort((a, b) => b.e - a.e);
}
const exName = id => { const e = data.exById.get(id); return e ? e.name : id; };
const exEn = id => { const e = data.exById.get(id); return e ? (e.nameEn || e.name) : ''; };
async function oneRmSheet() {
  sheet(t('1-rep max + % table'), async b => {
    const kgIn = numInput('', { 'aria-label': t('Weight (kg)'), placeholder: 'kg' }), rIn = numInput('', { inputMode: 'numeric', 'aria-label': t('Reps'), placeholder: t('reps') });
    const out = res();
    const calc = () => {
      const kg = n(kgIn, 1, 500), r0 = n(rIn, 1, 12), r = r0 != null && Number.isInteger(r0) ? r0 : null; // whole reps
      if (kg == null || r == null) return out.replaceChildren(h('p', { class: 'muted small' }, t('Type a weight and 1–12 reps you managed. Above 12 reps the formulas get unreliable.')));
      const one = oneRm(kg, r);
      show(out, big(f1(one), 'kg', t('Estimated 1-rep max (average of Epley and Brzycki)')),
        h('table', { class: 'pct' }, h('tr', {}, h('th', {}, '%'), h('th', {}, t('kg')), h('th', {}, t('about this many reps'))),
          PCT.map(([p, reps]) => h('tr', {}, h('td', { class: 'num' }, fmt(p, 1) + ' %'), h('td', { class: 'num' }, fmt(step(one * p / 100, one), 1)), h('td', { class: 'num' }, fmt(reps))))),
        h('p', { class: 'muted small' }, t('Weights rounded to 2.5 kg. Strength training: 80–90 % for 3–6 reps. Muscle growth: 65–80 % for 8–12 reps.')));
    };
    kgIn.addEventListener('input', calc); rIn.addEventListener('input', calc);
    const lifts = (await bestLifts()).slice(0, 6);
    add(b, h('div', { class: 'grid2' }, field(t('Weight (kg)'), kgIn), field(t('Reps'), rIn)), out,
      lifts.length ? h('div', {}, h('h3', {}, t('From your workouts')),
        lifts.map(l => h('button', { class: 'row tap', onclick: () => { kgIn.value = String(l.kg); rIn.value = String(l.r); calc(); out.scrollIntoView({ block: 'nearest' }); } },
          h('div', { class: 'grow' }, h('div', { class: 'nm' }, exName(l.exId)), h('div', { class: 'muted small' }, t('{kg} kg × {r} · {day}', { kg: f1(l.kg), r: l.r, day: niceDate(l.date) }))), h('b', { class: 'num' }, t('≈ {kg} kg', { kg: f1(l.e)  }))))) : null);
    calc();
  });
}

/* ---------- DOTS ---------- */
// DOTS (powerlifting, 2019): score = total × 500 / (a + b·bw + c·bw² + d·bw³ + e·bw⁴)
const DOTS = { m: [-307.75076, 24.0900756, -0.1918759221, 0.0007391293, -0.000001093], f: [-57.96288, 13.6175032, -0.1126655495, 0.0005158568, -0.0000010706] };
export const dots = (sex, bw, total) => { const [a, b, c, d, e] = DOTS[sex]; const x = Math.min(Math.max(bw, 40), sex === 'm' ? 210 : 150); return total * 500 / (a + b * x + c * x * x + d * x ** 3 + e * x ** 4); };
async function dotsSheet() {
  sheet(t('Strength score (DOTS)'), async b => {
    const out = res(), lifts = await bestLifts();
    // only the real competition lifts (a machine squat or a one-arm deadlift must not fill in)
    const pick = ids => { const l = lifts.find(x => ids.includes(x.exId)); return l ? String(Math.round(l.e * 2) / 2) : ''; };
    const sq = numInput(pick(['d:barbell-squat', 'x:Barbell_Squat', 'x:Barbell_Full_Squat', 'd:squat-to-bench-with-barbell', 'x:Barbell_Squat_To_A_Bench']), { 'aria-label': t('Squat 1RM (kg)') });
    const bp = numInput(pick(['d:bench-press', 'x:Barbell_Bench_Press_-_Medium_Grip', 'x:Bench_Press_-_Powerlifting']), { 'aria-label': t('Bench press 1RM (kg)') });
    const dl = numInput(pick(['d:barbell-dead-lifts', 'x:Barbell_Deadlift', 'x:Sumo_Deadlift']), { 'aria-label': t('Deadlift 1RM (kg)') });
    const calc = async () => {
      const who = await need(out, { age: false, height: false }); if (!who) return;
      const vals = [sq, bp, dl].map(i => n(i, 0, 600));
      if (vals.some(v => v == null) || !vals.some(v => v > 0)) return out.replaceChildren(h('p', { class: 'muted small' }, t('Type your best (or estimated) 1-rep max for each lift. Lifts you logged are filled in already.')));
      const total = vals.reduce((a, v) => a + v, 0), s = dots(who.sex, who.kg, total);
      const level = bandOf(s, [[200, 'Beginner'], [300, 'Novice'], [400, 'Intermediate'], [500, 'Advanced'], [9999, 'Elite']]);
      show(out, big(fmt(Math.round(s)), 'DOTS', t(level)),
        h('p', { class: 'muted small' }, t('Total {total} kg at {kg} kg body weight. DOTS makes lifters of different body weights comparable (used in powerlifting since 2019). Levels are a rough guide: about 300 is a solid gym lifter, 500+ is competition level.', { total: f1(total), kg: f1(who.kg) })));
    };
    [sq, bp, dl].forEach(i => i.addEventListener('input', calc));
    add(b, h('div', { class: 'grid3' }, field(t('Squat'), sq), field(t('Bench'), bp), field(t('Deadlift'), dl)), h('p', { class: 'muted small' }, t('kg, one rep')), out);
    calc();
  });
}

/* ---------- Heart rate + VO2max ---------- */
const ZONES = [[50, 60, 'Zone 1 · very light', 'warm-up, recovery'], [60, 70, 'Zone 2 · light', 'easy cardio, burns mostly fat'], [70, 80, 'Zone 3 · moderate', 'builds endurance'], [80, 90, 'Zone 4 · hard', 'faster pace, short intervals'], [90, 100, 'Zone 5 · maximum', 'sprints, seconds to a minute']];
async function heartSheet() {
  sheet(t('Heart-rate zones + fitness'), async b => {
    const p = prof(), restIn = numInput(p.rhr || '', { inputMode: 'numeric', placeholder: '60', 'aria-label': t('Resting pulse') });
    const distIn = numInput('', { inputMode: 'numeric', placeholder: 'm', 'aria-label': t('Distance in 12 minutes (m)') });
    const zones = res(), vo2 = res();
    let warned = ''; // warn once per typed value, not on every key in the distance box
    const calc = async () => {
      const who = await need(zones, { weight: false, height: false }); if (!who) return;
      if (restIn.value.trim() && n(restIn, 30, 120) == null && restIn.value !== warned && (warned = restIn.value)) toast(t('Resting pulse: a number from 30 to 120. Using 60 for now.'), 'warn');
      const rest = n(restIn, 30, 120) || 60, max = 208 - 0.7 * who.age, hrr = max - rest;
      if (n(restIn, 30, 120)) saveSettings({ profile: { ...prof(), rhr: n(restIn, 30, 120) } });
      zones.replaceChildren(h('p', { class: 'muted small' }, t('Max pulse ≈ {max} (Tanaka: 208 − 0.7 × age). Zones use your heart-rate reserve (Karvonen).', { max: fmt(Math.round(max)) })),
        ...ZONES.map(([lo, hi, name, what]) => h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', { class: 'nm' }, t(name)), h('div', { class: 'muted small' }, t(what))), h('b', { class: 'num' }, t('{lo}–{hi} bpm', { lo: Math.round(rest + hrr * lo / 100), hi: Math.round(rest + hrr * hi / 100) })))));
      const d = n(distIn, 1000, 5000);
      if (d == null) return vo2.replaceChildren(h('p', { class: 'muted small' }, t('Cooper test: after a warm-up, run as far as you can in 12 minutes (a track or a running app), then type the metres.')));
      const v = (d - 504.9) / 44.73, avg = who.sex === 'm' ? 45 - 0.35 * (who.age - 25) : 38 - 0.3 * (who.age - 25), r = v / avg;
      show(vo2, big(f1(v), 'VO2max', t(bandOf(r, [[0.85, 'Below average'], [0.95, 'A little below average'], [1.08, 'Average'], [1.2, 'Good'], [99, 'Excellent']]))),
        h('p', { class: 'muted small' }, t('ml oxygen per kg per minute — the best single number for fitness. Average for your age and sex is about {avg} (rough guide).', { avg: fmt(Math.round(avg)) })));
    };
    restIn.addEventListener('change', calc); distIn.addEventListener('input', calc);
    add(b, field(t('Resting pulse (beats a minute)'), restIn, t('Count your pulse for 60 seconds in the morning, before getting up.')), zones,
      h('h3', {}, t('Fitness (VO2max)')), field(t('Distance in 12 minutes (m)'), distIn), vo2);
    calc();
  });
}

/* ---------- Protein + water ---------- */
const PROT = { lose: [1.8, 2.2, 'Lose fat (keeps your muscle while you diet)'], keep: [1.4, 1.8, 'Stay the same'], build: [1.6, 2.2, 'Build muscle'] };
async function needsSheet() {
  sheet(t('Protein + water needs'), async b => {
    const out = res(), w = await lastWeight();
    const wNow = ((await bodyNow()) || {}).kg || w; // the water goal's own weight (average of the week), so the numbers match it
    let goal = prof().goal || 'lose';
    const mins = numInput(prof().trainMin ?? 60, { inputMode: 'numeric', 'aria-label': t('Training minutes on a training day') });
    const seg = h('div', { class: 'seg' });
    const draw = () => seg.replaceChildren(...Object.entries(PROT).map(([k]) => h('button', { class: goal === k ? 'on' : '', onclick: () => { goal = k; saveSettings({ profile: { ...prof(), goal } }); draw(); calc(); } }, t({ lose: 'Lose fat', keep: 'Stay the same', build: 'Build muscle' }[k]))));
    const calc = () => {
      if (!w) return out.replaceChildren(h('p', { class: 'warnline' }, t('Weigh in on Progress first.')));
      const [lo, hi] = PROT[goal], pg = Math.round(w * (lo + hi) / 2 / 5) * 5;
      // 0.28.0: drinks from your weight (the same as the water goal: EFSA, ~75 % of water comes from drinks) + the sweat of
      // a moderate gym session of that length (6 ml per kg an hour). Was 35 ml per kg + 0.5 L an hour (too much).
      const m = n(mins, 0, 300) ?? Math.min(300, Math.max(0, numK(mins.value) || 0));
      const base = Math.round(baseWaterMl(wNow) / 50) * 50, train = Math.round(activitySweat({ sport: 'gym', met: 3.5, minutes: m, kg: wNow }) / 50) * 50, ml = base + train;
      const water = (settings.habits || []).find(x => x.id === 'water') || { ml: 250, goal: 8 }, glasses = Math.max(1, Math.min(50, Math.round(baseWaterMl(wNow) / (water.ml || 250)))); // exactly as the goal
      out.replaceChildren(
        big(fmt(pg), t('g protein a day'), t('{lo}–{hi} g per kg body weight ({min}–{max} g) · ISSN position stand 2017', { lo: fmt(lo, 1), hi: fmt(hi, 1), min: fmt(Math.round(w * lo)), max: fmt(Math.round(w * hi)) })),
        settings.protein === pg ? h('p', { class: 'muted small' }, t('This is already your protein goal.')) : h('button', { class: 'btn primary block', onclick: async () => {
          const fat = settings.fat, left = settings.kcal - pg * 4 - fat * 9;
          if (left < 0) return toast(t('{g} g protein + your fat goal is more than your calorie goal. Lower the fat goal in Settings first.', { g: pg }), 'warn');
          const carbs = Math.round(left / 4);
          await saveSettings({ protein: pg, carbs }); toast(t('Protein goal set to {g} g (carbs adjusted, calories the same).', { g: pg })); calc(); refresh(); } }, t('Use {g} g as my protein goal', { g: pg })),
        big(t('{l} L', { l: fmt(base / 1000, 1) }), t('to drink on a rest day'), tn(glasses, 'about {n} glass of {ml} ml', 'about {n} glasses of {ml} ml', { ml: water.ml || 250 }) + ' · ' + t('from your weight; food gives about a quarter of your water on top')),
        train ? h('p', { class: 'muted small' }, t('On a training day of {m} min: about {l} L in all (+{x} L for sweat).', { m, l: fmt(ml / 1000, 1), x: fmt(train / 1000, 1) }) + ' '
          + (sweatWaterOn() ? t('Sport, gym and sauna you log add this by themselves.') : t('"More water on sweaty days" is off, so drink it without the app adding it.'))) : null,
        water.on && autoWater(water) ? h('p', { class: 'muted small' }, t('Your water goal already follows your weight.'))
          : h('button', { class: 'btn ghost block', onclick: async () => {
            const hs = allHabits().map(x => (x.id === 'water' ? { ...x, on: true, auto: true } : { ...x }));
            await saveSettings({ habits: hs, habitsSetUp: true }); toast(tn(glasses, 'Your water goal now follows your weight: {n} glass on a rest day.', 'Your water goal now follows your weight: {n} glasses on a rest day.')); calc(); refresh(); } }, t('Let my water goal follow my weight')));
    };
    mins.addEventListener('input', () => { const v = n(mins, 0, 300); if (v != null) saveSettings({ profile: { ...prof(), trainMin: v } }); calc(); }); // an empty or wrong box is not saved
    draw();
    add(b, field(t('Goal'), seg), field(t('Training minutes on a training day'), mins), out);
    calc();
  });
}

/* ---------- Waist-to-height ---------- */
async function waistSheet() {
  sheet(t('Waist-to-height check'), async b => {
    const out = res(), last = lastOf(await bodyLog(), 'waist');
    const wIn = numInput(last ? String(last.cm) : '', { 'aria-label': t('Waist (cm)'), placeholder: 'cm' });
    const calc = async () => {
      const who = await need(out, { weight: false, sex: false, age: false }); if (!who) return;
      const cm = n(wIn, 40, 200); if (cm == null) return out.replaceChildren(h('p', { class: 'muted small' }, t('Measure around your belly at the height of the belly button, standing relaxed, after breathing out.')));
      const r = Math.round(cm / who.height * 100) / 100, band = bandOf(r, [[0.4, 'Very slim'], [0.5, 'Healthy'], [0.6, 'Raised risk']].concat([[99, 'High risk']])); // band from the number shown
      const kg = await lastWeight(), bmi = kg ? Math.round(kg / (who.height / 100) ** 2 * 10) / 10 : null;
      const hist = (await bodyLog()).filter(x => x.kind === 'waist');
      show(out, big(fmt(r, 2), '', t(band)),
        h('p', { class: 'muted small' }, t('Rule of thumb: keep your waist under half your height ({half} cm). Waist fat says more about heart and diabetes risk than weight alone (NICE 2022).', { half: fmt(Math.round(who.height / 2)) })),
        bmi ? h('p', { class: 'muted small' }, t('BMI {bmi} ({band}). BMI cannot tell muscle from fat, so muscular people look "overweight".', { bmi: f1(bmi), band: t(bandOf(bmi, [[18.5, 'underweight'], [25, 'normal'], [30, 'overweight'], [999, 'obese']])) })) : null,
        h('button', { class: 'btn primary block', onclick: async () => { await logBody({ kind: 'waist', cm }); toast(t('Saved: waist {cm} cm', { cm: f1(cm) })); refresh(); calc(); } }, t('Save to my history')),
        hist.length > 1 ? h('div', {}, h('p', { class: 'muted small' }, t('Your history: {list}', { list: hist.slice(-6).map(x => `${f1(x.cm)} cm (${niceDate(x.date)})`).join(rtl() ? ' ← ' : ' → ') })), spark(hist.map(x => x.cm), { hgt: 48 })) : null);
    };
    wIn.addEventListener('input', calc);
    add(b, field(t('Waist (cm)'), wIn), out);
    calc();
  });
}

/* ---------- Recipe builder ---------- */
async function recipeSheet() {
  sheet(t('Recipe builder'), (b, close) => {
    const items = []; // { f, g }
    let saving = false; // a double tap must not save the recipe twice
    const name = h('input', { type: 'text', maxLength: 40, placeholder: t('e.g. My ghormeh sabzi'), 'aria-label': t('Recipe name') });
    const cooked = numInput('', { inputMode: 'numeric', placeholder: t('optional'), 'aria-label': t('Weight of the finished food (g)') });
    const list = h('div'), out = res();
    const totals = () => {
      const raw = items.reduce((a, x) => a + x.g, 0), keys = new Set(items.flatMap(x => Object.keys(x.f.n || {})));
      const tot = {};
      for (const k of keys) if (items.every(x => x.f.n && x.f.n[k] != null)) tot[k] = items.reduce((a, x) => a + x.f.n[k] * x.g / 100, 0); // missing in one ingredient = no data
      return { raw, tot };
    };
    let rmLock = 0;
    const draw = () => {
      list.replaceChildren(...items.map((x, i) => h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', { class: 'nm' }, foodName(x.f)), h('div', { class: 'muted small' }, t('{g} g · {kcal} kcal', { g: fmt(x.g), kcal: fmt(Math.round((x.f.n.kcal || 0) * x.g / 100)) }))),
        h('button', { class: 'round small', 'aria-label': t('Remove {name}', { name: foodName(x.f) }), onclick: () => { if (Date.now() < rmLock) return; rmLock = Date.now() + 400; items.splice(i, 1); draw(); } }, '✕')))); // a double tap must not remove the next row too
      const { raw, tot } = totals(), ck = n(cooked, 10, 50000) || raw;
      // 0.20.2: a typed finished weight that can't be used is said out loud (it was silently ignored)
      const badCk = String(cooked.value).trim() !== '' && !n(cooked, 10, 50000);
      if (!items.length) return out.replaceChildren(h('p', { class: 'muted small' }, t('Add every ingredient with its RAW weight (before cooking). Then weigh the finished pot without the pot: water that cooks away or soaks in changes the weight, and that is what makes the per-100-g numbers right.')));
      out.replaceChildren(h('div', { class: 'preview five' }, ...[['kcal', t('kcal')], ['protein', t('Protein')], ['carbs', t('Carbs')], ['fat', t('Fat')], ['fibre', t('Fibre')]].map(([k, l]) => h('div', {}, h('b', {}, tot[k] == null ? '–' : fmt(tot[k] / ck * 100, k === 'kcal' ? 0 : 1)), h('small', {}, l)))),
        ...(badCk ? [h('p', { class: 'warnline' }, t('The finished weight must be a number from 10 to 50,000 g. Until then the raw weight is used.'))] : []), // replaceChildren would print "null"
        h('p', { class: 'muted small' }, t('Per 100 g of the finished food. Whole recipe: {kcal} kcal, {g} g ({raw} g raw).', { kcal: fmt(Math.round(tot.kcal || 0)), g: fmt(ck), raw: fmt(raw) })),
        h('button', { class: 'btn primary block', onclick: async () => {
          if (saving) return;
          const nm = name.value.trim(); if (!nm) return toast(t('Give the recipe a name.'), 'warn');
          saving = true;
          const per100g = Object.fromEntries(Object.entries(tot).map(([k, v]) => [k, Math.round(v / ck * 100 * 100) / 100]));
          const icon = suggestIcon(nm) || '';
          const rec = { name: nm, brand: '', per100g, pack: Math.round(ck), barcode: '', icon, recipe: { items: items.map(x => ({ key: x.f.key, g: x.g })), cooked: Math.round(ck) } };
          rec.id = await db.put('customFoods', rec);
          const row = customFoodRow(rec); data.foods.push(row); data.foodByKey.set(row.key, row); // in Add food right away (no reload)
          close(); toast(t('Saved "{name}" to My foods. Log it by grams in Add food.', { name: nm })); refresh(); } }, t('Save as my own food')));
    };
    cooked.addEventListener('input', draw);
    add(b, field(t('Recipe name'), name), h('h3', {}, t('Ingredients (raw weight)')), list,
      h('button', { class: 'btn ghost block', onclick: () => pickIngredient((f, g) => { items.push({ f, g }); draw(); }) }, t('+ Add ingredient')),
      field(t('Weight of the finished food (g)'), cooked, t('Empty = the ingredients added up (fine for salads and smoothies).')), out);
    draw();
  }, { full: true });
}

