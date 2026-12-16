// "Import a program" (0.24.0, owner: "I give you the list which says push and then 2 dots ... and it imports it for me into a
// built-in program" + "you can edit it with the right one if it is the wrong exercise"). Paste text (read offline by js/program.js
// + js/program-words.js) or let the AI read text / a photo (js/ai-program.js, owner's own key). Then a CHECK screen: every day
// and every exercise line can be changed (other versions → search all → own exercise), removed or added; sets & reps editable.
// Nothing is saved before "Save". Changes of an exercise are remembered (kv `programWords` {normName(written): exId}) and used
// first at the next import.
import { h, add, db } from './core.js';
import { data } from './data.js';
import { sheet, field, toast, confirmBox } from './ui.js';
import { refresh } from './app.js';
import { t, tn, lang } from './i18n.js';
import { parseProgram, restFromNote, noteWithoutRest } from './program.js';
import { matchExercise, normName } from './program-words.js';
import { forgetRest, thumb, planText, planSheet, versionPicker, pickExercise, customExSheet, exerciseSheet, withItems } from './view-train.js';

// example in the text box (placeholder), in the app's language
const SAMPLE = {
  en: 'Push:\nBench press 3x8\nIncline dumbbell press 3x10-12\nV-bar pushdown 3 sets\n\nPull:\nLat pulldown 4x10\nCable row 3x12',
  da: 'Push:\nBænkpres 3x8\nSkråbænkpres med håndvægte 3x10-12\nTriceps pushdown med V-stang 3 sæt\n\nPull:\nLat pulldown 4x10\nRoning i kabel 3x12',
  fa: 'روز اول: سینه\nپرس سینه هالتر ۳×۸\nپرس بالا سینه دمبل ۳×۱۰-۱۲\nپشت بازو سیم‌کش طناب ۳ ست\n\nروز دوم: پشت\nزیربغل سیم‌کش ۴×۱۰\nقایقی سیم‌کش ۳×۱۲',
};
const MAX_ROUTINES = 14;

// parsed / AI item → { written, id, score, remembered, plan }
const planOf = it => {
  const rest = restFromNote(it.note), p = { sets: it.sets ?? null, reps: it.reps ?? null, top: it.top ?? null, per: it.per && it.per.length ? it.per : null, kg: it.kg ?? null,
    note: rest ? noteWithoutRest(it.note) : it.note || '', ...(rest ? { rest } : {}) }; // 0.25.0: "rest 90 s" sets the exercise's rest timer
  if (p.per && !p.sets) p.sets = p.per.length;
  return p.sets == null && p.reps == null && !p.note && p.kg == null && !p.rest ? null : p;
};

export async function readOffline(text) {
  const mem = await db.kv('programWords', {});
  return parseProgram(text).map(d => ({ name: d.name, items: d.items.filter(it => !it.warm).map(it => lineOf(it.name, null, planOf(it), mem)) })).filter(d => d.items.length);
}
// AI result → same shape (its ids are checked; memory still wins: the user corrected that exact name before)
export async function fromAi(days) {
  const mem = await db.kv('programWords', {});
  return days.map(d => ({ name: d.name, items: d.items.map(it => lineOf(it.name, it.id, planOf(it), mem)) })).filter(d => d.items.length);
}
function lineOf(written, aiId, plan, mem) {
  const key = normName(written), rem = mem[key];
  if (rem && data.exById.has(rem) && !data.exById.get(rem).hidden) return { written, id: rem, score: 1, remembered: true, plan };
  if (aiId) { const e = data.exById.get(aiId); if (e) return { written, id: e.hidden && e.twin ? e.twin : e.id, score: 0.9, plan }; }
  const m = matchExercise(written, data.exercises, { families: data.versions });
  return { written, id: m ? m.id : null, score: m ? m.score : 0, plan };
}

