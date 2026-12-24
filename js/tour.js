// Quick tour for new users (0.29.0, owner: "a small tutorial on everything on how this app works for new users ... show them
// how everything is useful ... only when you download it and open it for the first time").
// "Picture cards" (picked by 3 judges out of 3 built designs): ONE full sheet with 9 cards. Each card has a small example made
// of the app's OWN pieces with sample numbers (the calories ring, food rows with their pixel icons, the Now card, the burn
// card, the weight card, the water tiles), a title, one or two plain sentences and "Find it: [tab icon] Food › + Add food".
// - Nothing floats over the page: it is a normal bottom sheet. The pictures are inert (a tap only says "Just an example").
// - Android Back goes to the card before (on the first card it closes the tour); a tap on the dark background does nothing,
//   so a stray tap never skips it; Skip in the sheet's head is one tap.
// - Saves nothing of the user's except settings.tourSeen, the language (card 1, reloads) and the style (last card): the
//   user's own choices, the same as in Settings. The card number is kept in sessionStorage 'lifestyle.tour' {at, replay},
//   so the language reload comes back on the same card.
// - Shown by app.js boot() only when settings.onboarded is false and tourSeen is not set (a phone that never got past the
//   Welcome), before the goals; existing users have onboarded: true and never see it. Settings → About replays it.
import { h, fmt, today, addDays, niceDate, settings, saveSettings } from './core.js';
import { data, dataReady, foodName, foodIconUrl, portionLabel } from './data.js';
import { sheet, ring, bar, spark } from './ui.js';
import { t, tn, rtl, LANGS } from './i18n.js';
import { TABS, applyTheme, refresh } from './app.js';
import { thumb } from './view-train.js';
import { loadHabitIcons, habitIconUrl } from './habits.js';
import { loadSportIcons, sportIcon, activityLabel } from './activity.js';

const KEY = 'lifestyle.tour';
export const tourStep = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch { return null; } };
let looked = false; // a style / light-dark button on the last card was used (the replay then redraws Settings)
const keep = v => { try { if (v) sessionStorage.setItem(KEY, JSON.stringify(v)); else sessionStorage.removeItem(KEY); } catch {} };
const still = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
const svg = paths => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const GEAR = '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h0a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v0a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>';
const tabIcon = id => (id === 'settings' ? GEAR : (TABS.find(x => x.id === id) || {}).icon || '');
const tabName = id => (id === 'settings' ? t('Settings') : t((TABS.find(x => x.id === id) || {}).label || ''));

/* ---------- the example pictures (sample numbers, never the user's; drawn fresh each time a card is shown) ---------- */
// live.every(fn, ms) / live.once(fn): small movements while the card is on screen (none under "reduce motion")
const px = f => { const u = f && foodIconUrl(f); return u ? h('img', { class: 'px', src: u, alt: '' }) : h('span', { class: 'px ph' }); };

// how the app is laid out: the real tab icons + the gear, one line each
function picMap() {
  const row = (id, line) => h('div', { class: 'tp-maprow' }, h('span', { class: 'tp-mapic', html: svg(tabIcon(id)) }),
    h('div', { class: 'grow' }, h('b', {}, tabName(id)), h('div', { class: 'muted' }, line)));
  return h('div', { class: 'tp-map' },
    row('progress', t('Your weight, your week and your strongest lifts. The app opens here.')),
    row('food', t('What you eat today, and how much is left.')),
    row('train', t('Routines, workouts and sports.')),
    row('tools', t('Calculators for body, gym and food.')),
    row('settings', t('The gear at the top of every screen: style, language, goals and backup.')));
}

