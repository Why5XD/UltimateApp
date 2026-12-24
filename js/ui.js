// UI building blocks: screen headers, bottom sheets, toasts, pop-ups, bars and charts.
import { h, $, fmt } from './core.js';
import { t } from './i18n.js';

// Android back button: closes the top sheet instead of leaving the app.
// One spare history entry (the "guard") is kept while sheets are open. When the last sheet is closed by a tap we go
// back over the guard ourselves (skipPop ignores that one popstate); a sheet opened meanwhile pushes a fresh guard.
const openSheets = [];
let guard = false, skipPop = false;
// While our own history.back() is still on its way (skipPop), pushing a new guard would race with it (Chrome then
// lands on the new guard's parent and the NEXT close leaves the app). So wait: the popstate below re-arms.
const arm = () => { if (!guard && !skipPop) { history.pushState({ guard: true }, ''); guard = true; } };
// The app was reloaded/restarted while a guard entry was on top (e.g. closed a sheet and reloaded at once): step off it,
// or the next Back would only use up that stale entry and seem to do nothing.
if (history.state && history.state.guard) { skipPop = true; history.back(); }
window.addEventListener('popstate', () => {
  if (skipPop) { skipPop = false; if (openSheets.length) arm(); return; } // our own clean-up step, not the user's Back
  guard = false;
  const top = openSheets.pop();
  // 0.29.0: a sheet with its own Back step (the quick tour: one card back) stays open while keep() says so
  if (top) { if (top.keep && top.keep()) openSheets.push(top); else top(); if (openSheets.length) arm(); }
});

// A screen that Back should close like a sheet (Settings): onBack runs on Android Back; call the returned function
// when the screen is left another way (‹ button, a tab) so the spare history entry goes away again.
export function backable(onBack) {
  openSheets.push(onBack); arm();
  return () => {
    const i = openSheets.indexOf(onBack); if (i < 0) return;
    openSheets.splice(i, 1);
    setTimeout(() => { if (!openSheets.length && guard && !skipPop) { guard = false; skipPop = true; history.back(); } }, 60);
  };
}

// Close every open sheet (a widget button opens its own screen; it must not stack on an old sheet).
export function closeAllSheets() { while (openSheets.length) openSheets.pop()(); if (guard && !skipPop) { guard = false; skipPop = true; history.back(); } }

let lastDown = null; // where and when the last finger/mouse press was (see the double-tap guard in sheet())
addEventListener('pointerdown', e => { lastDown = { x: e.clientX, y: e.clientY, t: Date.now() }; }, true);
export function sheet(title, build, opts = {}) {
  const wrap = h('div', { class: 'sheet-wrap' });
  let closed = false;
  // While it slides away the sheet still CATCHES taps (and does nothing with them): a quick second tap on "Add" must not
  // fall through to the tab bar or page underneath (0.18.1). The box itself is inert, so nothing in it reacts any more.
  const shut = () => { if (closed) return; closed = true; box.inert = true; wrap.classList.add('closing'); wrap.classList.remove('open'); setTimeout(() => wrap.remove(), 350); opts.onClose && opts.onClose(); };
  const opened = Date.now();
  const close = () => {
    const i = openSheets.indexOf(shut); if (i >= 0) openSheets.splice(i, 1); shut();
    // last sheet closed with ✕ / Save / the scrim: remove the spare history entry, so the next Back leaves the app
    // instead of doing nothing (it was "used up" on an entry that no longer guards anything)
    // (checked a moment later: "close this sheet, open the next one" in one tap must keep the guard)
    setTimeout(() => { if (!openSheets.length && guard && !skipPop) { guard = false; skipPop = true; history.back(); } }, 60);
  };
  if (opts.onBack) shut.keep = opts.onBack; // Android Back: true = handled inside the sheet, keep it open
  openSheets.push(shut);
  arm();
  const body = h('div', { class: 'sheet-body' });
  const box = h('div', { class: 'sheet' + (opts.full ? ' full' : '') },
    h('div', { class: 'sheet-head' }, h('span', { class: 'tag' }, title), h('button', { class: 'x', onclick: close, 'aria-label': t('Close') }, '✕')),
    body);
  // a double tap that opened this sheet must not close it again with its second tap on the dark background
  // (noScrim: a tap on the dark background does nothing, e.g. the quick tour, where a stray tap must not skip it)
  wrap.append(h('div', { class: 'scrim', onclick: () => { if (!opts.noScrim && Date.now() - opened > 350) close(); } }), box);
  // ...and the second tap of a double tap on the button that opened it must not hit a button INSIDE the new sheet
  // (it logged a Recent food / copied yesterday's meal / switched a tool's option, 0.19.0). Only a tap on the SAME spot
  // as the opening tap, within 400 ms, is ignored: a quick deliberate tap elsewhere in the sheet still works.
  const opener = lastDown && opened - lastDown.t < 1000 ? lastDown : null;
  wrap.addEventListener('click', e => {
    if (opener && Date.now() - opened < 400 && Math.hypot(e.clientX - opener.x, e.clientY - opener.y) < 40) { e.stopPropagation(); e.preventDefault(); }
  }, true);
  $('#sheets').append(wrap);
  build(body, close);
  requestAnimationFrame(() => wrap.classList.add('open'));
  return close;
}

