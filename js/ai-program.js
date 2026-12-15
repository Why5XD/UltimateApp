// 🤖 Read a gym program with the AI (0.24.0, owner: "either the coach AI or you make your own AI, where I give you the list
// which says push and then 2 dots ... and it imports it for me into a built-in program"). Uses the owner's own API key.
// Input: pasted text and/or a photo of a program (a screenshot, a sheet of paper, a coach's PDF). Claude Sonnet reads it, looks
// up every exercise in the app's own list (search_exercises) and proposes days with sets / reps (propose_program). The answer
// goes to the same check screen as the offline reader (js/program.js): the user sees every match and can change it before saving.
import { data, searchExercises } from './data.js';
import { FOOD_MODEL, langRule, runLoop, Stop } from './ai.js';
import { matchExercise } from './program-words.js';

const SYSTEM = () => `You are the program-import helper inside LifeStyle, a calorie and gym tracker app.
The user gives you a gym program (pasted text and/or a photo of one). Turn it into the app's routines: one routine per training
day, each with its exercises in order and the planned sets and reps.

How to work:
1. Read the program. Day headings look like "Push:", "Day 1 - Upper", "Mandag: Ben", "PAS A", «روز اول: سینه و جلو بازو».
   A program without day headings is ONE day. Ignore titles, warm-up advice and notes that are not exercises.
2. For every exercise, call search_exercises with the name as written AND, if that finds nothing good, with plain English gym
   words (e.g. «زیربغل سیم‌کش» → "lat pulldown", "bænkpres med håndvægte" → "dumbbell bench press"). Pick the version the
   program names: attachment (rope / V-bar / straight bar / EZ bar), grip (wide / close / underhand / neutral), equipment
   (barbell / dumbbell / cable / machine / smith), angle (incline / decline), one arm. A bare name means the usual version
   (bench press = barbell flat bench press, squat = barbell back squat, pushdown = straight-bar cable pushdown).
   Use only ids that search_exercises returned. If nothing fits, use id null and keep the name as written.
3. Numbers: "3x8" = 3 sets of 8 reps; "3x8-12" = reps 8, top 12; "3 sets" alone = sets 3, reps null; "5x5 @ 60kg" = kg 60;
   pounds → kg (× 0.4536); "AMRAP" / "max" / "to failure" = reps "AMRAP"; holds = reps "30 s"; cardio = reps "10 min";
   pyramids "12-10-8-6" = sets 4, per [12,10,8,6]; ranges written big-first in Persian ("15-8") = 8-15; set ranges "3-4 sets"
   = sets 3 + a note. Warm-up sets are left out (say "warm-up sets" in the note). Persian / Arabic digits are normal digits.
   A global line like "all exercises 3 sets of 12-15" applies to every exercise without its own numbers.
4. Keep extra advice short in "note" (RPE, RIR, tempo, drop set, superset with X, each side). Keep it in the user's language.
   Rest between sets goes in rest_s (seconds; "rest 2 min" = 120, a range like 60-90 s = the longer end), also when it is said once for the whole program.
5. Call propose_program once with everything. If something is unclear, still propose your best reading: the user checks every
   line on the next screen.

Rules:
- ${langRule()}
- If the text/photo is not a gym program, say so in one short sentence and stop (no tools).
- Write no other text: the user only sees the proposal.`;

const ITEM = {
  type: 'object',
  properties: {
    written: { type: 'string', description: 'the exercise as written in the program' },
    id: { type: ['string', 'null'], description: 'exercise id from search_exercises, or null' },
    sets: { type: ['integer', 'null'] },
    reps: { type: ['integer', 'string', 'null'], description: 'low end of the reps, or "AMRAP", "30 s", "10 min"' },
    top: { type: ['integer', 'null'], description: 'high end of a rep range' },
    per: { type: 'array', items: { type: 'integer' }, description: 'pyramid: reps of each set' },
    kg: { type: ['number', 'null'] },
    note: { type: 'string' },
    rest_s: { type: ['integer', 'null'], description: 'rest between sets in seconds' },
  },
  required: ['written', 'id', 'sets', 'reps'],
};
const TOOLS = [
  { name: 'search_exercises', description: "Search the app's exercise list. Returns up to 8 exercises with id, name, equipment, muscles and the family/version it belongs to.",
    input_schema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] } },
  { name: 'propose_program', description: 'Propose the routines (one per training day) for the user to check and save.',
    input_schema: { type: 'object', properties: { days: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, items: { type: 'array', items: ITEM } }, required: ['name', 'items'] } } }, required: ['days'] } },
];