function picRing(live) {
  const goal = 2200, earned = 140, eaten = 920, left = goal + earned - eaten; // 1,420 left
  const r = ring(0, fmt(left), t('kcal left'));
  const val = r.querySelector('.val'), c = 2 * Math.PI * 50;
  live.once(() => val && val.setAttribute('stroke-dasharray', `${(eaten / (goal + earned) * c).toFixed(1)} ${c.toFixed(1)}`)); // fills like on Food
  return h('section', { class: 'card summary-card tp-card' },
    h('div', { class: 'summary' }, r,
      h('div', { class: 'grow macros' }, [['Protein', 62, 130, 'p'], ['Carbs', 104, 250, 'c'], ['Fat', 31, 70, 'f'], ['Fibre', 12, 30, 'fb']].map(([label, n, g, cls]) => [
        h('div', { class: 'mr' }, h('span', {}, t(label)), h('b', { class: 'num' }, t('{n} / {goal} g', { n, goal: g }))), bar(n, g, cls)]))),
    h('div', { class: 'kcal-line' },
      h('span', {}, t('Eaten') + ' ', h('b', { class: 'num' }, fmt(eaten))),
      h('span', { class: 'earned' }, '🔥 ' + t('Earned') + ' ', h('b', { class: 'num' }, '+' + fmt(earned)))));
}

function picAdd() {
  // real everyday foods (name in the app's language, own pixel icon, real kcal for a normal portion), just not the user's
  const rows = ['f:1693', 'pe:joojeh-kabab', 'f:1671'].map(k => data.foodByKey && data.foodByKey.get(k)).filter(Boolean);
  const grams = f => (f.portion && f.portion.g && !f.perPortion ? f.portion.g : 100);
  return h('div', { class: 'tp-sheet' },
    h('div', { class: 'tp-addto' }, t('Add to') + ' ', h('b', {}, t('Lunch') + ' ▾')),
    h('div', { class: 'searchrow' }, h('span', { class: 'tp-search' }, t('Search food')), h('span', { class: 'scanbtn tp-hi' }, t('Scan')), h('span', { class: 'scanbtn ghostish tp-hi' }, '📷')),
    h('div', { class: 'tp-sub' }, t('Recent')),
    rows.length ? rows.map((f, k) => h('div', { class: 'row' + (k === 2 ? ' tp-extra' : '') }, px(f),
      h('div', { class: 'grow' }, h('div', { class: 'nm' }, foodName(f)), h('div', { class: 'muted small' }, (portionLabel(f) || t('{n} g', { n: grams(f) })) + ' · ' + t('{n} kcal', { n: Math.round((f.n.kcal || 0) * grams(f) / 100) }))),
      h('span', { class: 'addq' + (k === 0 ? ' tp-ping' : '') }, '+')))
      : h('div', { class: 'tp-wait' }));
}

function picTrain(live) {
  const ex = data.exById && data.exById.get('d:bench-press');
  const pic = ex && ex.drawings.length > 1 ? h('div', { class: 'anim small' }, h('img', { class: 'draw a', src: ex.drawings[0], alt: '' }), h('img', { class: 'draw b', src: ex.drawings[1], alt: '' }))
    : ex ? thumb(ex) : h('span', { class: 'thumb' });
  const time = h('b', { class: 'rest-time num' }, fmt(1) + ':' + fmt(30).padStart(2, fmt(0))), fill = h('i', { style: { width: '100%' } });
  let s = 90; live.every(() => { s = s <= 61 ? 90 : s - 1; time.textContent = fmt(Math.floor(s / 60)) + ':' + (s % 60 < 10 ? fmt(0) : '') + fmt(s % 60); fill.style.width = (s / 90 * 100) + '%'; }, 1000);
  const box = (n, unit) => h('div', { class: 'tp-step' }, h('span', { class: 'pm' }, '−'), h('span', { class: 'numbox' }, h('b', { class: 'num' }, fmt(n)), h('span', {}, unit)), h('span', { class: 'pm' }, '+'));
  return h('section', { class: 'card now tp-now' },
    h('div', { class: 'ex-head' }, pic,
      h('div', { class: 'grow' }, h('div', { class: 'tp-badges' }, h('span', { class: 'badge' }, t('Now')), h('span', { class: 'muted small' }, t('Set {n} of {all}', { n: 2, all: 3 }))),
        h('div', { class: 'nm big2' }, ex ? ex.name : t('Bench press')),
        h('div', { class: 'muted small' }, t('From last time: {plan}', { plan: t('{sets} × {reps} · {kg} kg', { sets: 3, reps: fmt(8), kg: fmt(60) }) })))),
    h('div', { class: 'tp-steps' }, box(60, t('kg')), box(8, t('reps'))),
    h('span', { class: 'btn good block' }, t('✓  Done · as planned')),
    h('div', { class: 'restbox' }, h('div', { class: 'rest-bar' }, fill), h('div', { class: 'rest-row' }, h('span', {}, t('Rest')), time)));
}