// action: optional { label, fn } button inside the message (e.g. Undo); such messages stay longer.
export function toast(msg, kind = '', action = null) {
  // one message at a time (a new one replaces the old), so they never pile up over the screen
  document.querySelectorAll('#toasts .toast:not(.update)').forEach(x => x.remove());
  const el = h('div', { class: 'toast ' + kind + (action ? ' has-action' : ''), role: 'status' }, h('span', {}, msg),
    action ? h('button', { class: 'toast-act', onclick: () => { el.remove(); action.fn(); } }, action.label) : null);
  $('#toasts').append(el);
  const ms = action ? 4500 : Math.min(7000, Math.max(2600, String(msg).length * 50)); // 0.28.0: a long message stays long enough to read
  setTimeout(() => el.classList.add('out'), ms);
  setTimeout(() => el.remove(), ms + 400);
}

export function popup(title, lines, btn = t('Done'), icon = '') {
  return new Promise(res => {
    const wrap = h('div', { class: 'popup-wrap' });
    const done = () => { wrap.remove(); res(); };
    wrap.append(h('div', { class: 'popup', role: 'dialog', 'aria-label': title },
      icon ? h('div', { class: 'popup-icon' }, icon) : null,
      h('h2', {}, title),
      lines.map(l => h('p', {}, l)),
      h('button', { class: 'btn primary block', onclick: done }, btn)));
    $('#sheets').append(wrap);
  });
}

export function confirmBox(text, yes = t('Delete'), cls = 'danger') {
  return new Promise(res => {
    const close = sheet(t('Confirm'), (b, c) => { // closing with ✕ or Back counts as Cancel
      b.append(h('p', { class: 'lead' }, text),
        h('div', { class: 'row gap' },
          h('button', { class: 'btn', onclick: () => { res(false); c(); } }, t('Cancel')),
          h('button', { class: 'btn ' + cls, onclick: () => { res(true); c(); } }, yes)));
    }, { onClose: () => res(false) });
  });
}

export function bar(cur, goal, cls = '') {
  const pct = goal > 0 ? Math.min(100, (cur / goal) * 100) : 0;
  return h('div', { class: 'bar ' + cls + (goal > 0 && cur > goal * 1.1 && cls !== 'p' && cls !== 'ok' ? ' over' : '') }, h('i', { style: { width: pct + '%' } }));
}

