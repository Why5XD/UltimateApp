// Settings (opened with the gear on any screen): appearance, goals, preferences, backup, about.
import { coachSheet } from './coach.js';
import { h, add, db, num, today, niceDate, settings, saveSettings, APP_VERSION, BACKUP_APPS } from './core.js';
import { data } from './data.js';
import { sheet, field, numInput, toast, confirmBox, header, card } from './ui.js';
import { refresh, closeSettings, applyTheme } from './app.js';
import { onboarding } from './view-progress.js';
import { native, saveFile, nativeVersion, NATIVE_LATEST, APK_URL, canAutoBackup, lastAutoBackup, autoBackup } from './native.js';
import { habitsSheet, activeHabits } from './habits.js';

export async function settingsView(root) {
  const persisted = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : false;
  const MAX = { kcal: 10000, protein: 1000, carbs: 1500, fat: 1000, rest: 900 };
  const mk = key => numInput(settings[key], { onchange: async e => { const v = Math.round(num(e.target.value)); if (v > 0 && v <= (MAX[key] || 10000)) { await saveSettings({ [key]: v }); e.target.value = v; toast('Saved'); } else { e.target.value = settings[key]; toast(`Use a number from 1 to ${MAX[key] || 10000}`, 'warn'); } } });
  const lang = h('select', { onchange: async e => { await saveSettings({ lang: e.target.value }); toast('Saved'); } }, [['en', 'English'], ['da', 'Dansk']].map(([v, l]) => h('option', { value: v, selected: settings.lang === v }, l)));
  const rare = h('input', { type: 'checkbox', checked: settings.showRare, onchange: async e => { await saveSettings({ showRare: e.target.checked }); } });
  const file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: async e => {
    const f = e.target.files[0]; if (!f) return;
    e.target.value = '';
    try {
      let obj; try { obj = JSON.parse(await f.text()); } catch { obj = null; }
      if (!obj || !BACKUP_APPS.includes(obj.app) || !obj.stores) throw new Error('This is not a LifeStyle backup file.');
      if (!(await confirmBox('Replace everything in the app with this backup? Current data on this phone is overwritten.', 'Restore'))) return;
      await db.importAll(obj); location.reload();
    } catch (err) { toast(err.message || 'Could not read that file.', 'warn'); }
  } });
  const pick = (key, v, label) => h('button', { class: settings[key] === v ? 'on' : '', 'aria-pressed': settings[key] === v ? 'true' : 'false', onclick: async () => { await saveSettings({ [key]: v }); applyTheme(); refresh(); } }, label);

  add(root,
    header('Settings', null, { back: closeSettings }),
    card('Appearance', null,
      h('div', { class: 'field' }, h('span', {}, 'Style'),
        h('div', { class: 'seg', role: 'group', 'aria-label': 'Style' }, pick('style', 'clean', 'Clean'), pick('style', 'logbook', 'Logbook'))),
      h('div', { class: 'field' }, h('span', {}, 'Light or dark'),
        h('div', { class: 'seg', role: 'group', 'aria-label': 'Light or dark' }, pick('theme', 'light', 'Light'), pick('theme', 'dark', 'Dark'), pick('theme', 'auto', 'Follow phone'))),
      h('p', { class: 'muted small' }, "The phone's own button bar at the very bottom follows your phone's dark mode setting, not this one.")),
    card('Daily goals', null,
      h('div', { class: 'grid2' }, field('Calories (kcal)', mk('kcal')), field('Protein (g)', mk('protein')), field('Carbs (g)', mk('carbs')), field('Fat (g)', mk('fat'))),
      h('button', { class: 'link', onclick: async () => { await onboarding(); refresh(); } }, 'Work out my goals from age, height and weight ›'),
      h('button', { class: 'link', onclick: () => coachSheet() }, 'Calorie coach: pace and goal weight ›')),
    card('Water & supplements', null,
      h('p', { class: 'muted small' }, activeHabits().length ? 'Tracking: ' + activeHabits().map(x => x.name).join(', ') + '.' : 'Count glasses of water, tick off creatine and vitamins, or add your own.'),
      h('button', { class: 'link', onclick: () => habitsSheet() }, 'Choose what to track ›')),
    card('Preferences', null,
      field('Rest timer between sets (seconds)', mk('rest')), field('Food names', lang),
      h('label', { class: 'check-row' }, rare, h('span', {}, 'Also show unusual foods (offal, game, baby food…)'))),
    card('Your data', null,
      h('p', { class: 'muted' }, 'Everything you log is stored only on this phone. App updates never touch it. Save a backup file now and then in case the phone is lost or the browser data is cleared.'),
      h('div', { class: 'row gap' },
        h('button', { class: 'btn primary grow', onclick: exportBackup }, 'Export backup'),
        h('button', { class: 'btn ghost grow', onclick: () => file.click() }, 'Import backup')), file,
      autoBackupBlock(),
      h('p', { class: 'muted small' }, persisted ? '● Storage is protected from automatic clean-up.' : '○ Storage is not yet protected from automatic clean-up.'),
      persisted || !(navigator.storage && navigator.storage.persist) ? null : h('button', { class: 'link', onclick: async () => { const ok = await navigator.storage.persist(); toast(ok ? 'Storage is now protected.' : 'The browser said no for now. Installing the app to the home screen usually fixes this.', ok ? '' : 'warn'); refresh(); } }, 'Protect my data ›')),
    card('About', null,
      h('p', { class: 'muted small' }, `LifeStyle version ${APP_VERSION}` + (native ? ' · Android app' : '')),
      native ? null : h('a', { class: 'link', href: 'download/LifeStyle.apk', download: 'LifeStyle.apk' }, 'Get the Android app (home-screen widgets) ›'),
      native && nativeVersion() < NATIVE_LATEST ? h('p', { class: 'note' }, 'A new version of the Android app is ready (automatic weekly backup). Tap below, let it download, open the file and tap Update. Your data stays.') : null,
      native && nativeVersion() < NATIVE_LATEST ? h('a', { class: 'btn primary block', href: APK_URL }, 'Update the Android app') : null,
      h('button', { class: 'link', onclick: checkUpdate }, 'Check for update ›'),
      h('button', { class: 'link', onclick: credits }, 'Credits & data sources ›')));
}