function picSport() {
  const a = { sport: 'running', minutes: 30, level: '' };
  return h('div', { class: 'burst tp-burst' },
    sportIcon('running', 'px big'),
    h('b', { class: 'count num' }, '+' + fmt(280)), h('span', { class: 'unit' }, t('kcal burned')),
    h('div', { class: 'what' }, activityLabel(a)),
    h('div', { class: 'bonus' }, t('+{kcal} kcal added to today\'s food budget', { kcal: 140 })),
    h('div', { class: 'bonus sweat' }, tn(2, '💧 About {l} L of sweat: drink {n} extra glass of water', '💧 About {l} L of sweat: drink {n} extra glasses of water', { l: fmt(0.6, 1) })));
}

function picWeight() {
  const vals = [84.4, 84.6, 84.1, 84.2, 83.8, 83.9, 83.5, 83.6, 83.2, 83.3, 82.9, 83.0, 82.6];
  return h('section', { class: 'card tp-card' },
    h('div', { class: 'lbl' }, h('span', {}, t('Body weight')), h('small', {}, t('4 weeks'))),
    h('div', { class: 'bigrow' }, h('div', { class: 'num big' }, fmt(82.6, 1), h('small', {}, ' ' + t('kg'))), h('div', { class: 'delta down' }, '▼ ' + t('{kg} kg', { kg: fmt(1.8, 1) }))),
    spark(vals),
    h('span', { class: 'btn soft block' }, t('+ Weigh in')));
}

function picWater(live) {
  let n = 5;
  const glass = h('img', { src: habitIconUrl('glass', n / 8), alt: '' }), count = h('span', { class: 'hcount num' }, t('{n}/{goal}', { n, goal: 8 }));
  live.every(() => { n = n >= 8 ? 3 : n + 1; glass.src = habitIconUrl('glass', n / 8); count.textContent = t('{n}/{goal}', { n, goal: 8 }); }, 1100);
  const tile = (img, name, cnt, cls = '') => h('span', { class: 'htile' }, h('span', { class: 'hpic mid ' + cls }, img), h('span', { class: 'hname' }, name), cnt);
  const ic = name => h('img', { src: habitIconUrl(name, 1), alt: '' });
  return h('section', { class: 'card tp-card' },
    h('div', { class: 'lbl' }, h('span', {}, t('Water & supplements'))),
    h('div', { class: 'htiles' },
      tile(glass, t('Water'), count),
      tile(ic('tea'), t('Tea'), h('span', { class: 'hcount num' }, t('{n}/{goal}', { n: 1, goal: 3 }))),
      tile([ic('vitamins'), h('i', { class: 'hcheck', 'aria-hidden': 'true' }, '✓')], t('Vitamins'), h('span', { class: 'hcount' }, t('Done')), 'done')));
}

// the last card: the four looks as REAL buttons (the same choice as Settings → Appearance), each swatch half light / half dark,
// painted with the style's OWN colours (data-style on the swatch)
function picYours(redraw) {
  const half = (s, th) => h('span', { class: 'tp-half', 'data-style': s, 'data-theme': th }, h('b', {}, 'Aa'), h('i', { class: 'c' }), h('i', { class: 'p' }));
  const set = async patch => { await saveSettings(patch); applyTheme(); looked = true; redraw(); };
  const style = settings.style || 'clean', theme = settings.theme || 'light';
  return h('div', { class: 'tp-yours' },
    h('div', { class: 'tp-styles', role: 'group', 'aria-label': t('Style') }, [['clean', 'Clean'], ['logbook', 'Logbook'], ['christmas', 'Christmas'], ['halloween', 'Halloween']].map(([s, name]) =>
      h('button', { class: 'tp-style' + (style === s ? ' on' : ''), 'aria-pressed': style === s ? 'true' : 'false', onclick: () => set({ style: s }) },
        h('span', { class: 'tp-sw' }, half(s, 'light'), half(s, 'dark')), h('span', { class: 'tp-name' }, t(name))))),
    h('div', { class: 'seg', role: 'group', 'aria-label': t('Light or dark') }, [['light', t('Light|theme')], ['dark', t('Dark')], ['auto', t('Follow phone')]].map(([v, l]) =>
      h('button', { class: theme === v ? 'on' : '', 'aria-pressed': theme === v ? 'true' : 'false', onclick: () => set({ theme: v }) }, l))));
}

