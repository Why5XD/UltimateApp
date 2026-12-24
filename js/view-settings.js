// Settings (opened with the gear on any screen): appearance, goals, preferences, backup, about.
import { coachSheet } from './coach.js';
import { h, add, db, num, wholeNum, fmt, today, niceDate, settings, saveSettings, APP_VERSION, BACKUP_APPS } from './core.js';
import { data } from './data.js';
import { sheet, field, numInput, toast, confirmBox, header, card } from './ui.js';
import { refresh, closeSettings, applyTheme, updateNow } from './app.js';
import { onboarding } from './view-progress.js';
import { native, saveFile, nativeVersion, NATIVE_LATEST, APK_URL, canAutoBackup, lastAutoBackup, autoBackup } from './native.js';
import { habitsSheet, activeHabits, habitName } from './habits.js';
import { perKgDown, downOn } from './follow.js';
import { t, tn, setLang, LANGS, sep, iso } from './i18n.js';
import { hasAiKey, setAiKey, aiKeySheet, usageThisMonth } from './ai.js';

export async function settingsView(root) {
  const persisted = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : false;
  const MAX = { kcal: 10000, protein: 1000, carbs: 1500, fat: 1000, fibre: 200, rest: 900 }, MIN = { kcal: 800 };
  // whole numbers; "2,500" / "2.500" mean 2500 (wholeNum), never 2.5
  const mk = key => numInput(settings[key], { onchange: async e => { const v = wholeNum(e.target.value), lo = MIN[key] || 1, hi = MAX[key] || 10000; if (v >= lo && v <= hi) { await saveSettings({ [key]: v }); e.target.value = v; toast(t('Saved')); } else { e.target.value = settings[key]; toast(t('Use a number from {min} to {max}', { min: fmt(lo), max: fmt(hi) }), 'warn'); } } }); // plain numbers in the box
  const rare = h('input', { type: 'checkbox', checked: settings.showRare, onchange: async e => { await saveSettings({ showRare: e.target.checked }); } });
  const file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: async e => {
    const f = e.target.files[0]; if (!f) return;
    e.target.value = '';
    try {
      let obj; try { obj = JSON.parse(await f.text()); } catch { obj = null; }
      if (!obj || !BACKUP_APPS.includes(obj.app) || !obj.stores) throw new Error(t('This is not a LifeStyle backup file.'));
      // 0.20.2: say what is in the file and on the phone; a file with nothing in it is never restored over real data
      // (an export from a fresh install, e.g. the Android app's own empty database, wiped everything)
      const MAIN = ['foodLog', 'weights', 'workouts', 'activities', 'habitLog'];
      const inFile = s => (Array.isArray(obj.stores && obj.stores[s]) ? obj.stores[s].length : 0);
      const onPhone = {}; for (const s of MAIN) onPhone[s] = (await db.all(s)).length;
      const line = c => [tn(c.foodLog, '{n} food entry', '{n} food entries', { n: fmt(c.foodLog) }), tn(c.weights, '{n} weigh-in', '{n} weigh-ins', { n: fmt(c.weights) }), tn(c.workouts, '{n} workout', '{n} workouts', { n: fmt(c.workouts) })].join(' · ');
      const fileC = Object.fromEntries(MAIN.map(s => [s, inFile(s)]));
      if (MAIN.every(s => !fileC[s]) && MAIN.some(s => onPhone[s])) return toast(t('This backup is empty (no food, weigh-ins or workouts), so it was not restored. Your data on this phone is untouched.'), 'warn');
      if (!(await confirmBox([t('Replace everything in the app with this backup? Current data on this phone is overwritten.'), h('br'), h('br'),
        h('b', {}, t('In the file:')), ' ', line(fileC), h('br'), h('b', {}, t('On this phone now:')), ' ', line(onPhone)], t('Restore')))) return;
      await db.importAll(obj); location.reload();
    } catch (err) { toast(err.message || t('Could not read that file.'), 'warn'); }
  } });
  // App language (0.16.0): the three names are written in their own language, never translated
  const uiSeg = h('div', { class: 'seg', role: 'group', 'aria-label': t('Language') }, LANGS.map(([code, label]) => h('button', { class: settings.ui === code ? 'on' : '', 'aria-pressed': settings.ui === code ? 'true' : 'false', lang: code,
    onclick: async () => { if (settings.ui === code) return; await saveSettings({ ui: code, lang: code === 'da' ? 'da' : 'en' }); try { sessionStorage.setItem('reopen', 'settings'); } catch {} location.reload(); } }, label))); // reload: every list (foods, exercises) in the new language
  const pick = (key, v, label) => h('button', { class: settings[key] === v ? 'on' : '', 'aria-pressed': settings[key] === v ? 'true' : 'false', onclick: async () => { await saveSettings({ [key]: v }); applyTheme(); refresh(); } }, label);

  add(root,
    header(t('Settings'), null, { back: closeSettings }),
    card(t('Appearance'), null,
      h('div', { class: 'field' }, h('span', {}, t('Style')),
        h('div', { class: 'seg grid2', role: 'group', 'aria-label': t('Style') }, pick('style', 'clean', t('Clean')), pick('style', 'logbook', t('Logbook')), pick('style', 'christmas', t('Christmas')), pick('style', 'halloween', t('Halloween')))),
      h('div', { class: 'field' }, h('span', {}, t('Light or dark')),
        h('div', { class: 'seg', role: 'group', 'aria-label': t('Light or dark') }, pick('theme', 'light', t('Light|theme')), pick('theme', 'dark', t('Dark')), pick('theme', 'auto', t('Follow phone')))),
      h('p', { class: 'muted small' }, t('The phone\'s own button bar at the very bottom follows your phone\'s dark mode setting, not this one.'))),
    card(t('Daily goals'), null,
      h('div', { class: 'grid2' }, field(t('Calories (kcal)'), mk('kcal')), field(t('Protein (g)'), mk('protein')), field(t('Carbs (g)'), mk('carbs')), field(t('Fat (g)'), mk('fat')), field(t('Fibre (g)'), mk('fibre'))),
      h('p', { class: 'muted small' }, t('Fibre keeps you full for longer. Aim for 25–35 g a day (about 14 g per 1,000 kcal).')),
      // 0.28.0: goals that follow the weight (owner: calories only ever go down; everything else follows the current weight)
      h('label', { class: 'check-row' }, h('input', { type: 'checkbox', checked: settings.kcalDown !== false, onchange: async e => { await saveSettings({ kcalDown: e.target.checked, down: {} }); if (e.target.checked) await import('./follow.js').then(m => m.followWeight()).catch(() => {}); refresh(); } }), // starts from now
        h('span', {}, h('b', {}, t('Calories only go down')), h('br'), h('small', { class: 'muted' }, downText()))),
      h('label', { class: 'check-row' }, h('input', { type: 'checkbox', checked: settings.proteinFollow !== false, onchange: async e => { await saveSettings({ proteinFollow: e.target.checked, proteinPerKg: 0 }); refresh(); } }),
        h('span', {}, h('b', {}, t('Protein follows my weight')), h('br'), h('small', { class: 'muted' }, settings.proteinPerKg && settings.proteinFollow !== false
          ? t('{g} g per kg of your weight (counted up to the weight of BMI 30), updated when you weigh in. Change the protein goal above to change it.', { g: fmt(settings.proteinPerKg, 2) })
          : t('The grams per kg of your protein goal stay the same when you weigh in.')))),
      h('p', { class: 'muted small' }, t('Kidney disease, diabetes medicine or an eating disorder in the past? Ask your doctor before letting the app change your goals.')),
      h('button', { class: 'link', onclick: async () => { await onboarding(); refresh(); } }, t('Work out my goals from age, height and weight ›')),
      h('button', { class: 'link', onclick: () => import('./target.js').then(m => m.targetSheet()) }, t('🎯 Target weight: how much to eat ›')),
      h('button', { class: 'link', onclick: () => coachSheet() }, t('Calorie coach: pace and goal weight ›'))),
    card(t('Water & supplements'), null,
      h('button', { class: 'link', onclick: () => import('./sweat.js').then(m => m.sweatSheet()) }, t('💧 Sweat: extra water and salt on sporty days ›')),
      h('p', { class: 'muted small' }, activeHabits().length ? t('Tracking: {list}.', { list: activeHabits().map(habitName).join(sep()) }) : t('Count glasses of water, tick off creatine and vitamins, or add your own.')),
      h('button', { class: 'link', onclick: () => habitsSheet() }, t('Choose what to track ›'))),
    card(t('Preferences'), null,
      h('div', { class: 'field' }, h('span', {}, t('Language')), uiSeg),
      field(t('Rest timer between sets (seconds)'), mk('rest')),
      h('p', { class: 'muted small' }, t('Exercises can have their own rest: from your program, Sets & reps, or − / + in the timer.')),
      ...[['restWarn', t('Buzz 10 seconds before the rest is over')], ['restBuzz', t('Buzz when the rest is over')], ['warmup', t('Suggest warm-up sets before heavy lifts')]].map(([k, label]) =>
        h('label', { class: 'check-row' }, h('input', { type: 'checkbox', checked: settings[k] !== false, onchange: e => saveSettings({ [k]: e.target.checked }) }), h('span', {}, label))),
      h('label', { class: 'check-row' }, rare, h('span', {}, t('Also show unusual foods (offal, game, baby food…)')))),
    card(t('Your data'), null,
      h('p', { class: 'muted' }, t('Everything you log is stored only on this phone. App updates never touch it. Save a backup file now and then in case the phone is lost or the browser data is cleared.')),
      h('div', { class: 'row gap btn-pair' },
        h('button', { class: 'btn primary grow', onclick: exportBackup }, t('Export backup')),
        h('button', { class: 'btn ghost grow', onclick: () => file.click() }, t('Import backup'))), file,
      autoBackupBlock(),
      h('p', { class: 'muted small' }, persisted ? t('● Storage is protected from automatic clean-up.') : t('○ Storage is not yet protected from automatic clean-up.')),
      persisted || !(navigator.storage && navigator.storage.persist) ? null : h('button', { class: 'link', onclick: async () => { const ok = await navigator.storage.persist(); toast(ok ? t('Storage is now protected.') : t('The browser said no for now. Installing the app to the home screen usually fixes this.'), ok ? '' : 'warn'); refresh(); } }, t('Protect my data ›'))),
    // AI helpers (0.19.0): the food photo and the coach chat use the owner's own Claude API key (kept only on this phone)
    (() => { const u = usageThisMonth(); return card(t('AI helpers'), hasAiKey() ? t('ready') : t('not set up'),
      h('p', { class: 'muted' }, t('📷 Food photo and 💬 coach chat use Claude with your own API key. Photos and the data the coach looks at are sent to Anthropic only when you use them.')),
      hasAiKey() ? h('p', { class: 'muted small' }, t('✓ Key saved on this phone (not in backups). Used this month: about {usd} ({n} requests).', { usd: '$' + (u.usd || 0).toFixed(2), n: u.n || 0 })) : null,
      h('div', { class: 'row gap' },
        h('button', { class: 'btn ' + (hasAiKey() ? 'ghost' : 'primary') + ' grow', onclick: () => aiKeySheet(() => refresh()) }, hasAiKey() ? t('Change key') : t('Set up')),
        hasAiKey() ? h('button', { class: 'btn danger', onclick: async () => { if (!(await confirmBox(t('Remove the API key from this phone? The AI helpers stop working until you add it again.'), t('Remove')))) return; setAiKey(''); toast(t('Key removed')); refresh(); } }, t('Remove key')) : null)); })(),
    card(t('About'), null,
      h('p', { class: 'muted small' }, t('LifeStyle version {v}', { v: APP_VERSION }) + (native ? ' · ' + t('Android app') : '')),
      native ? null : h('a', { class: 'link', href: 'download/LifeStyle.apk', download: 'LifeStyle.apk' }, t('Get the Android app (home-screen widgets) ›')),
      native && nativeVersion() < NATIVE_LATEST ? h('p', { class: 'note' }, (nativeVersion() < 7 ? t('A new version of the Android app is ready (automatic weekly backup). Tap below, let it download, open the file and tap Update. Your data stays.')
        : nativeVersion() < 8 ? t('A new version of the Android app is ready (widgets in your language). Tap below, let it download, open the file and tap Update. Your data stays.')
        : t('A new version of the Android app is ready (fibre, tea and coffee on the widgets). Tap below, let it download, open the file and tap Update. Your data stays.'))) : null,
      native && nativeVersion() < NATIVE_LATEST ? h('a', { class: 'btn primary block', href: APK_URL }, t('Update the Android app')) : null,
      h('button', { class: 'link', onclick: checkUpdate }, t('Check for update ›')),
      h('button', { class: 'link', onclick: () => import('./tour.js').then(m => m.tour({ replay: true })).catch(() => toast(t('The tour could not be opened. Check the internet connection and try again.'), 'warn')) }, t('Show the quick tour again ›')), // 0.29.0
      h('button', { class: 'link', onclick: credits }, t('Credits & data sources ›'))));
}