// Automatic weekly backup (Android app 1.6+): switch, last date, "Back up now".
function autoBackupBlock() {
  const box = h('div', { class: 'autob' });
  const draw = () => {
    const last = lastAutoBackup(), on = settings.autoBackup !== false;
    if (!native) return box.replaceChildren(h('p', { class: 'muted small' }, 'Automatic weekly backup works in the LifeStyle Android app. Here in the browser, use Export backup now and then.'));
    if (!canAutoBackup()) return box.replaceChildren(h('p', { class: 'muted small' }, 'Automatic weekly backup needs the newest Android app: Settings → About → Update the Android app.'));
    const sw = h('input', { type: 'checkbox', checked: on, 'aria-label': 'Automatic weekly backup', onchange: async e => { await saveSettings({ autoBackup: e.target.checked }); draw(); } });
    box.replaceChildren(
      h('label', { class: 'check-row' }, sw, h('span', {}, h('b', {}, 'Automatic weekly backup'), h('br'), h('small', { class: 'muted' }, 'Saved to Downloads/LifeStyle when you open the app. The last 4 are kept.'))),
      h('p', { class: 'muted small' }, last ? `Last automatic backup: ${niceDate(last.date)} · ${last.where}` : on ? 'No automatic backup yet: the first one is saved within a minute of opening the app.' : 'Automatic backup is off.'),
      h('button', { class: 'link', onclick: async () => {
        const r = await autoBackup(true);
        toast(r && r.ok ? `Backup saved to ${r.where}` : 'Could not save the backup.', r && r.ok ? '' : 'warn'); draw();
      } }, 'Back up now ›'));
  };
  draw();
  return box;
}

async function exportBackup() {
  const json = JSON.stringify(await db.exportAll());
  const name = `lifestyle-backup-${today()}.json`;
  const saved = saveFile(name, json); // Android app: straight into Downloads
  if (saved !== null) {
    if (saved) { await db.setKv('lastBackup', today()); toast(`Backup saved to ${saved}`); } else toast('Could not save the backup.', 'warn');
    return;
  }
  const blob = new Blob([json], { type: 'application/json' });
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
      h('h3', {}, 'Food data'), h('p', { class: 'muted' }, data.foodSource),
      h('h3', {}, 'Exercise drawings'), h('p', { class: 'muted' }, 'Everkinetic (github.com/everkinetic/data), created by Greg Priday. Licensed CC BY-SA 4.0. In dark mode the drawings are shown with inverted colours.'),
      h('h3', {}, 'More exercise drawings'), h('p', { class: 'muted' }, 'Some drawings were made for this app with ChatGPT\'s image tool, in the Everkinetic style.'),
      h('h3', {}, 'Extra exercise list'), h('p', { class: 'muted' }, 'free-exercise-db by yuhonas (public domain).'),
      h('h3', {}, 'Muscle diagram'), h('p', { class: 'muted' }, 'Shapes from react-body-highlighter by GV79 (MIT licence).'),
      h('h3', {}, 'Shop products & scanned products'), h('p', { class: 'muted' }, 'Product data from Open Food Facts (openfoodfacts.org), Open Database License (ODbL): the products sold in Denmark are built into the app (search "From the shops" and offline barcode scanning). Other barcodes are looked up online; only the barcode number is sent.'),
      h('h3', {}, 'Persian dishes'), h('p', { class: 'muted' }, 'Values from published food composition data and nutrition studies, or calculated from traditional recipes with USDA FoodData Central ingredient values. Each dish lists its own sources: Add food → Persian → tap a dish → "Where these numbers come from".'),
      h('h3', {}, 'Barcode reader'), h('p', { class: 'muted' }, 'ZXing for JavaScript (github.com/zxing-js/library), Apache License 2.0, used on phones without a built-in barcode reader.'),
      h('h3', {}, 'Fonts (Logbook style)'), h('p', { class: 'muted' }, 'Caveat and Courier Prime, SIL Open Font License 1.1.'),
      h('h3', {}, 'Note'), h('p', { class: 'muted' }, 'Nutrition values are for general information and are not medical advice.'));
  }, { full: true });
}