/* ---------- the cards ---------- */
// where: [tab, what to tap there] → "Find it: [icon] Food › + Add food". A function, so every t() runs in the app's language
// (and tools/i18n/extract.py finds each text as a single-quoted literal)
const cards = () => [
  { id: 'hello', title: t('Welcome to LifeStyle'), logo: true,
    text: [t('Your food, your training and your weight in one place. This quick tour shows what everything is for.')],
    lock: t('🔒 Everything stays on this phone. No account, no sign-up.'), lang: true },
  { id: 'map', pic: picMap, plain: true, title: t('Four tabs and a gear'), alt: t('The four tabs at the bottom and the gear at the top') },
  { id: 'ring', pic: picRing, where: ['food', t('the top card')], title: t('See what is left today'), alt: t('Example: calories ring with 1,420 kcal left'),
    text: [t('The ring shows how many calories you can still eat today. The bars show protein, carbs, fat and fibre against your goals.'), t('Training adds a bonus: half of what you burn.')] },
  { id: 'add', pic: picAdd, where: ['food', t('+ Add food')], title: t('Log food in a few taps'), alt: t('Example: Add food with recent foods'),
    text: [t('Search, or pick from Recent, My foods, Persian or Browse. Next time, the round + adds the same amount again with one tap.'),
      t('Scan reads a barcode: over 20,000 Danish shop products, even without internet. 📷 Photo works out a whole meal from a picture (set it up once in Settings › AI helpers).')] },
  { id: 'train', pic: picTrain, where: ['train', t('New routine')], title: t('Train with a routine'), alt: t('Example: the Now card of a running workout'),
    text: [t('Make a routine once with New routine, or paste a program you already have with Import a program.'),
      t('When you start it, last time\'s numbers are filled in. Did the set as planned? Tap Done, and the rest timer starts by itself.')] },
  { id: 'sport', pic: picSport, where: ['train', t('+ Activity')], title: t('Sports and sauna count too'), alt: t('Example: 280 kcal burned by running'),
    text: [t('Log a run, a football match or a sauna with + Activity. Half of what you burn is added to that day\'s food, and the app says how much extra to drink.')] },
  { id: 'weight', pic: picWeight, where: ['progress', t('+ Weigh in')], title: t('Weigh in and watch the trend'), alt: t('Example: body weight going down over 4 weeks'),
    text: [t('Weigh yourself in the morning, before breakfast. Your trend line and a target weight come from it.'),
      t('After about 3 weeks of logging food and weighing in, the calorie coach knows how much you really burn and suggests your calories.')] },
  { id: 'water', pic: picWater, where: ['progress', t('Set up')], title: t('Water and supplements'), alt: t('Example: water, tea and vitamins tiles'),
    text: [t('Count glasses of water, cups of tea or coffee, and tick off vitamins or creatine. One tap on a tile adds one glass, and the water goal follows your weight.')] },
  { id: 'yours', pic: picYours, live: true, plain: true, title: t('Make it yours'), alt: t('The four styles: Clean, Logbook, Christmas and Halloween'),
    rows: [['🧮', t('Calculators'), t('Tools tab: body fat, 1-rep max, heart rate, recipes')],
      ['💾', t('Your data stays on this phone'), t('Settings › Your data › Export backup, now and then')],
      ['↺', t('See this tour again'), t('Settings › About')]] },
];

