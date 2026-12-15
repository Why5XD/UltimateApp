// 💬 Coach chat (owner 0.19.0: "a coach that you can talk to ... like the coach we have right now, but just better").
// Claude Opus 5.5 with READ-ONLY tools over the user's own data (food log, weights, training, body measurements) and coaching
// skills. Answers in the app's language. The chat lives only while the sheet is open: closing it (or "New chat") forgets it.
import { h, add, db, fmt, num, today, addDays, settings, sumNutrients, workoutVolume } from './core.js';
import { sheet, toast } from './ui.js';
import { data, dataReady, entryName } from './data.js';
import { estimateBurn, coachSettings, fitLine } from './coach.js';
import { activityLabel, dayBonus } from './activity.js';
import { t, lang } from './i18n.js';
import { COACH_MODEL, hasAiKey, langRule, runLoop, aiErrorText, AnthropicCls, aiKeySheet, renderReply } from './ai.js';
import { COACH_SKILLS, skillList } from './ai-skills.js';

const SYSTEM = () => `You are the personal coach inside LifeStyle, a calorie, weight and gym tracking app. You coach one person: the user.
Be warm, direct and practical, like a good personal trainer who also knows nutrition.

How to work:
- Base everything on the user's real data. Before answering questions about their progress, food, weight or training, look it up
  with the tools (get_food_days, get_day_foods, get_weights, get_training, get_body). Do not guess numbers you can look up.
- Read the skills you need with read_skill ("safety" applies to every health question; "principles" for food and weight;
  "training" for the gym; "app" to point the user to the right screen).
- Give one clear answer and at most 2-3 concrete next steps. Use the user's own foods and numbers in your examples.
- ${langRule()}
- Format: short paragraphs, simple "- " lists and **bold** only. No tables, no headings. Usually under 150 words unless asked for more.
- You cannot change settings or log anything: tell the user where to tap instead.

Available skills:
${skillList(COACH_SKILLS)}`;

const range = { from: { type: 'string', description: 'First date, YYYY-MM-DD' }, to: { type: 'string', description: 'Last date, YYYY-MM-DD' } };
const TOOLS = [
  { name: 'read_skill', description: 'Read one of the coaching guides (skills) listed in the system prompt.', input_schema: { type: 'object', properties: { name: { type: 'string', enum: Object.keys(COACH_SKILLS) } }, required: ['name'] } },
  { name: 'get_food_days', description: 'Daily totals (kcal, protein, carbs, fat, fibre, number of foods, the day\'s calorie budget incl. earned exercise calories) for a date range (max 92 days).', input_schema: { type: 'object', properties: range, required: ['from', 'to'] } },
  { name: 'get_day_foods', description: 'Every food logged on one day, with meal, amount, kcal and protein.', input_schema: { type: 'object', properties: { date: { type: 'string', description: 'YYYY-MM-DD' } }, required: ['date'] } },
  { name: 'get_weights', description: 'Weigh-ins in a date range, plus the best-fit weekly trend.', input_schema: { type: 'object', properties: range, required: ['from', 'to'] } },
  { name: 'get_training', description: 'Finished gym workouts (exercises with best set and sets done) and activities (sport, minutes, kcal) in a date range (max 92 days).', input_schema: { type: 'object', properties: range, required: ['from', 'to'] } },
  { name: 'get_body', description: 'Profile (sex, age, height), body-fat and waist measurements from the Tools tab.', input_schema: { type: 'object', properties: {} } },
];

const okDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
function span(input) {
  let to = okDate(input.to) ? input.to : today(), from = okDate(input.from) ? input.from : addDays(to, -27);
  if (from > to) [from, to] = [to, from];
  if (from < addDays(to, -91)) from = addDays(to, -91);
  return [from, to];
}
const r1 = v => Math.round((v || 0) * 10) / 10;

