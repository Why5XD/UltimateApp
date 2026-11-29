// UI building blocks: bottom sheets, toasts, system pop-ups, bars and charts.
import { h, $, fmt } from './core.js';

// Android back button: closes the top sheet instead of leaving the app.
// One spare history entry (the "guard") is kept while sheets are in use; we never call history.back()
// ourselves, which keeps this free of timing problems.
const openSheets = [];
let guard = false;
const arm = () => { if (!guard) { history.pushState({ guard: true }, ''); guard = true; } };
window.addEventListener('popstate', () => {
  guard = false;
  const top = openSheets.pop();
  if (top) { top(); if (openSheets.length) arm(); }
});

export function sheet(title, build, opts = {}) {
  const wrap = h('div', { class: 'sheet-wrap' });
  let closed = false;
  const shut = () => { if (closed) return; closed = true; wrap.classList.remove('open'); setTimeout(() => wrap.remove(), 180); opts.onClose && opts.onClose(); };
  const close = () => { const i = openSheets.indexOf(shut); if (i >= 0) openSheets.splice(i, 1); shut(); };
  openSheets.push(shut);
  arm();
  const body = h('div', { class: 'sheet-body' });
  const box = h('div', { class: 'sheet' + (opts.full ? ' full' : '') },
    h('div', { class: 'sheet-head' }, h('span', { class: 'tag' }, title), h('button', { class: 'x', onclick: close, 'aria-label': 'Close' }, '✕')),
    body);
  wrap.append(h('div', { class: 'scrim', onclick: close }), box);
  $('#sheets').append(wrap);
  build(body, close);
  requestAnimationFrame(() => wrap.classList.add('open'));
  return close;
}

export function toast(msg, kind = '') {
  const t = h('div', { class: 'toast ' + kind }, h('b', {}, '[SYSTEM] '), msg);
  $('#toasts').append(t);
  setTimeout(() => t.classList.add('out'), 2600);
  setTimeout(() => t.remove(), 3000);
}

export function systemPopup(title, lines, btn = 'Accept') {
  return new Promise(res => {
    const wrap = h('div', { class: 'popup-wrap' });
    const done = () => { wrap.remove(); res(); };
    wrap.append(h('div', { class: 'popup panel' },
      h('div', { class: 'popup-tag' }, '! NOTIFICATION'),
      h('h2', {}, title),
      lines.map(l => h('p', {}, l)),
      h('button', { class: 'btn primary', onclick: done }, btn)));
    $('#sheets').append(wrap);
  });
}

export function confirmBox(text, yes = 'Delete') {
  return new Promise(res => {
    const close = sheet('Confirm', (b, c) => {
      b.append(h('p', { class: 'lead' }, text),
        h('div', { class: 'row gap' },
          h('button', { class: 'btn', onclick: () => { c(); res(false); } }, 'Cancel'),
          h('button', { class: 'btn danger', onclick: () => { c(); res(true); } }, yes)));
    });
  });
}

export function bar(cur, goal, cls = '') {
  const pct = goal > 0 ? Math.min(100, (cur / goal) * 100) : 0;
  return h('div', { class: 'bar ' + cls + (goal > 0 && cur > goal * 1.1 && cls !== 'p' && cls !== 'ok' && cls !== 'xp' ? ' over' : '') }, h('i', { style: { width: pct + '%' } }));
}

export function field(label, input, hint) {
  return h('label', { class: 'field' }, h('span', {}, label), input, hint ? h('small', {}, hint) : null);
}
export const numInput = (value, attrs = {}) => h('input', { type: 'text', inputMode: 'decimal', autocomplete: 'off', value: value ?? '', ...attrs });

// Simple line chart. points: [{label, y}]
export function lineChart(points, { unit = '', height = 150 } = {}) {
  if (points.length < 2) return h('div', { class: 'empty small' }, points.length ? 'One entry so far. Add another to see a trend line.' : 'No data yet.');
  const W = 320, H = height, pl = 34, pr = 8, pt = 10, pb = 20;
  const ys = points.map(p => p.y); let lo = Math.min(...ys), hi = Math.max(...ys);
  if (hi === lo) { hi += 1; lo -= 1; }
  const pad = (hi - lo) * 0.12; lo -= pad; hi += pad;
  const x = i => pl + (i / (points.length - 1)) * (W - pl - pr), y = v => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.y).toFixed(1)}`).join(' ');
  const grid = [0, 0.5, 1].map(f => { const v = lo + (hi - lo) * f; return `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${pl - 5}" y="${y(v) + 3}" text-anchor="end">${fmt(v, hi - lo < 10 ? 1 : 0)}</text>`; }).join('');
  const last = points[points.length - 1];
  return h('div', { class: 'chart', html: `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Trend chart">${grid}
    <path d="${d} L${x(points.length - 1)} ${H - pb} L${pl} ${H - pb} Z" class="area"/><path d="${d}" class="line"/>
    <circle cx="${x(points.length - 1)}" cy="${y(last.y)}" r="3.5" class="dot"/>
    <text x="${pl}" y="${H - 5}">${points[0].label}</text><text x="${W - pr}" y="${H - 5}" text-anchor="end">${last.label}</text></svg>
    <div class="chart-now">${fmt(last.y, 1)} ${unit}</div>` });
}

// Bar chart with an optional goal line. bars: [{label, y}]
export function barChart(bars, { goal = 0, height = 130 } = {}) {
  const W = 320, H = height, pl = 6, pr = 6, pt = 8, pb = 18;
  const hi = Math.max(goal * 1.15, ...bars.map(b => b.y), 1);
  const bw = (W - pl - pr) / bars.length, y = v => pt + (1 - v / hi) * (H - pt - pb);
  const rects = bars.map((b, i) => `<rect x="${pl + i * bw + 2}" y="${y(b.y)}" width="${bw - 4}" height="${Math.max(0, H - pb - y(b.y))}" rx="2" class="${goal && b.y > goal * 1.1 ? 'over' : b.y > 0 ? 'on' : ''}"/>${bars.length <= 14 ? `<text x="${pl + i * bw + bw / 2}" y="${H - 5}" text-anchor="middle">${b.label}</text>` : ''}`).join('');
  const g = goal ? `<line x1="${pl}" x2="${W - pr}" y1="${y(goal)}" y2="${y(goal)}" class="goal"/>` : '';
  return h('div', { class: 'chart', html: `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Bar chart">${rects}${g}</svg>` });
}