// Screen header: small line above a big title, settings gear on the right (or a back arrow for Settings).
export function header(title, eyebrow, { back, gear } = {}) {
  return h('header', { class: 'hd' },
    back ? h('button', { class: 'round flip-rtl', 'aria-label': t('Back|button'), onclick: back }, '‹') : null,
    h('div', { class: 'grow' }, eyebrow ? h('div', { class: 'eyebrow' }, eyebrow) : null, h('h1', {}, title)),
    gear ? h('button', { class: 'round', 'aria-label': t('Settings'), onclick: gear, html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h0a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v0a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>' }) : null);
}

// A card with a label line. extra = small grey text on the right of the label.
export function card(label, extra, ...kids) {
  return h('section', { class: 'card' }, label ? h('div', { class: 'lbl' }, h('span', {}, label), extra ? h('small', {}, extra) : null) : null, ...kids);
}

// Small trend line without axes (for cards). values: numbers, oldest first.
export function spark(values, { w = 300, hgt = 64, fill = true, cls = '' } = {}) {
  if (values.length < 2) return null;
  let lo = Math.min(...values), hi = Math.max(...values);
  if (hi === lo) { hi += 1; lo -= 1; }
  const xs = values.map((_, i) => (i * w) / (values.length - 1)), ys = values.map(v => hgt - 6 - ((v - lo) / (hi - lo)) * (hgt - 12));
  const d = 'M' + xs.map((x, i) => `${x.toFixed(1)} ${ys[i].toFixed(1)}`).join(' L');
  return h('div', { class: 'spark ' + cls, html: `<svg viewBox="0 0 ${w} ${hgt}" preserveAspectRatio="none" aria-hidden="true">${fill ? `<path class="area" d="${d} L${w} ${hgt} L0 ${hgt} Z"/>` : ''}<path class="line" d="${d}"/></svg><i class="dot" style="left:${(xs[xs.length - 1] / w) * 100}%;top:${(ys[ys.length - 1] / hgt) * 100}%"></i>` });
}

// Progress ring for calories. part 0..1
export function ring(part, big, small) {
  const c = 2 * Math.PI * 50, p = Math.max(0, Math.min(1, part));
  return h('div', { class: 'ring' + (part > 1.1 ? ' over' : ''), html: `<svg viewBox="0 0 120 120" aria-hidden="true"><circle class="trk" cx="60" cy="60" r="50"/><circle class="val" cx="60" cy="60" r="50" stroke-dasharray="${(p * c).toFixed(1)} ${c.toFixed(1)}"/></svg>` },
    h('div', { class: 'rc' }, h('b', {}, big), h('span', {}, small)));
}

export function field(label, input, hint) {
  return h('label', { class: 'field' }, h('span', {}, label), input, hint ? h('small', {}, hint) : null);
}
export const numInput = (value, attrs = {}) => h('input', { type: 'text', inputMode: 'decimal', autocomplete: 'off', value: value ?? '', ...attrs });

// Simple line chart. points: [{label, y}]
export function lineChart(points, { unit = '', height = 150 } = {}) {
  if (points.length < 2) return h('div', { class: 'empty small' }, points.length ? t('One entry so far. Add another to see a trend line.') : t('No data yet.'));
  const W = 320, H = height, pl = 56, pr = 8, pt = 12, pb = 26; // labels are 17 units: ≥ 13.5 px even when a 320 px phone shrinks the chart to ~256 px
  const ys = points.map(p => p.y); let lo = Math.min(...ys), hi = Math.max(...ys);
  if (hi === lo) { hi += 1; lo -= 1; }
  const pad = (hi - lo) * 0.12; lo -= pad; hi += pad;
  const x = i => pl + (i / (points.length - 1)) * (W - pl - pr), y = v => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.y).toFixed(1)}`).join(' ');
  const grid = [0, 0.5, 1].map(f => { const v = lo + (hi - lo) * f; return `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${pl - 6}" y="${y(v) + 5}" text-anchor="end">${fmt(v, hi - lo < 10 ? 1 : 0)}</text>`; }).join('');
  const last = points[points.length - 1];
  return h('div', { class: 'chart', html: `<svg viewBox="0 0 ${W} ${H}" direction="ltr" style="direction:ltr" role="img" aria-label="${t('Trend chart')}">${grid}
    <path d="${d} L${x(points.length - 1)} ${H - pb} L${pl} ${H - pb} Z" class="area"/><path d="${d}" class="line"/>
    <circle cx="${x(points.length - 1)}" cy="${y(last.y)}" r="3.5" class="dot"/>
    <text x="${pl}" y="${H - 6}">${points[0].label}</text><text x="${W - pr}" y="${H - 6}" text-anchor="end">${last.label}</text></svg>
    <div class="chart-now">${fmt(last.y, 1)} ${unit}</div>` });
}

// Bar chart with an optional goal line. bars: [{label, y}]
export function barChart(bars, { goal = 0, height = 130 } = {}) {
  const W = 320, H = height, pl = 6, pr = 6, pt = 8, pb = 24;
  const hi = Math.max(goal * 1.15, ...bars.map(b => b.y), 1);
  const bw = (W - pl - pr) / bars.length, y = v => pt + (1 - v / hi) * (H - pt - pb);
  const rects = bars.map((b, i) => `<rect x="${pl + i * bw + 2}" y="${y(b.y)}" width="${bw - 4}" height="${Math.max(0, H - pb - y(b.y))}" rx="2" class="${goal && b.y > goal * 1.1 ? 'over' : b.y > 0 ? 'on' : ''}"/>${bars.length <= 14 ? `<text x="${pl + i * bw + bw / 2}" y="${H - 5}" text-anchor="middle">${b.label}</text>` : ''}`).join('');
  const g = goal ? `<line x1="${pl}" x2="${W - pr}" y1="${y(goal)}" y2="${y(goal)}" class="goal"/>` : '';
  return h('div', { class: 'chart', html: `<svg viewBox="0 0 ${W} ${H}" direction="ltr" style="direction:ltr" role="img" aria-label="${t('Bar chart')}">${rects}${g}</svg>` });
}
