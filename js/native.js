// Bridge to the LifeStyle Android app (android/): home-screen widgets, phone bar colours and saving files.
// In a normal browser window.LifeStyleNative does not exist and everything here quietly does nothing.
import { db, today, addDays, parseIso, niceDate, settings, sumNutrients, workoutVolume } from './core.js';
import { nextRoutine } from './view-train.js';
import { dayBonus } from './activity.js';
import { activeHabits, habitDay } from './habits.js';

export const native = typeof window !== 'undefined' && window.LifeStyleNative ? window.LifeStyleNative : null;
// Newest Android app version (android/version.properties versionCode). 2 = camera for the barcode scanner,
// 3 = water & supplements widget, 4 = widget fixes (taps confirmed one by one, midnight refresh),
// 5 = widget sizes (1x1 calories / weight, 2x2 water, 1x4 quick buttons) + 1x1 Food widget.
export const NATIVE_LATEST = 6;
export const nativeVersion = () => { try { return native && native.version ? native.version() : 0; } catch { return 0; } };
// Opens in the phone's browser even from app version 1 (which can't download files itself).
export const APK_URL = 'https://github.com/Why5XD/UltimateApp/raw/main/download/LifeStyle.apk';

// The numbers the widgets show (read by android/src/.../Widgets.java — keep the field names in sync).
export async function widgetSnapshot() {
  const t = today();
  const tot = sumNutrients(await db.by('foodLog', 'date', t));
  const r = v => Math.round(v || 0);

  const weights = (await db.all('weights')).sort((a, b) => a.date.localeCompare(b.date));
  const last = weights[weights.length - 1];
  const recent = weights.filter(w => w.date >= addDays(t, -28));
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
    const lastTime = done.find(w => w.name === next.name);
    const n = next.exIds.length;
    nextOut = { name: next.name, sub: `${lastTime ? 'Last: ' + niceDate(lastTime.date) : 'Not done yet'} · ${n} exercise${n === 1 ? '' : 's'}` };
  }

  const log = await db.all('foodLog');
  const days = [6, 5, 4, 3, 2, 1, 0].map(i => addDays(t, -i));
  const week = days.map(d => ({
    date: d, letter: 'SMTWTFS'[parseIso(d).getDay()],
    kcal: r(sumNutrients(log.filter(e => e.date === d)).kcal),
    trained: done.some(w => w.date === d),
  }));
  const finished = week.filter(d => d.date < t && d.kcal > 0);
  const weekW = done.filter(w => w.date >= days[0] && w.date <= t);

  // water & supplements widget: only water, creatine and vitamins (when switched on); taps are logged by the widget itself
  const hc = await habitDay(t);
  const habits = activeHabits().filter(x => ['water', 'creatine', 'vitamins'].includes(x.id))
    .map(x => ({ id: x.id, name: x.name, n: hc[x.id] || 0, goal: x.goal, ml: x.ml || 0 }));

  return {
    date: t,
    habits,
    kcal: { eaten: r(tot.kcal), goal: settings.kcal + (await dayBonus(t)).bonus }, // + half of what activities burned
    macros: { p: [r(tot.protein), settings.protein], c: [r(tot.carbs), settings.carbs], f: [r(tot.fat), settings.fat] },
    weight: last ? { kg: last.kg, change, changeLast, today: last.date === t, spark: (recent.length > 1 ? recent : weights.slice(-12)).map(w => w.kg) } : null,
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