async function tool(name, input) {
  await dataReady(); // 0.25.0: food + exercise names (loaded right after start)
  if (name === 'read_skill') return (COACH_SKILLS[input.name] || {}).text || { error: 'Unknown skill' };
  if (name === 'get_food_days') {
    const [from, to] = span(input), log = (await db.all('foodLog')).filter(e => e.date >= from && e.date <= to), out = [];
    for (let d = from; d <= to; d = addDays(d, 1)) {
      const day = log.filter(e => e.date === d); if (!day.length) { out.push({ date: d, logged: false }); continue; }
      const s = sumNutrients(day), bonus = ((await dayBonus(d).catch(() => null)) || {}).bonus || 0;
      out.push({ date: d, kcal: Math.round(s.kcal || 0), protein: r1(s.protein), carbs: r1(s.carbs), fat: r1(s.fat), fibre: r1(s.fibre), foods: day.length, budget: settings.kcal + (bonus || 0) });
    }
    return { goals: { kcal: settings.kcal, protein: settings.protein, carbs: settings.carbs, fat: settings.fat, fibre: settings.fibre }, days: out };
  }
  if (name === 'get_day_foods') {
    if (!okDate(input.date)) return { error: 'date must be YYYY-MM-DD' };
    const day = await db.by('foodLog', 'date', input.date);
    return day.map(e => { const s = sumNutrients([e]); return { meal: e.meal, food: entryName(e), amount: e.unit === 'portion' ? `${e.grams / 100} portion(s)` : e.unit === 'quick' ? 'quick add' : `${e.grams} g`, kcal: Math.round(s.kcal || 0), protein: r1(s.protein) }; });
  }
  if (name === 'get_weights') {
    const [from, to] = span(input), ws = (await db.all('weights')).filter(w => w.date >= from && w.date <= to).sort((a, b) => a.date.localeCompare(b.date));
    const fit = fitLine(ws, from, to);
    return { weighins: ws.map(w => ({ date: w.date, kg: w.kg })), trend_kg_per_week: fit ? Math.round(fit.perDay * 7 * 100) / 100 : null };
  }
  if (name === 'get_training') {
    const [from, to] = span(input);
    const ws = (await db.all('workouts')).filter(w => w.finished && w.date >= from && w.date <= to).sort((a, b) => a.date.localeCompare(b.date));
    const acts = (await db.all('activities')).filter(a => a.date >= from && a.date <= to);
    return {
      workouts: ws.map(w => ({ date: w.date, name: w.name, minutes: w.end && w.start ? Math.round((w.end - w.start) / 60000) : null, kg_lifted: Math.round(workoutVolume(w).volume),
        exercises: w.items.map(it => { const ex = data.exById.get(it.exId), done = it.sets.filter(s => s.done);
          const best = done.reduce((a, s) => (num(s.w) * (1 + num(s.r) / 30) > num(a.w) * (1 + num(a.r) / 30) ? s : a), done[0] || {});
          return { exercise: ex ? ex.name : it.name, sets_done: done.length, best_set: done.length ? `${num(best.w)} kg × ${best.r}` : null }; }) })),
      activities: acts.map(a => ({ date: a.date, activity: activityLabel(a), minutes: a.minutes, kcal: a.kcal })),
    };
  }
  if (name === 'get_body') {
    const p = settings.profile || {}, log = (await db.kv('bodyLog', [])) || [];
    return { profile: { sex: p.sex === 'f' ? 'female' : p.sex === 'm' ? 'male' : 'unknown', age: p.born ? new Date().getFullYear() - p.born : null, height_cm: p.height || null },
      bodyfat: log.filter(x => x.kind === 'bodyfat').map(x => ({ date: x.date, pct: x.pct })), waist: log.filter(x => x.kind === 'waist').map(x => ({ date: x.date, cm: x.cm })) };
  }
  return { error: 'Unknown tool' };
}

// A short snapshot sent with the first question, so simple questions need no lookups
async function snapshot() {
  const td = today(), log = await db.by('foodLog', 'date', td), s = sumNutrients(log);
  const ws = (await db.all('weights')).sort((a, b) => a.date.localeCompare(b.date)), last = ws[ws.length - 1];
  const fit = fitLine(ws, addDays(td, -27), td), c = coachSettings(), est = await estimateBurn().catch(() => ({}));
  const bonus = ((await dayBonus(td).catch(() => null)) || {}).bonus || 0;
  return [`Today is ${td} (${new Date().toLocaleDateString('en-GB', { weekday: 'long' })}). Current time ${new Date().toTimeString().slice(0, 5)}.`,
    `Daily goals: ${settings.kcal} kcal, protein ${settings.protein} g, carbs ${settings.carbs} g, fat ${settings.fat} g, fibre ${settings.fibre} g.`,
    `Eaten so far today: ${Math.round(s.kcal || 0)} kcal, protein ${r1(s.protein)} g, fibre ${r1(s.fibre)} g (${log.length} foods). Earned from exercise today: +${bonus || 0} kcal budget.`,
    last ? `Last weigh-in ${last.kg} kg on ${last.date}; 4-week trend ${fit ? Math.round(fit.perDay * 7 * 100) / 100 + ' kg/week' : 'not enough weigh-ins'}.` : 'No weigh-ins yet.',
    `Coach settings: pace ${c.pace} kg/week${c.goalKg ? `, goal weight ${c.goalKg} kg` : ''}. Measured burn: ${est.ready ? est.burn + ' kcal/day' : 'still learning'}.`].join('\n');
}