/* ---------- step 1: paste text or a photo ---------- */
export function importSheet(text0 = '') {
  sheet(t('Import a program'), (b, close) => {
    const ta = h('textarea', { rows: 10, placeholder: SAMPLE[lang()] || SAMPLE.en, 'aria-label': t('Your program'), spellcheck: false, class: 'prog-text' });
    ta.value = text0;
    let busy = false;
    const read = async () => {
      if (busy) return;
      const txt = ta.value.trim();
      if (!txt) return toast(t('Paste or type your program first.'), 'warn');
      busy = true;
      try {
        const days = await readOffline(txt);
        if (!days.length) return toast(t('No exercises found. Write one exercise per line, like "Bench press 3x8".'), 'warn');
        close(); setTimeout(() => checkSheet(days, txt), 60);
      } finally { busy = false; }
    };
    const viaAi = async ({ image = null } = {}) => {
      const { hasAiKey, aiKeySheet } = await import('./ai.js');
      if (!hasAiKey()) return aiKeySheet(() => {});
      if (!image && !ta.value.trim()) return toast(t('Paste or type your program first.'), 'warn');
      aiRun({ text: image ? '' : ta.value, image, close });
    };
    const gallery = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async e => {
      const f = e.target.files && e.target.files[0]; e.target.value = '';
      if (!f) return;
      const { fileToJpeg } = await import('./ai-food.js');
      let jpg; try { jpg = await fileToJpeg(f, 1600); } catch { return toast(t('This photo could not be opened. Try another one.'), 'warn'); }
      viaAi({ image: jpg.b64 });
    } });
    add(b, h('p', { class: 'muted' }, t('Paste your program: a day name with a colon (like "Push:"), then one exercise per line with its sets and reps ("Bench press 3x8", "Lat pulldown 3 sets").')),
      ta,
      h('button', { class: 'btn primary block', onclick: read }, t('Read it')),
      h('div', { class: 'row gap wrap' },
        h('button', { class: 'btn ghost grow', onclick: () => viaAi() }, t('🤖 Read with AI')),
        h('button', { class: 'btn ghost grow', onclick: () => gallery.click() }, t('📷 Photo of a program'))),
      gallery,
      h('p', { class: 'muted small' }, t('"Read it" works offline. The AI reads messy programs, other languages and photos (screenshots, paper) better; it uses your API key (about 1-3 cents). You check every exercise before anything is saved.')));
  }, { full: true });
}

// AI reading with a status sheet (Stop = cancel)
function aiRun({ text, image, close: closeInput }) {
  const ctl = new AbortController();
  let closeWait = () => {};
  sheet(t('Reading your program…'), (b, c) => {
    closeWait = c;
    add(b, h('p', { class: 'muted', id: 'prog-status' }, t('The AI is reading your program and looking up each exercise. This takes 10-40 seconds.')),
      h('button', { class: 'btn ghost block', onclick: () => { ctl.abort(); c(); } }, t('Stop')));
  }, { onClose: () => ctl.abort() });
  (async () => {
    const [{ aiReadProgram }, ai] = await Promise.all([import('./ai-program.js'), import('./ai.js')]);
    try {
      const res = await aiReadProgram({ text, image, signal: ctl.signal, onStatus: n => {
        const el = document.getElementById('prog-status');
        if (el && n === 'search_exercises') el.textContent = t('Looking up the exercises…');
      } });
      if (ctl.signal.aborted) return;
      closeWait();
      if (!res.days.length) return toast(res.said ? res.said.slice(0, 200) : t('The AI found no gym program here.'), 'warn');
      closeInput();
      const days = await fromAi(res.days);
      setTimeout(() => checkSheet(days, text, { ai: true }), 60);
    } catch (err) {
      if (ctl.signal.aborted) return;
      closeWait();
      const msg = ai.aiErrorText(err, ai.AnthropicCls());
      if (msg) toast(msg, 'warn');
    }
  })();
}

