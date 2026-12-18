// Bridge to the LifeStyle Android app (android/): home-screen widgets, phone bar colours and saving files.
// In a normal browser window.LifeStyleNative does not exist and everything here quietly does nothing.
import { db, today, addDays, parseIso, niceDate, settings, sumNutrients, workoutVolume } from './core.js';
import { nextRoutine, ofRoutine } from './view-train.js';
import { dayBonus } from './activity.js';
import { activeHabits, habitDay, dayHabits, habitName, isCount } from './habits.js';
import { t, tn, locale } from './i18n.js';

export const native = typeof window !== 'undefined' && window.LifeStyleNative ? window.LifeStyleNative : null;
// Newest Android app version (android/version.properties versionCode). 2 = camera for the barcode scanner,
// 3 = water & supplements widget, 4 = widget fixes (taps confirmed one by one, midnight refresh),
// 5 = widget sizes (1x1 calories / weight, 2x2 water, 1x4 quick buttons) + 1x1 Food widget, 6 = weight widget "since last",
// 7 = automatic weekly backup (saveAutoBackup), 8 = widgets in the app's language (snapshot L + locale).
export const NATIVE_LATEST = 9; // 9 = app 1.8 (0.26.0): fibre on the Macros widget, tea + coffee on the Water & supplements widget
export const nativeVersion = () => { try { return native && native.version ? native.version() : 0; } catch { return 0; } };
// Opens in the phone's browser even from app version 1 (which can't download files itself).
export const APK_URL = 'https://github.com/Why5XD/UltimateApp/raw/main/download/LifeStyle.apk';

// The numbers the widgets show (read by android/src/.../Widgets.java — keep the field names in sync).
// Every fixed text the Android widgets show (Widgets.java tr("...")); translated in data/i18n like the app's own texts.
const WIDGET_TEXTS = ["Calories left", "open the app", "left", "kcal left", "over", "kcal over", "Macros today", "Protein", "Carbs", "Fat", "{cur} / {goal} g", "{eaten} of {goal} kcal", "Open the app once to start", "Workout", "Food", "Weigh in", "Last meal", "Start", "No routine yet", "Make one in the app and it shows up here", "Open Train", "Tap to weigh in", "4 weeks", "since last", "today ✓", "Weighed today", "Calories · avg {n}", "Calories / day", "Last 7 days", "Training", "{n} workout", "{n} workouts", "{kg} kg lifted", "Done", "Tap", "All done today ✨", "Water & supplements", "Tap to set up water & supplements", "Switch on water, creatine or vitamins in the app (Settings → Water & supplements)",
  // app 1.8 (0.26.0); the older empty-widget text above stays for app 1.7
  "Fibre", "Switch on water, creatine, vitamins, tea or coffee in the app (Settings → Water & supplements)"];