// Automatic weekly backup (Android app 1.6+): switch, last date, "Back up now".
// "Calories only go down": what it does + where it stands (start weight and goal, 0.28.0)
function downText() {
  const d = settings.down || {}, per = Math.round(perKgDown());
  return t('When your weight goes down, your calorie goal goes down with it (about {n} kcal a day less per kg). When your weight goes up, the goal stays.', { n: per })
    + (settings.kcalDown !== false && !downOn() ? ' ' + t('Paused: your plan is to gain weight.')
      : settings.kcalDown !== false && d.startKg && d.startKcal ? ' ' + t('Counted from {kg} kg at {kcal} kcal.', { kg: fmt(d.startKg, 1), kcal: fmt(d.startKcal) }) : '');
}

function autoBackupBlock() {
  const box = h('div', { class: 'autob' });
  const draw = () => {
    const last = lastAutoBackup(), on = settings.autoBackup !== false;
    if (!native) return box.replaceChildren(h('p', { class: 'muted small' }, t('Automatic weekly backup works in the LifeStyle Android app. Here in the browser, use Export backup now and then.')));
    if (!canAutoBackup()) return box.replaceChildren(h('p', { class: 'muted small' }, t('Automatic weekly backup needs the newest Android app: Settings → About → Update the Android app.')));
    const sw = h('input', { type: 'checkbox', checked: on, 'aria-label': t('Automatic weekly backup'), onchange: async e => { await saveSettings({ autoBackup: e.target.checked }); draw(); } });
    box.replaceChildren(
      h('label', { class: 'check-row' }, sw, h('span', {}, h('b', {}, t('Automatic weekly backup')), h('br'), h('small', { class: 'muted' }, t('Saved to Downloads/LifeStyle when you open the app. The last 4 are kept.')))),
      h('p', { class: 'muted small' }, last ? t('Last automatic backup: {date} · {where}', { date: niceDate(last.date), where: iso(last.where) }) : on ? t('No automatic backup yet: the first one is saved within a minute of opening the app.') : t('Automatic backup is off.')),
      h('button', { class: 'link', onclick: async () => {
        const r = await autoBackup(true);
        toast(r && r.ok ? t('Backup saved to {where}', { where: iso(r.where) }) : t('Could not save the backup.'), r && r.ok ? '' : 'warn'); draw();
      } }, t('Back up now ›')));
  };
  draw();
  return box;
}

