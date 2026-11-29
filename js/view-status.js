// Status screen: player card, level, rank, stats and daily quests.
import { h, add, db, fmt, today, settings, saveSettings, levelInfo, rankFor, nextRank, totalXp, syncQuests, playerStats, DAILY_BONUS, num } from './core.js';
import { sheet, bar, field, numInput, toast } from './ui.js';
import { go, refresh } from './app.js';

export async function statusView(root) {
  const date = today();
  const quests = await syncQuests(date);
  const info = levelInfo(await totalXp());
  const rank = rankFor(info.level), nxt = nextRank(info.level);
  const stats = await playerStats();

  add(root, 
    h('section', { class: 'panel player' },
      h('div', { class: 'ptag' }, 'STATUS'),
      h('div', { class: 'player-top' },
        h('div', { class: 'rank-badge', style: { '--rc': rank.color } }, h('b', {}, rank.letter), h('span', {}, 'RANK')),
        h('div', { class: 'grow' },
          h('div', { class: 'pname' }, settings.name),
          h('div', { class: 'ptitle', style: { color: rank.color } }, rank.title),
          h('div', { class: 'plevel' }, 'LEVEL ', h('b', {}, info.level)))),
      h('div', { class: 'xp-row' }, h('span', {}, 'XP'), h('span', {}, `${fmt(info.into)} / ${fmt(info.need)}`)),
      bar(info.into, info.need, 'xp'),
      h('div', { class: 'hint' }, nxt ? `Rank ${nxt.letter} unlocks at level ${nxt.min}` : 'Highest rank reached'),
      h('div', { class: 'stats' },
        [['STR', 'Strength', stats.STR], ['END', 'Endurance', stats.END], ['VIT', 'Vitality', stats.VIT], ['DIS', 'Discipline', stats.DIS]]
          .map(([k, label, v]) => h('div', { class: 'stat', title: label }, h('span', {}, k), h('b', {}, v))))),

    h('section', { class: 'panel' },
      h('div', { class: 'ptag' }, 'DAILY QUESTS', h('span', { class: 'streak' }, `🔥 ${stats.streak} day streak`)),
      quests.list.map(q => h('div', { class: 'quest' + (q.done ? ' done' : '') },
        h('div', { class: 'qbox' }, q.done ? '✓' : ''),
        h('div', { class: 'grow' },
          h('div', { class: 'qtitle' }, q.title, h('span', { class: 'qxp' }, `+${q.xp} XP`)),
          h('div', { class: 'qdesc' }, `${q.desc} · ${fmt(q.cur)} / ${fmt(q.goal)}`),
          bar(q.cur, q.goal, q.done ? 'ok' : '')))),
      h('div', { class: 'quest-bonus' + (quests.allDone ? ' done' : '') }, quests.allDone ? `All quests cleared · +${DAILY_BONUS} XP bonus earned` : `Clear all five for a +${DAILY_BONUS} XP bonus`)),

    h('section', { class: 'quick' },
      h('button', { class: 'btn primary', onclick: () => go('food') }, '+ Log food'),
      h('button', { class: 'btn primary', onclick: () => go('train') }, '+ Train'),
      h('button', { class: 'btn', onclick: () => weighSheet() }, '+ Weigh-in')),

    h('section', { class: 'panel' },
      h('div', { class: 'ptag' }, 'RECORD'),
      h('div', { class: 'facts' },
        fact(stats.workouts, 'workouts'), fact(fmt(stats.volume / 1000, 1) + ' t', 'total lifted'), fact(stats.prs, 'personal records'), fact(fmt(info.total), 'total XP'))));
}
const fact = (v, l) => h('div', { class: 'fact' }, h('b', {}, v), h('span', {}, l));

export async function weighSheet(date = today()) {
  const cur = await db.get('weights', date);
  sheet('Weigh-in', (b, close) => {
    const inp = numInput(cur ? cur.kg : '', { placeholder: 'e.g. 78.4' });
    add(b, field('Body weight (kg)', inp),
      h('button', { class: 'btn primary block', onclick: async () => {
        const kg = num(inp.value);
        if (kg < 20 || kg > 400) return toast('Enter a weight between 20 and 400 kg.', 'warn');
        await db.put('weights', { date, kg });
        await syncQuests(date);
        close(); toast(`Weight logged: ${fmt(kg, 1)} kg`); refresh();
      } }, 'Save'));
    setTimeout(() => inp.focus(), 250);
  });
}

// First launch: name + calorie/macro goals.
export function onboarding() {
  return new Promise(res => {
    sheet('Player registration', (b, close) => {
      const name = h('input', { type: 'text', placeholder: 'Your name', maxLength: 24, value: settings.name === 'Player' ? '' : settings.name });
      const sex = h('select', {}, h('option', { value: 'm' }, 'Male'), h('option', { value: 'f' }, 'Female'));
      const age = numInput('', { placeholder: 'years' }), height = numInput('', { placeholder: 'cm' }), weight = numInput('', { placeholder: 'kg' });
      const act = h('select', {}, [['1.2', 'Mostly sitting'], ['1.375', 'Lightly active'], ['1.55', 'Train 3–5 days a week'], ['1.725', 'Train 6–7 days a week']].map(([v, t]) => h('option', { value: v, selected: v === '1.55' }, t)));
      const goal = h('select', {}, [['-400', 'Lose fat'], ['0', 'Stay the same'], ['300', 'Build muscle']].map(([v, t]) => h('option', { value: v, selected: v === '0' }, t)));
      const finish = async patch => { await saveSettings({ ...patch, name: name.value.trim() || 'Player', onboarded: true }); close(); res(); };
      add(b, 
        h('p', { class: 'lead' }, 'The System has detected a new player. Register to begin leveling.'),
        field('Name', name),
        h('p', { class: 'hint' }, 'Optional: fill these in and the System works out your daily calorie and protein goals. You can change them any time.'),
        h('div', { class: 'grid2' }, field('Sex', sex), field('Age', age), field('Height', height), field('Weight', weight)),
        field('Activity', act), field('Goal', goal),
        h('button', { class: 'btn primary block', onclick: () => {
          const a = num(age.value), hgt = num(height.value), w = num(weight.value);
          if (!a && !hgt && !w) return finish({});
          if (a < 10 || a > 100 || hgt < 100 || hgt > 250 || w < 30 || w > 300) return toast('Check age (years), height (cm) and weight (kg), or clear all three to skip.', 'warn');
          const bmr = 10 * w + 6.25 * hgt - 5 * a + (sex.value === 'm' ? 5 : -161);
          const kcal = Math.round((bmr * num(act.value) + num(goal.value)) / 10) * 10;
          const protein = Math.round(w * 1.8), fat = Math.round(kcal * 0.25 / 9);
          const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
          if (w) db.put('weights', { date: today(), kg: w });
          finish({ kcal, protein, fat, carbs });
        } }, 'Begin'));
    }, { full: true, onClose: () => { if (!settings.onboarded) saveSettings({ onboarded: true }).then(res); } });
  });
}