// the items the Water & supplements widget can show, in its order (app 1.7 and older know only the first three and skip the rest)
const WIDGET_HABITS = ['water', 'creatine', 'vitamins', 'tea', 'coffee'];
export async function widgetSnapshot() {
  const td = today();
  const tot = sumNutrients(await db.by('foodLog', 'date', td));
  const r = v => Math.round(v || 0);

  const weights = (await db.all('weights')).sort((a, b) => a.date.localeCompare(b.date));
  const last = weights[weights.length - 1];
  const recent = weights.filter(w => w.date >= addDays(td, -28));
  // the widget labels the change "· 4 weeks", so only send one that really is over the last 4 weeks
  const base = recent.length > 1 ? recent[0] : null;
  const change = last && base ? Math.round((last.kg - base.kg) * 10) / 10 : null;
  // app 1.5+: when there are not 2 weigh-ins in 4 weeks, show the change since the weigh-in before ("· since last")
  const prev = weights[weights.length - 2];
  const changeLast = change == null && last && prev ? Math.round((last.kg - prev.kg) * 10) / 10 : null;

  const all = await db.all('workouts');
  const done = all.filter(w => w.finished).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  const next = nextRoutine(await db.all('routines'), done);
  let nextOut = null;
  if (next) {
    const lastTime = done.find(w => ofRoutine(w, next));
    const n = next.exIds.length;
    nextOut = { name: next.name, sub: `${lastTime ? t('Last: {date}', { date: niceDate(lastTime.date) }) : t('Not done yet')} · ${tn(n, '{n} exercise', '{n} exercises')}` };
  }

  const log = await db.all('foodLog');
  const actDays = new Set((await db.all('activities')).filter(a => a.sport !== 'sauna').map(a => a.date)); // an activity counts as training, as on Progress (a sauna does not, 0.26.1)
  const days = [6, 5, 4, 3, 2, 1, 0].map(i => addDays(td, -i));
  const week = days.map(d => ({
    date: d, letter: parseIso(d).toLocaleDateString(locale(), { weekday: 'narrow' }), // S M T W T F S in English
    kcal: r(sumNutrients(log.filter(e => e.date === d)).kcal),
    trained: done.some(w => w.date === d) || actDays.has(d),
  }));
  const finished = week.filter(d => d.date < td && d.kcal > 0);
  const weekW = done.filter(w => w.date >= days[0] && w.date <= td);

  // water & supplements widget: water, creatine, vitamins, tea and coffee (when switched on); taps are logged by the widget
  // itself. mode (app 1.8+): 'count' = +1 a tap, past the goal (water, cups of tea / coffee); 'tick' = ticked off like creatine
  const hc = await habitDay(td);
  const habits = (await dayHabits(td)).list.filter(x => WIDGET_HABITS.includes(x.id)) // 0.28.0: today's water goal (weight + sweat)
    .sort((a, b) => WIDGET_HABITS.indexOf(a.id) - WIDGET_HABITS.indexOf(b.id))
    .map(x => ({ id: x.id, name: habitName(x), n: hc[x.id] || 0, goal: x.goal, ml: x.ml || 0, mode: isCount(x) ? 'count' : 'tick' }));

  return {
    date: td,
    // app 1.7+: the widgets show these texts (English key → this language) and format numbers with this locale
    locale: locale(), L: Object.fromEntries(WIDGET_TEXTS.map(k => [k, t(k)])),
    habits,
    kcal: { eaten: r(tot.kcal), goal: settings.kcal + (await dayBonus(td)).bonus }, // + half of what activities burned
    // fb = fibre (app 1.8+: 4th row on the Macros widget; older apps ignore it)
    macros: { p: [r(tot.protein), settings.protein], c: [r(tot.carbs), settings.carbs], f: [r(tot.fat), settings.fat], fb: [r(tot.fibre), settings.fibre || 30] },
    weight: last ? { kg: last.kg, change, changeLast, today: last.date === td, spark: (recent.length > 1 ? recent : weights.slice(-12)).map(w => w.kg) } : null,
    next: nextOut,
    week: {
      days: week, goal: settings.kcal, workouts: weekW.length,
      avg: finished.length ? r(finished.reduce((a, d) => a + d.kcal, 0) / finished.length) : 0,
      volume: r(weekW.reduce((a, w) => a + workoutVolume(w).volume, 0)),
    },
  };
}

let timer;
// Called after every screen update; waits a moment so several quick changes send one update.
export function pushWidgets() {
  if (!native || !native.updateWidgets) return;
  clearTimeout(timer);
  timer = setTimeout(async () => {
    try { native.updateWidgets(JSON.stringify(await widgetSnapshot())); } catch (e) { console.warn('widgets', e); }
  }, 400);
}

export function setBars(dark, colour) { try { if (native && native.setBars) native.setBars(!!dark, colour); } catch (e) { /* older app */ } }

// Returns where the file was saved ("Downloads/name.json"), '' if it failed, or null outside the Android app.
export function saveFile(name, text) { return native && native.saveFile ? native.saveFile(name, text) : null; }

/* ---------- automatic weekly backup (app 1.6+, page 0.15.0) ---------- */
// The Android app saves Downloads/LifeStyle/LifeStyle-auto-<date>.json and keeps the newest 4. When it last happened is
// remembered in THIS browser (localStorage, like the drawings marker): the database goes into the backups themselves,
// and a backup restored on a new phone must not claim that phone was already backed up.
export const AUTO_EVERY_DAYS = 7;
export const canAutoBackup = () => !!(native && native.saveAutoBackup);
export function lastAutoBackup() { try { return JSON.parse(localStorage.getItem('autoBackup') || 'null'); } catch { return null; } }
let backingUp = false;
// force: "Back up now". Returns { ok, where } or null when nothing was done.
export async function autoBackup(force = false) {
  if (!canAutoBackup() || backingUp) return null;
  if (!force && settings.autoBackup === false) return null;
  const last = lastAutoBackup(), td = today();
  if (!force && last && last.date && (parseIso(td) - parseIso(last.date)) / 864e5 < AUTO_EVERY_DAYS) return null;
  backingUp = true;
  try {
    const dump = await db.exportAll();
    const stores = dump.stores || {};
    const hasData = ['foodLog', 'weights', 'workouts', 'activities', 'habitLog'].some(k => (stores[k] || []).length);
    if (!force && !hasData) return null; // nothing worth saving yet (fresh install)
    let where = '';
    try { where = native.saveAutoBackup(td, JSON.stringify(dump)) || ''; } catch { where = ''; }
    if (where) { try { localStorage.setItem('autoBackup', JSON.stringify({ date: td, where })); } catch { /* fine */ } }
    return { ok: !!where, where };
  } finally { backingUp = false; }
}