/* ---------- the sheet ---------- */
let open = null; // one tour at a time (a second "Show the tour again" tap while it is open)
// Resolves with how it ended: 'done' (Start / Done on the last card), 'skip' (Skip, ✕ or Back on the first card; the goals
// sheet then says where the tour can be seen again) or 'outside' (closed by a widget button, which opens its own screen).
export function tour({ replay = false, at = 0 } = {}) {
  if (open) return open;
  const CARDS = cards();
  return (open = new Promise(res => {
    let i = Math.max(0, Math.min(CARDS.length - 1, Number(at) || 0)), timers = [], how = 'outside', lockT = 0, first = true, onKey = null;
    looked = false;
    const stopLive = () => { timers.forEach(x => (x.raf ? cancelAnimationFrame(x.raf) : clearInterval(x))); timers = []; };
    const live = { // what a picture may animate; nothing runs under "reduce motion" (the picture then shows its end state)
      every: (fn, ms) => { if (!still()) timers.push(setInterval(fn, ms)); },
      once: fn => { if (still()) fn(); else { const x = { raf: requestAnimationFrame(() => { x.raf = requestAnimationFrame(fn); }) }; timers.push(x); } },
    };
    const locked = () => { const now = Date.now(); if (now - lockT < 400) return true; lockT = now; return false; }; // a double tap moves one card
    let goTo = () => {};
    const head = h('span', { class: 'tour-head' });
    sheet(head, (b, close) => {
      try {
        const box = b.parentElement; box.classList.add('tour-sheet'); b.classList.add('tour-body');
        const x = box.querySelector('.sheet-head .x');
        box.addEventListener('click', e => { if (e.target.closest('.sheet-head .x')) how = 'skip'; }, true); // before the ✕ closes it
        const stage = h('div', { class: 'tour-stage' });
        const dots = h('div', { class: 'tour-dots', 'aria-hidden': 'true' }, CARDS.map(() => h('i')));
        const back = h('button', { class: 'btn ghost tour-back', onclick: () => goTo(i - 1, -1) }, '‹ ' + t('Back|button'));
        const next = h('button', { class: 'btn primary tour-next', onclick: () => { if (i < CARDS.length - 1) goTo(i + 1, 1); else if (!locked()) { how = 'done'; close(); } } });
        b.append(stage, h('div', { class: 'tour-foot' }, dots, h('div', { class: 'tour-btns' }, back, next)));

        goTo = (n, dir, force) => { if (n < 0 || n >= CARDS.length || n === i || (!force && locked())) return; i = n; draw(dir); };
        const draw = (dir = 0) => {
          stopLive();
          const c = CARDS[i], last = i === CARDS.length - 1;
          keep({ at: i, replay });
          head.replaceChildren(t('Quick tour') + ' ', h('small', { class: 'tour-count' }, t('{n} of {all}', { n: i + 1, all: CARDS.length })));
          [...dots.children].forEach((d, k) => d.classList.toggle('on', k === i));
          back.hidden = !i; // the first card: Next is the whole width (Skip is in the sheet's head)
          next.textContent = last ? (replay ? t('Done') : t('Start')) : t('Next') + ' ›';
          x.textContent = last ? '✕' : t('Skip'); x.classList.toggle('tour-skip', !last);
          x.setAttribute('aria-label', last ? t('Close') : t('Skip the tour'));
          let pic = null;
          if (c.pic) {
            const inner = h('div', { class: 'tp-inner' }, c.pic(c.live ? () => draw(0) : live));
            if (!c.live) inner.inert = true; // a picture, not buttons: no tap reaches them
            const ex = c.plain ? null : h('div', { class: 'tour-ex', 'aria-live': 'polite' }, t('Example'));
            // a tap on a picture says so, instead of seeming broken
            pic = h('div', { class: 'tour-pic tp-' + c.id, role: c.live ? 'group' : 'img', 'aria-label': c.alt,
              onclick: () => { if (!ex) return; ex.textContent = t('Just an example: the real one is in the app'); ex.classList.add('tap'); clearTimeout(ex.tm); ex.tm = setTimeout(() => { ex.textContent = t('Example'); ex.classList.remove('tap'); }, 2200); } }, ex, inner);
          }
          const title = h('h2', { class: 'tour-title', tabindex: '-1' }, c.logo ? h('img', { class: 'tour-logo', src: 'icons/icon.svg', alt: '' }) : null, c.title);
          const card = h('article', { class: 'tour-card' + (dir > 0 ? ' in-next' : dir < 0 ? ' in-prev' : '') },
            pic, title,
            // where to find it comes right under the title, so it is on screen even when a long card scrolls on a small phone
            c.where ? h('p', { class: 'tour-where' }, h('span', { class: 'muted' }, t('Find it:')), ' ',
              h('span', { class: 'tw-ic', html: svg(tabIcon(c.where[0])) }), h('b', {}, tabName(c.where[0])), ' › ', h('b', {}, c.where[1])) : null,
            (c.text || []).map(p => h('p', { class: 'tour-text' }, p)),
            c.rows ? h('div', { class: 'tour-rows' }, c.rows.map(([e, a, z]) => h('div', { class: 'tour-row' }, h('span', { class: 'tr-e', 'aria-hidden': 'true' }, e), h('div', {}, h('b', {}, a), h('div', { class: 'muted small' }, z))))) : null,
            last && !replay ? h('p', { class: 'tour-text muted' }, t('Tap Start to set your daily goals.')) : null,
            c.lock ? h('p', { class: 'tour-lock' }, c.lock) : null,
            c.lang ? langPick() : null);
          stage.replaceChildren(card); if (dir) stage.scrollTop = 0; more();
          // focus inside the tour (keyboard / screen reader): the title on a new card, the pressed button after a style tap
          const pressed = !dir && c.live && card.querySelector('.tp-styles [aria-pressed="true"]');
          if (dir || first) title.focus({ preventScroll: true }); else if (pressed && !box.contains(document.activeElement)) pressed.focus({ preventScroll: true });
          first = false;
        };
        // new phones always start in English: the language can be picked right here (it reloads, like in Settings)
        const langPick = () => h('div', { class: 'tour-lang' }, h('div', { class: 'tour-lang-l' }, t('Language')),
          h('div', { class: 'seg', role: 'group', 'aria-label': t('Language') }, LANGS.map(([code, label]) => h('button', { lang: code, class: settings.ui === code ? 'on' : '', 'aria-pressed': settings.ui === code ? 'true' : 'false',
            onclick: async () => { if (settings.ui === code) return; keep({ at: i, replay }); if (replay) { try { sessionStorage.setItem('reopen', 'settings'); } catch {} }
              await saveSettings({ ui: code, lang: code === 'da' ? 'da' : 'en' }); location.reload(); } }, label))));

        // a card taller than a small phone scrolls inside the sheet: a line above the buttons says there is more
        const more = () => stage.classList.toggle('more', stage.scrollHeight - stage.clientHeight - stage.scrollTop > 4);
        stage.addEventListener('scroll', more, { passive: true }); addEventListener('resize', more);
        // swipe left / right (mirrored in Persian); vertical scrolling of a long card still works (touch-action: pan-y)
        let sx = null, sy = 0;
        stage.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; });
        stage.addEventListener('pointerup', e => {
          if (sx === null) return; const dx = e.clientX - sx, dy = e.clientY - sy; sx = null;
          if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
          const fwd = rtl() ? dx > 0 : dx < 0; goTo(i + (fwd ? 1 : -1), fwd ? 1 : -1);
        });
        stage.addEventListener('pointercancel', () => { sx = null; });
        onKey = e => { if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !e.altKey && !e.ctrlKey && !e.metaKey) { const fwd = (e.key === 'ArrowRight') !== rtl(); goTo(i + (fwd ? 1 : -1), fwd ? 1 : -1); } };
        document.addEventListener('keydown', onKey); // the arrow keys work wherever the focus is while the tour is open
        draw();
        // the food / exercise lists and pixel icons may still be loading on a very first open: draw the card again when they are there
        Promise.all([dataReady(), loadHabitIcons(), loadSportIcons()]).then(() => { if (b.isConnected && CARDS[i].pic && !CARDS[i].live) draw(0); }).catch(() => {});
      } catch (e) { // a broken tour must never stand in the way of the app: close it, the Welcome comes next
        console.error('tour', e); how = null; setTimeout(close, 0); // null = as if there were no tour: the normal Welcome
      }
    }, { full: true, noScrim: true,
      // Android Back: one card back; on the first card it closes the tour like Skip
      onBack: () => { if (i > 0) { goTo(i - 1, -1, true); return true; } how = 'skip'; return false; },
      onClose: () => {
        stopLive(); keep(null); open = null; if (onKey) document.removeEventListener('keydown', onKey);
        if (looked && replay) refresh(); // Settings under the replayed tour shows the style / light-dark picked on the last card
        saveSettings({ tourSeen: true }).catch(() => {}).then(() => res(how));
      } });
  }));
}