/* ---------- step 2: check every day and exercise ---------- */
export function checkSheet(days, text = '', { ai = false } = {}) {
  const st = days.map((d, i) => ({ name: (d.name || '').replace(/:$/, '').trim() || t('Day {n}', { n: i + 1 }), items: d.items.map(x => ({ ...x })) }));
  sheet(t('Check your program'), (b, close) => {
    const body = h('div');
    const unsure = x => !x.id || (!x.remembered && !x.changed && x.score < 0.6);
    const change = (x, done) => {
      const set = ex => { x.id = ex.id; x.changed = true; x.score = 1; done(); };
      if (x.id && data.exById.get(x.id)) versionPicker(x.id, set, null, { title: t('Change exercise') });
      else pickExercise(set, { query: x.written });
    };
    const draw = () => {
      const bad = st.reduce((a, d) => a + d.items.filter(x => !x.id).length, 0);
      body.replaceChildren(...[ // .filter: a null child became the text "null" (0.26.1 review)
        h('p', { class: 'muted' }, ai ? t('The AI read {n}. Check every exercise: tap "Change" when it is the wrong one.', { n: tn(st.length, '{n} day', '{n} days') })
          : t('Found {n}. Check every exercise: tap "Change" when it is the wrong one.', { n: tn(st.length, '{n} day', '{n} days') })),
        ...st.map((d, di) => {
          const nm = h('input', { type: 'text', value: d.name, maxLength: 40, 'aria-label': t('Routine name'), oninput: e => { d.name = e.target.value; } });
          return h('section', { class: 'card prog-day' },
            h('div', { class: 'row gap' }, h('div', { class: 'grow' }, field(t('Routine name'), nm)),
              h('button', { class: 'round small', 'aria-label': t('Leave out {name}', { name: d.name }), onclick: () => { st.splice(di, 1); draw(); } }, '✕')),
            d.items.map((x, i) => {
              const ex = x.id ? data.exById.get(x.id) : null, warn = unsure(x);
              return h('div', { class: 'prog-line' + (warn ? ' warn' : '') },
                h('div', { class: 'row' },
                  ex ? h('button', { class: 'thumb-btn', 'aria-label': t('How to do {name}', { name: ex.name }), onclick: () => exerciseSheet(ex) }, thumb(ex)) : h('span', { class: 'thumb q' }, '?'),
                  h('div', { class: 'grow' },
                    h('div', { class: 'nm' }, ex ? ex.name : t('Not found')),
                    h('div', { class: 'muted small' }, t('You wrote: {text}', { text: '⁨' + x.written + '⁩' })),
                    warn && ex ? h('div', { class: 'small warn-txt' }, t('Not sure: check this one')) : null,
                    x.remembered ? h('div', { class: 'small muted' }, t('Your earlier choice')) : null),
                  h('button', { class: 'round small', 'aria-label': t('Remove {name}', { name: x.written }), onclick: () => { d.items.splice(i, 1); if (!d.items.length) st.splice(di, 1); draw(); } }, '✕')),
                h('div', { class: 'row gap wrap' },
                  h('button', { class: 'link', onclick: () => planSheet(x.plan, p => { x.plan = p; draw(); }) }, x.plan && planText(x.plan) ? planText(x.plan) : t('Sets & reps: from last time')),
                  h('button', { class: 'btn soft small', onclick: () => change(x, draw) }, t('Change')),
                  ex ? null : h('button', { class: 'btn small ghost', onclick: () => customExSheet(x.written, e => { x.id = e.id; x.changed = true; x.score = 1; draw(); }) }, t('+ Create as my own exercise'))));
            }),
            h('button', { class: 'btn ghost block', onclick: () => pickExercise(e => { d.items.push({ written: e.name, id: e.id, score: 1, plan: null, added: true }); draw(); }) }, t('+ Add exercise')));
        }),
        bad ? h('p', { class: 'warn-txt' }, tn(bad, '{n} exercise was not found: tap "Change" to pick it, or ✕ to leave it out.', '{n} exercises were not found: tap "Change" to pick them, or ✕ to leave them out.')) : null,
        st.length ? h('button', { class: 'btn primary block', onclick: () => save(close) }, tn(st.length, 'Save {n} routine', 'Save {n} routines')) : h('p', { class: 'muted' }, t('Nothing left to save.')),
        h('button', { class: 'btn ghost block', onclick: () => { close(); setTimeout(() => importSheet(text), 60); } }, t('‹ Back to the text'))].filter(Boolean));
    };
    let saving = false;
    const save = async closeIt => {
      if (saving) return;
      if (st.some(d => d.items.some(x => !x.id))) return toast(t('Some exercises were not found yet: tap "Change" or remove them with ✕.'), 'warn');
      if (st.some(d => !d.name.trim())) return toast(t('Give every routine a name.'), 'warn');
      if (st.length > MAX_ROUTINES) return toast(t('That is more than {n} routines. Leave out some days with ✕.', { n: MAX_ROUTINES }), 'warn');
      saving = true;
      try {
        const have = await db.all('routines');
        const clash = st.filter(d => have.some(r => r.name.trim().toLowerCase() === d.name.trim().toLowerCase()));
        let replace = false;
        if (clash.length) replace = await confirmBox(tn(clash.length, 'You already have a routine called {names}. Replace it with the imported one? (Cancel keeps both.)', 'You already have routines called {names}. Replace them with the imported ones? (Cancel keeps both.)', { names: clash.map(d => `"${d.name.trim()}"`).join(', ') }), t('Replace'), 'primary');
        for (const d of st) {
          const old = replace && have.find(r => r.name.trim().toLowerCase() === d.name.trim().toLowerCase());
          const rec = withItems(old ? { id: old.id, name: d.name.trim() } : { name: d.name.trim() }, d.items.map(x => ({ exId: x.id, plan: x.plan })));
          await db.put('routines', rec);
          for (const x of d.items) if (x.plan && x.plan.rest) await forgetRest(x.id); // the program's rest wins over the one kept from the timer
        }
        // remember corrections for the next import
        const mem = await db.kv('programWords', {});
        let n = 0;
        for (const d of st) for (const x of d.items) if (x.changed && !x.added && x.written) { mem[normName(x.written)] = x.id; n++; }
        if (n) { const keys = Object.keys(mem); for (const k of keys.slice(0, Math.max(0, keys.length - 500))) delete mem[k]; await db.setKv('programWords', mem); }
        closeIt();
        toast(tn(st.length, 'Saved {n} routine. Start it on Train.', 'Saved {n} routines. Start them on Train.'));
        refresh();
      } finally { saving = false; }
    };
    draw();
    add(b, body);
  }, { full: true });
}