const STATUS = { read_skill: 'Reading my coaching notes…', get_food_days: 'Looking at your food log…', get_day_foods: 'Looking at your food log…', get_weights: 'Looking at your weight…', get_training: 'Looking at your training…', get_body: 'Looking at your measurements…' };
const STARTERS = ['How did my week go?', 'What should I eat for the rest of today?', 'Why is my weight not moving?', 'How can I get stronger?'];

export function coachChat() {
  if (!hasAiKey()) return aiKeySheet(() => coachChat());
  let ctl = new AbortController(), messages = [], busy = false;
  sheet(t('Coach'), (b, close) => {
    const log = h('div', { class: 'ai-log chat' }), status = h('p', { class: 'ai-status', hidden: true });
    const inp = h('textarea', { rows: 1, maxLength: 1000, placeholder: t('Ask your coach…'), 'aria-label': t('Message to your coach') });
    const sendBtn = h('button', { class: 'btn primary', onclick: () => send(inp.value) }, t('Send'));
    const say = (cls, text) => { const el = h('div', { class: 'ai-msg ' + cls, dir: 'auto' }); if (cls.includes('me')) el.textContent = text; else renderReply(el, text); log.append(el); el.scrollIntoView({ block: 'nearest' }); return el; };
    const setStatus = s => { status.textContent = s; status.hidden = !s; };
    const starters = h('div', { class: 'chips wrap' }, STARTERS.map(q => h('button', { class: 'chip', onclick: () => send(t(q)) }, t(q))));
    const reset = () => { ctl.abort(); ctl = new AbortController(); messages = []; busy = false; log.replaceChildren(intro()); starters.hidden = false; setStatus(''); sendBtn.disabled = false; };
    const intro = () => h('div', { class: 'ai-msg ai' }, h('p', {}, t('Hi! Ask me anything about your food, weight or training. I can look at everything you have logged in the app.')));

    async function send(text) {
      text = String(text || '').trim(); if (!text || busy) return;
      busy = true; sendBtn.disabled = true; inp.value = ''; starters.hidden = true;
      say('me', text);
      const conv = messages, signal = ctl.signal; // "New chat" during this turn gives a NEW list: this turn only touches its own
      const before = conv.length;
      conv.push({ role: 'user', content: conv.length ? text : `[App data snapshot]\n${await snapshot()}\n\n[The user asks]\n${text}` });
      if (conv !== messages) return;
      setStatus(t('Thinking…'));
      let bubble = null, acc = '', timer = 0;
      const flush = () => { timer = 0; if (bubble) { renderReply(bubble, acc); bubble.scrollIntoView({ block: 'nearest' }); } };
      try {
        await runLoop({ model: COACH_MODEL, system: SYSTEM(), tools: TOOLS, messages: conv, run: tool, signal, effort: 'medium', fallbacks: true,
          onStatus: n => { if (conv === messages) setStatus(t(STATUS[n] || 'Thinking…')); },
          onText: d => { if (conv !== messages) return; setStatus(''); if (!bubble) bubble = say('ai', ''); acc += d; if (!timer) timer = setTimeout(flush, 60); } });
        clearTimeout(timer); flush();
        if (conv !== messages) return;
        if (!bubble) say('ai', t('(no answer)'));
      } catch (err) {
        clearTimeout(timer);
        conv.length = before; // a failed turn is taken out again, so the chat can continue
        if (conv !== messages) return; // the chat was reset meanwhile: say nothing in the new one
        flush();
        const txt = aiErrorText(err, AnthropicCls());
        if (txt) say('ai err', txt);
      } finally { if (conv === messages) { setStatus(''); busy = false; sendBtn.disabled = false; } }
    }
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(inp.value); } });
    inp.addEventListener('input', () => { inp.style.height = 'auto'; inp.style.height = Math.min(140, inp.scrollHeight) + 'px'; });
    log.append(intro());
    add(b, log, status, starters, h('div', { class: 'row gap chat-input' }, inp, sendBtn),
      h('div', { class: 'row gap' }, h('button', { class: 'link small', onclick: reset }, t('New chat')),
        h('span', { class: 'muted small grow' }, t('Uses your API credit. The chat is forgotten when you close it.'))));
  }, { full: true, onClose: () => { ctl.abort(); messages = []; } }); // memory wiped
}