async function exportBackup() {
  const json = JSON.stringify(await db.exportAll());
  const name = `lifestyle-backup-${today()}.json`;
  const saved = saveFile(name, json); // Android app: straight into Downloads
  if (saved !== null) {
    if (saved) { await db.setKv('lastBackup', today()); toast(t('Backup saved to {where}', { where: iso(saved) })); } else toast(t('Could not save the backup.'), 'warn');
    return;
  }
  const blob = new Blob([json], { type: 'application/json' });
  const a = h('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  await db.setKv('lastBackup', today());
  toast(t('Backup saved to Downloads as {name}', { name: iso(name) }));
}

async function checkUpdate() {
  if (!('serviceWorker' in navigator)) return toast(t('Updates need the installed app.'), 'warn');
  const r = await updateNow(); // 0.22.2: a found update loads by itself (it used to wait for the next start)
  if (r === 'none') return toast(t('Not installed yet.'), 'warn');
  toast(r === 'found' ? t('Update found. It installs in a moment.') : t('You have the latest version.'));
}

function credits() {
  sheet(t('Credits'), b => {
    add(b,
      h('h3', {}, t('Food data')), h('p', { class: 'muted' }, data.foodSource),
      h('h3', {}, t('Exercise drawings')), h('p', { class: 'muted' }, t('Everkinetic (github.com/everkinetic/data), created by Greg Priday. Licensed CC BY-SA 4.0. In dark mode the drawings are shown with inverted colours.')),
      h('h3', {}, t('More exercise drawings')), h('p', { class: 'muted' }, t('Some drawings were made for this app with ChatGPT\'s image tool, in the Everkinetic style.')),
      h('h3', {}, t('Extra exercise list')), h('p', { class: 'muted' }, t('free-exercise-db by yuhonas (public domain).')),
      h('h3', {}, t('Muscle diagram')), h('p', { class: 'muted' }, t('Shapes from react-body-highlighter by GV79 (MIT licence).')),
      h('h3', {}, t('Shop products & scanned products')), h('p', { class: 'muted' }, t('Product data from Open Food Facts (openfoodfacts.org), Open Database License (ODbL): the products sold in Denmark are built into the app (search "From the shops" and offline barcode scanning). Other barcodes are looked up online; only the barcode number is sent.')),
      h('h3', {}, t('Persian dishes')), h('p', { class: 'muted' }, t('Values from published food composition data and nutrition studies, or calculated from traditional recipes with USDA FoodData Central ingredient values. Each dish lists its own sources: Add food → Persian → tap a dish → "Where these numbers come from".')),
      h('h3', {}, t('AI helpers')), h('p', { class: 'muted' }, t('Food photo and coach chat: Claude by Anthropic, through the official Anthropic TypeScript SDK (github.com/anthropics/anthropic-sdk-typescript), Apache License 2.0.')),
      h('h3', {}, t('Barcode reader')), h('p', { class: 'muted' }, t('ZXing for JavaScript (github.com/zxing-js/library), Apache License 2.0, used on phones without a built-in barcode reader.')),
      h('h3', {}, t('Fonts (Logbook style)')), h('p', { class: 'muted' }, t('Caveat and Courier Prime, SIL Open Font License 1.1.')),
      h('h3', {}, t('Fonts (Christmas and Halloween styles)')), h('p', { class: 'muted' }, t('Archivo Black by Omnibus-Type, SIL Open Font License 1.1.')),
      h('h3', {}, t('Persian font')), h('p', { class: 'muted' }, t('Vazirmatn by Saber Rastikerdar, SIL Open Font License 1.1.')),
      h('h3', {}, t('Note')), h('p', { class: 'muted' }, t('Nutrition values are for general information and are not medical advice.')));
  }, { full: true });
}
