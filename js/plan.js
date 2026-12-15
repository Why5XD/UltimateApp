// Plan ahead (owner 0.26.0): "put tomorrow's meals in ahead of time, then confirm with one tap when you eat them".
// Planned food is kept OUT of the food diary, in IndexedDB kv 'mealPlan' (so it is in every backup):
//   { 'YYYY-MM-DD': [{ id: 'p…', date, meal, foodKey, name, grams, n, unit?, dish?, dishName? }] }
// Nothing planned is counted anywhere (totals, coach, weekly report, widgets) until "✓ Ate it" moves the row into foodLog.
// Every Add on a day after today (Add food, the round +, copy, saved meals, quick add, Log again) goes through putEntry().
import { db, today, addDays } from './core.js';

const KEY = 'mealPlan';
export const isPlanId = id => typeof id === 'string' && id[0] === 'p';
export const isFuture = date => date > today();

// one write at a time: two quick taps must not read the same old list and lose a row
let queue = Promise.resolve();
const withPlans = fn => {
  const run = queue.then(async () => {
    const all = (await db.kv(KEY, {})) || {};
    const out = await fn(all);
    await db.setKv(KEY, all);
    return out;
  });
  queue = run.catch(() => {}); // a failed write must not block the next one
  return run;
};
const readAll = async () => { await queue; return (await db.kv(KEY, {})) || {}; };

let seq = 0;
const newId = () => 'p' + Date.now().toString(36) + (seq++).toString(36);
const clean = r => { const { id, plan, ...rest } = r; return rest; };

export async function planOn(date) { return ((await readAll())[date] || []).map(r => ({ ...r, plan: true })); }
export async function planDays(from = today(), days = 14) {
  const all = await readAll(), out = [];
  for (let i = 0; i < days; i++) { const d = addDays(from, i); if ((all[d] || []).length) out.push([d, all[d].map(r => ({ ...r, plan: true }))]); }
  return out;
}
export function addPlan(row) {
  return withPlans(all => { const r = { ...clean(row), id: newId() }; (all[r.date] ||= []).push(r); return r.id; });
}
export function updatePlan(row) {
  return withPlans(all => { const l = all[row.date] || []; const i = l.findIndex(x => x.id === row.id); if (i >= 0) l[i] = { ...clean(row), id: row.id }; return i >= 0; });
}
export function delPlan(id) {
  return withPlans(all => { for (const d of Object.keys(all)) { const i = all[d].findIndex(x => x.id === id); if (i >= 0) { const [r] = all[d].splice(i, 1); if (!all[d].length) delete all[d]; return r; } } return null; });
}
// Planned → eaten: the row moves into the diary on the day it was planned for. Returns the new diary id (for Undo).
export async function eatPlan(row) {
  const gone = await delPlan(row.id);
  if (!gone) return null; // already eaten (double tap) or deleted
  return db.put('foodLog', clean(gone));
}
// Undo of "Ate it": back into the plan
export async function uneat(foodLogId, row) { await db.del('foodLog', foodLogId); return addPlan(row); }

// Adds a diary row, or a planned row when the day is after today. Returns the id (number = diary, 'p…' = plan).
export const putEntry = row => (row.plan || isFuture(row.date) ? addPlan(row) : db.put('foodLog', clean(row)));
export const saveEntry = row => (row.plan || isPlanId(row.id) ? updatePlan(row) : db.put('foodLog', row));
export const delEntry = id => (isPlanId(id) ? delPlan(id) : db.del('foodLog', id));

// Plans for days more than a week ago are dropped (at start-up); a past day's plan stays visible for a week so it can still be ticked.
export function prunePlans() {
  const cut = addDays(today(), -7);
  return withPlans(all => { for (const d of Object.keys(all)) if (d < cut || !Array.isArray(all[d]) || !all[d].length) delete all[d]; });
}
