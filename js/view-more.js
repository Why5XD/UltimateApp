// Progress screen and System (settings) screen.
import { h, add, db, fmt, num, today, addDays, niceDate, parseIso, settings, saveSettings, sumNutrients, exerciseHistory, syncQuests, APP_VERSION } from './core.js';
import { data } from './data.js';
import { sheet, field, numInput, toast, confirmBox, lineChart, barChart } from './ui.js';
import { refresh } from './app.js';
import { weighSheet, onboarding } from './view-status.js';
import { exerciseSheet } from './view-train.js';

export async function progressView(root) {
  const weights = (await db.all('weights')).sort((a, b) => a.date.localeCompare(b.date));
  const t = today();
  const log = await db.all('foodLog');
  const days = [...Array(14)].map((_, i) => addDays(t, i - 13));
  const kcal = days.map(d => ({ label: String(parseIso(d).getDate()), y: Math.round(sumNutrients(log.filter(e => e.date === d)).kcal || 0) }));
  const ws = (await db.all('workouts')).filter(w => w.finished);
  const weekStart = d => { const x = parseIso(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  const thisWeek = weekStart(t);
  const weeks = [...Array(8)].map((_, i) => { const s = new Date(thisWeek); s.setDate(s.getDate() - (7 - i) * 7); const e = new Date(s); e.setDate(e.getDate() + 7); return { label: i === 7 ? 'now' : `${s.getDate()}/${s.getMonth() + 1}`, y: ws.filter(w => { const d = parseIso(w.date); return d >= s && d < e; }).length }; });

  const counts = new Map();
  for (const w of ws) for (const it of w.items) counts.set(it.exId, (counts.get(it.exId) || 0) + 1);
  const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 10);
  const lifts = [];
  for (const [id] of top) { const hist = await exerciseHistory(id); const ex = data.exById.get(id); if (hist.length && ex) lifts.push({ ex, best: Math.max(...hist.map(x => x.best)), top: Math.max(...hist.map(x => x.top)), reps: Math.max(...hist.map(x => x.reps)), first: hist[0].best }); }

  const change = weights.length > 1 ? weights[weights.length - 1].kg - weights[0].kg : 0;
  add(root, 
    h('section', { class: 'panel' },
      h('div', { class: 'ptag' }, 'BODY WEIGHT', weights.length > 1 ? h('span', { class: 'mk' }, `${change > 0 ? '+' : ''}${fmt(change, 1)} kg since start`) : null),
      lineChart(weights.slice(-90).map(w => ({ label: niceDate(w.date), y: w.kg })), { unit: 'kg' }),
      h('button', { class: 'add', onclick: () => weighSheet() }, '+ Log weight'),
      weights.length ? h('button', { class: 'link', onclick: () => weightList(weights) }, 'All weigh-ins ›') : null),
    h('section', { class: 'panel' },
      h('div', { class: 'ptag' }, 'CALORIES · LAST 14 DAYS', h('span', { class: 'mk' }, `goal ${fmt(settings.kcal)}`)),
      barChart(kcal, { goal: settings.kcal })),
    h('section', { class: 'panel' },
      h('div', { class: 'ptag' }, 'WORKOUTS PER WEEK'),
      barChart(weeks)),
    h('section', { class: 'panel' },
      h('div', { class: 'ptag' }, 'YOUR LIFTS'),
      lifts.length ? lifts.map(l => h('button', { class: 'item', onclick: () => exerciseSheet(l.ex) },
        h('div', { class: 'grow' }, h('div', { class: 'iname' }, l.ex.name), h('div', { class: 'isub' }, l.top > 0 ? `Heaviest ${fmt(l.top, 1)} kg · est. 1RM ${fmt(l.best, 1)} kg` + (l.best > l.first && l.first > 0 ? ` · +${fmt(l.best - l.first, 1)} kg` : '') : `Best set ${fmt(l.reps)} reps`)),
        h('b', { class: 'ikcal' }, '›')))
        : h('div', { class: 'empty small' }, 'Your most-trained exercises and their strength trend show up here.')));
}

function weightList(weights) {
  sheet('Weigh-ins', (b, close) => {
    add(b, [...weights].reverse().map(w => h('div', { class: 'item flat' },
      h('div', { class: 'grow' }, h('div', { class: 'iname' }, `${fmt(w.kg, 1)} kg`), h('div', { class: 'isub' }, niceDate(w.date))),
      h('button', { class: 'ibtn', 'aria-label': 'Delete', onclick: async () => { await db.del('weights', w.date); await syncQuests(w.date); close(); refresh(); } }, '✕'))));
  }, { full: true });
}

export async function systemView(root) {
  const persisted = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : false;
  const mk = (key, attrs = {}) => numInput(settings[key], { onchange: async e => { const v = Math.round(num(e.target.value)); if (v > 0) { await saveSettings({ [key]: v }); toast('Saved.'); } else e.target.value = settings[key]; }, ...attrs });
  const nameInp = h('input', { type: 'text', value: settings.name, maxLength: 24, onchange: async e => { await saveSettings({ name: e.target.value.trim() || 'Player' }); toast('Saved.'); } });
  const lang = h('select', { onchange: async e => { await saveSettings({ lang: e.target.value }); toast('Saved.'); } }, [['en', 'English'], ['da', 'Dansk']].map(([v, l]) => h('option', { value: v, selected: settings.lang === v }, l)));
  const rare = h('input', { type: 'checkbox', checked: settings.showRare, onchange: async e => { await saveSettings({ showRare: e.target.checked }); } });
  const file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: async e => {
    const f = e.target.files[0]; if (!f) return;
    e.target.value = '';
    try {
      let obj; try { obj = JSON.parse(await f.text()); } catch { obj = null; }
      if (!obj || obj.app !== 'UltimateApp' || !obj.stores) throw new Error('This is not an UltimateApp backup file.');
      if (!(await confirmBox('Replace everything in the app with this backup? Current data on this phone is overwritten.', 'Restore'))) return;
      await db.importAll(obj); location.reload();
    } catch (err) { toast(err.message || 'Could not read that file.', 'warn'); }
  } });

  add(root, 
    h('section', { class: 'panel' }, h('div', { class: 'ptag' }, 'PLAYER'), field('Name', nameInp),
      h('button', { class: 'link', onclick: async () => { await onboarding(); refresh(); } }, 'Recalculate my goals ›')),
    h('section', { class: 'panel' }, h('div', { class: 'ptag' }, 'DAILY GOALS'),
      h('div', { class: 'grid2' }, field('Calories (kcal)', mk('kcal')), field('Protein (g)', mk('protein')), field('Carbs (g)', mk('carbs')), field('Fat (g)', mk('fat')))),
    h('section', { class: 'panel' }, h('div', { class: 'ptag' }, 'PREFERENCES'),
      field('Rest timer (seconds)', mk('rest')), field('Food names', lang),
      h('label', { class: 'check-row' }, rare, h('span', {}, 'Also show unusual foods (offal, game, baby food…)'))),
    h('section', { class: 'panel' }, h('div', { class: 'ptag' }, 'YOUR DATA'),
      h('p', { class: 'hint' }, 'Everything you log is stored only on this phone. App updates never touch it. Save a backup file now and then in case the phone is lost or the browser data is cleared.'),
      h('div', { class: 'row gap' },
        h('button', { class: 'btn primary grow', onclick: exportBackup }, 'Export backup'),
        h('button', { class: 'btn grow', onclick: () => file.click() }, 'Import backup')), file,
      h('div', { class: 'isub' }, persisted ? '● Storage is protected from automatic clean-up.' : '○ Storage is not yet protected from automatic clean-up.'),
      persisted || !(navigator.storage && navigator.storage.persist) ? null : h('button', { class: 'link', onclick: async () => { const ok = await navigator.storage.persist(); toast(ok ? 'Storage is now protected.' : 'The browser said no for now. Installing the app to the home screen usually fixes this.', ok ? '' : 'warn'); refresh(); } }, 'Protect my data ›')),
    h('section', { class: 'panel' }, h('div', { class: 'ptag' }, 'ABOUT'),
      h('div', { class: 'isub' }, `UltimateApp version ${APP_VERSION}`),
      h('button', { class: 'link', onclick: checkUpdate }, 'Check for update ›'),
      h('button', { class: 'link', onclick: credits }, 'Credits & data sources ›')));
}