let famOf = null; // exercise id → { family name, version label }
function versionInfo(id) {
  if (!famOf) { famOf = new Map(); for (const f of data.versions || []) for (const m of f.members) famOf.set(m.id, { family: f.name, version: m.v }); }
  return famOf.get(id) || null;
}
export function exerciseSearchTool(query) {
  const q = String(query || '').slice(0, 80);
  const seen = new Set(), out = [];
  const pushEx = e => { if (!e || e.hidden || seen.has(e.id) || out.length >= 8) return; seen.add(e.id); const v = versionInfo(e.id);
    out.push({ id: e.id, name: e.nameEn || e.name, ...(e.nameEn && e.nameEn !== e.name ? { shown_as: e.name } : {}), equipment: e.equipment, muscles: e.primary, ...(v ? { family: v.family, version: v.version } : {}) }); };
  const m = matchExercise(q, data.exercises, { families: data.versions || [] });
  if (m) { pushEx(data.exById.get(m.id)); for (const a of m.alts || []) pushEx(data.exById.get(a)); }
  for (const e of searchExercises(q, 'All', 'All', 8)) pushEx(e);
  return out.length ? { results: out } : { results: [], hint: 'Nothing found. Try plain English gym words (e.g. "cable row", "leg curl").' };
}

// → { days: [{ name, items: [{ name, id, sets, reps, top, per, kg, note }] }] } or throws (aiErrorText shows it)
export async function aiReadProgram({ text = '', image = null, signal, onStatus } = {}) {
  const content = [];
  if (image) content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } });
  content.push({ type: 'text', text: text.trim() ? `The program:\n${text.trim().slice(0, 12000)}` : 'The program is on the photo.' });
  const messages = [{ role: 'user', content }];
  let result = null;
  const run = async (name, input) => {
    if (name === 'search_exercises') return exerciseSearchTool(input.query);
    if (name === 'propose_program') {
      const days = (input.days || []).map(d => ({
        name: String(d.name || '').slice(0, 40),
        items: (d.items || []).map(it => ({
          name: String(it.written || '').slice(0, 60), id: it.id && data.exById.has(it.id) ? it.id : null,
          sets: Number.isInteger(it.sets) && it.sets > 0 && it.sets <= 20 ? it.sets : null,
          reps: typeof it.reps === 'number' ? (it.reps > 0 && it.reps <= 100 ? Math.round(it.reps) : null) : it.reps ? String(it.reps).slice(0, 12) : null,
          top: Number.isInteger(it.top) && it.top > 0 && it.top <= 100 ? it.top : null,
          per: Array.isArray(it.per) && it.per.length && it.per.every(n => Number.isInteger(n) && n > 0 && n <= 100) ? it.per.slice(0, 20) : null,
          kg: typeof it.kg === 'number' && it.kg > 0 && it.kg <= 500 ? it.kg : null,
          note: [String(it.note || '').slice(0, 120), Number.isInteger(it.rest_s) && it.rest_s >= 10 && it.rest_s <= 900 ? `rest ${it.rest_s} s` : ''].filter(Boolean).join('; '), // read by restFromNote
        })).filter(it => it.name || it.id),
      })).filter(d => d.items.length);
      if (!days.length) return { error: 'No exercises in the proposal.' };
      result = { days };
      throw new Stop();
    }
    return { error: 'unknown tool' };
  };
  try {
    const { msg } = await runLoop({ model: FOOD_MODEL, system: SYSTEM(), tools: TOOLS, messages, run, signal, effort: 'low', onStatus });
    const said = (msg.content.find(b => b.type === 'text') || {}).text || '';
    return { days: [], said };
  } catch (e) {
    if (e instanceof Stop && result) return result;
    throw e;
  }
}