async function exportBackup() {
  const blob = new Blob([JSON.stringify(await db.exportAll())], { type: 'application/json' });
  const name = `ultimateapp-backup-${today()}.json`;
  const a = h('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  await db.setKv('lastBackup', today());
  toast(`Backup saved to Downloads as ${name}`);
}

async function checkUpdate() {
  if (!('serviceWorker' in navigator)) return toast('Updates need the installed app.', 'warn');
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg) return toast('Not installed yet.', 'warn');
  await reg.update().catch(() => {});
  toast(reg.waiting || reg.installing ? 'Update found. It installs in a moment.' : 'You have the latest version.');
}

function credits() {
  sheet('Credits', b => {
    add(b, 
      h('div', { class: 'sub' }, 'FOOD DATA'), h('p', { class: 'hint' }, data.foodSource),
      h('div', { class: 'sub' }, 'EXERCISE DRAWINGS'), h('p', { class: 'hint' }, 'Everkinetic (github.com/everkinetic/data), created by Greg Priday. Licensed CC BY-SA 4.0. The drawings are shown recoloured for the dark theme.'),
      h('div', { class: 'sub' }, 'EXTRA EXERCISE LIST'), h('p', { class: 'hint' }, 'free-exercise-db by yuhonas (public domain).'),
      h('div', { class: 'sub' }, 'MUSCLE DIAGRAM'), h('p', { class: 'hint' }, 'Shapes from react-body-highlighter by GV79 (MIT licence).'),
      h('div', { class: 'sub' }, 'NOTE'), h('p', { class: 'hint' }, 'Nutrition values are for general information and are not medical advice.'));
  }, { full: true });
}
