// Offline reader for gym programs typed or pasted as text (0.24.0).
// parseProgram(text) -> [{ name, items: [{ name, sets, reps, top, kg, note, per, warm, alt }] }]
//   sets: number | null, reps: number | 'AMRAP' | '30 s' | '10 min' | null (low end of a range), top: high end or null,
//   kg: number | null, per: [reps per set] for pyramids / per-set lists, warm: true for warm-up sets, alt: other names.
// No exercise matching here (that needs the exercise list); the importer matches item.name afterwards.

const DIGITS = { '۰': 0, '۱': 1, '۲': 2, '۳': 3, '۴': 4, '۵': 5, '۶': 6, '۷': 7, '۸': 8, '۹': 9,
  '٠': 0, '١': 1, '٢': 2, '٣': 3, '٤': 4, '٥': 5, '٦': 6, '٧': 7, '٨': 8, '٩': 9 };
const WORDNUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11,
  twelve: 12, fifteen: 15, twenty: 20, tre: 3, seks: 6, otte: 8, tolv: 12, femten: 15 };

export function normText(s) {
  return String(s || '')
    .replace(/[۰-۹٠-٩]/g, d => DIGITS[d])
    .replace(/[٫]/g, '.').replace(/[،]/g, ',').replace(/[٪]/g, '%')
    .replace(/ـ/g, '-')                       // kashida used as a dash
    .replace(/[‐‑‒–—−]/g, '-')
    .replace(/‏|‎|‪|‫|‬|⁦|⁧|⁨|⁩/g, '')
    .replace(/(\d)\s*[×xX*]\s*(?=\d|max|amrap|AMRAP|MAX|Max)/g, '$1x')
    .replace(/(\d)x\s*(?:HS|hs)\s+(\d)/g, '$1x$2')
    .replace(/\r/g, '');
}

const SETW = '(?:sets?|sæt|ست|set|serier|runder|rounds?|دور)';
const REPW = '(?:reps?|repetitions?|gentagelser|gent\\.?|tkrar|تکرار|تایی|ta|rep)';
const SEC = '(?:s|sec|secs|seconds?|sek\\.?|sekunder|ثانیه)';
const MIN = '(?:min|mins|minutes?|minutter|دقیقه)';
const AMRAP = /\b(amrap|max|to failure|til failure|til udmattelse|failure|ta jayi ke)\b|حداکثر|تا ناتوانی|تا جایی که/i;

const DAY_RE = new RegExp([
  '^(day|dag|pas|workout|session|week|uge|træning|program)\\b', '\\b(push|pull|legs?|ben|upper|lower|full ?body|helkrop|overkrop|underkrop|arms?|chest|back|shoulders?|core)\\b(\\s*(power|hypertrophy|strength|styrke))?(\\s*(day|dag|workout|session|træning|pas))?\\s*\\d*\\s*[a-c]?$',
  '^(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mandag|tirsdag|onsdag|torsdag|fredag|lørdag|søndag)\\b',
  '^(روز|جلسه|برنامه|شنبه|یکشنبه|دوشنبه|سه‌?\\s?شنبه|چهارشنبه|پنج‌?\\s?شنبه|جمعه|هفته)'
].join('|'), 'i');
const WEEK_RE = /^(week|uge|هفته)\s*\d*\s*$/i;
const NOTE_RE = /^(notes?|tip|tips|note|obs|husk|bemærk|توجه|نکته|opvarmning|warm-?up|گرم کردن|cool-?down|nedvarmning)(?![a-zæøåآ-ی])\s*:?/i;
const REST_RE = new RegExp(`^(rest|pause|hvile|استراحت)(?![a-zæøå])[^\\d]{0,30}?(\\d+)(?:\\s*(?:-|to|til|تا)\\s*(\\d+))?\\s*(${SEC}|${MIN})?`, 'i');
const GLOBAL_RE = /(alle øvelser|all exercises|every exercise|each exercise|for all|برای هر تمرین|همه (حرکات|تمرین)|هر حرکت)/i;

const num = s => (s == null ? null : +String(s).replace(',', '.'));

function stripLine(l) {
  return l
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '')
    .replace(/^\s*(?:[•●▪◦·*+-]+|\(?[A-Ha-h]?\d{1,2}[.)\]-]|[A-Ha-h]\d?[.)])\s+/, '')
    .replace(/^\s*(?:[A-H]\d?[.):]\s*)/, '')
    .replace(/^\s*(T[123]|tier ?[123])\s*:\s*/i, '')
    .replace(/\s+/g, ' ').trim();
}

// Range "8-12" (Persian programs often write it big first: "15-8") -> [low, high]
function range(a, b) { a = num(a); b = b == null ? null : num(b); if (b != null && b < a) [a, b] = [b, a]; return [a, b === a ? null : b]; }

// Reads the numbers of one exercise line. Returns { sets, reps, top, kg, per, note, start, end } or null.
export function readNumbers(line) {
  const l = normText(line);
  let m, r = null;
  const done = (o, mm) => ({ sets: null, reps: null, top: null, kg: null, per: null, note: '', ...o, start: mm.index, end: mm.index + mm[0].length });
  // per-set lists from apps: "Set 1: 60 kg x 10"
  if ((m = /^\s*set\s*(w|\d+)\s*:\s*(\d+(?:[.,]\d+)?)\s*(kg|lbs?)?\s*x\s*(\d+)/i.exec(l)))
    return done({ sets: 1, reps: +m[4], kg: kgOf(m[2], m[3]), warm: /w/i.test(m[1]) }, m);
  if ((m = /(?:to|til)\s+(?:failure|udmattelse)\s*x\s*(\d+)/i.exec(l))) return done({ sets: +m[1], reps: 'AMRAP' }, m);
  // distance: "Rower 2000m", "3 x 40 m"
  if ((m = /(?:(\d+)\s*x\s*)?(\d+(?:[.,]\d+)?)\s*(m|km|meter)(?![a-zæøå])/i.exec(l))) return done({ sets: m[1] ? +m[1] : 1, note: `${m[2]} ${m[3].toLowerCase() === 'km' ? 'km' : 'm'}` }, m);
  // warm-up with the empty bar: "bar x10"
  if ((m = /\b(?:bar|stang|empty bar)\s*x\s*(\d+)/i.exec(l))) return done({ sets: 1, reps: +m[1], kg: 20, warm: true, note: 'warm-up' }, m);
  // "60x5" = 60 kg x 5 (nobody does 60 sets)
  if ((m = /(?:^|[\s,:])(\d{2,3}(?:[.,]\d+)?)\s*(kg|lbs?)?\s*x\s*(\d{1,2})(?!\d)/i.exec(l)) && num(m[1]) > 15)
    return done({ sets: 1, reps: +m[3], kg: kgOf(m[1], m[2]) }, { index: m.index + (m[0].length - m[0].trimStart().length), 0: m[0].trimStart() });
  // 5/3/1 style: "65% x5, 75% x5, 85% x5+"
  if ((m = /(\d+)\s*%\s*x\s*(\d+)\+?(?:\s*,\s*\d+\s*%\s*x\s*\d+\+?)+/i.exec(l))) {
    const per = [...m[0].matchAll(/%\s*x\s*(\d+)/gi)].map(x => +x[1]);
    const pcts = [...m[0].matchAll(/(\d+)\s*%/g)].map(x => x[1] + ' %').join(', ');
    return done({ sets: per.length, reps: per.join('/') === '5/3/1' ? '5/3/1' : per[0], per: new Set(per).size > 1 && per.join('/') !== '5/3/1' ? per : null, note: `${pcts} of your max${/\+\s*$/.test(m[0]) ? '; last set as many as you can' : ''}` }, m);
  }
  // "4x5, 1x5+" -> 5 sets of 5, last AMRAP
  if ((m = /(\d+)x(\d+)\s*,\s*1x(\d+)\+/i.exec(l)) && m[2] === m[3])
    return done({ sets: +m[1] + 1, reps: +m[2], note: `last set ${m[2]}+` }, m);
  // "3x8-12", "5x5+", "2xAMRAP", "3x30s", "3x10/side"
  if ((m = new RegExp(`(\\d+)(?:-(\\d+))?x\\s*(?:(\\d+)(?:-(\\d+))?(\\+)?(?:\\s*(${SEC}|${MIN})\\b)?|(max|amrap))`, 'i').exec(l))) {
    const [sets] = range(m[1], m[2]);
    if (m[7]) r = { sets, reps: 'AMRAP' };
    else if (m[6]) r = { sets, reps: timeOf(m[3], m[4], m[6]) };
    else { const [lo, hi] = range(m[3], m[4]); r = { sets, reps: lo, top: hi, note: m[5] ? `last set ${lo}+` : '' }; if (m[5] && sets === 1) r.reps = `${lo}+`; }
    if (m[2]) r.note = [r.note, `${m[1]}-${m[2]} sets`].filter(Boolean).join('; ');
    return done(r, m);
  }
  // reps first: "8 reps x 3 sets", "10 reps, 3 sets"
  if ((m = new RegExp(`(\\d+)(?:-(\\d+))?\\s*${REPW}\\s*(?:x|,)?\\s*(\\d+)\\s*${SETW}`, 'i').exec(l))) {
    const [lo, hi] = range(m[1], m[2]); return done({ sets: +m[3], reps: lo, top: hi }, m);
  }
  // "3 sets of 8 to 12 reps", "4 sets x 10", "3 sæt a 12-15", "۳ ست ۱۲ تکرار", "5-3 ست 15-8 تکرار", "3 sets to failure"
  const setRe = new RegExp(`(\\d+|${Object.keys(WORDNUM).join('|')})(?:\\s*(?:-|to|til|تا)\\s*(\\d+))?\\s*${SETW}(?![A-Za-zæøåآ-ی])`, 'iu');
  if ((m = setRe.exec(l))) {
    const s1 = WORDNUM[m[1].toLowerCase()] || m[1];
    const [sets] = range(s1, m[2]);
    const rest = l.slice(m.index + m[0].length);
    r = { sets };
    let mr;
    const repRe = new RegExp(`^\\s*(?:of|x|a|à|af|med|with|med|,|:|-)?\\s*(\\d+|${Object.keys(WORDNUM).join('|')})(?:\\s*(?:-|to|til|تا)\\s*(\\d+))?\\s*(\\+)?\\s*(${REPW}|${SEC}|${MIN})?(?![\\d.,]|\\s*(kg|lbs?|%))`, 'iu');
    if ((mr = repRe.exec(rest))) {
      const a = WORDNUM[mr[1].toLowerCase()] || mr[1];
      if (mr[4] && new RegExp(`^${SEC}$`, 'i').test(mr[4])) r.reps = timeOf(a, mr[2], 's');
      else if (mr[4] && new RegExp(`^${MIN}$`, 'i').test(mr[4])) r.reps = timeOf(a, mr[2], 'min');
      else { const [lo, hi] = range(a, mr[2]); r.reps = lo; r.top = hi; }
      return done({ ...r, note: m[2] ? `${Math.min(m[1], m[2])}-${Math.max(m[1], m[2])} sets` : '' }, { index: m.index, 0: m[0] + mr[0] });
    }
    if (AMRAP.test(rest.slice(0, 30))) r.reps = 'AMRAP';
    return done({ ...r, note: m[2] ? `${Math.min(m[1], m[2])}-${Math.max(m[1], m[2])} sets` : '' }, m);
  }
  // "3 by 15"
  if ((m = /(\d+)\s+by\s+(\d+)/i.exec(l))) return done({ sets: +m[1], reps: +m[2] }, m);
  // pyramids: "12-10-8-6", "15/12/10/8", "12, 10, 8"
  if ((m = /(?:^|\s)(\d{1,2}(?:\s*[-/,]\s*\d{1,2}){2,})(?=\s|$|\()/.exec(l))) {
    const per = m[1].split(/\s*[-/,]\s*/).map(Number);
    if (per.join('/') === '5/3/1') return done({ sets: 3, reps: '5/3/1' }, m);
    return done({ sets: per.length, reps: per[0], per }, m);
  }
  // only reps: "15 reps", "12 تکرار"
  if ((m = new RegExp(`(\\d+)(?:-(\\d+))?\\s*${REPW}(?![A-Za-zæøåآ-ی])`, 'iu').exec(l))) { const [lo, hi] = range(m[1], m[2]); return done({ reps: lo, top: hi }, m); }
  // time only: "10 min", "45 دقیقه", "30s"
  if ((m = new RegExp(`(\\d+)(?:-(\\d+))?\\s*(${MIN}|${SEC})(?![a-zæøå])`, 'iu').exec(l))) return done({ sets: 1, reps: timeOf(m[1], m[2], m[3]) }, m);
  return null;
}

function timeOf(a, b, unit) {
  const u = new RegExp(`^${MIN}$`, 'i').test(unit) ? 'min' : 's';
  return b && +b !== +a ? `${Math.min(a, b)}-${Math.max(a, b)} ${u}` : `${+a} ${u}`;
}
function kgOf(v, unit) {
  const n = num(v);
  if (!(n > 0)) return null;
  return /lb/i.test(unit || '') ? Math.round(n * 0.4536 * 10) / 10 : n;
}

// kg on the line: "@ 60kg", "(80kg)", "75 kg", "+10 kg", "200 lbs", "(30s)" after a dumbbell lift, "(50)"
function readKg(l, after) {
  let m;
  if ((m = /\+?\s*(\d+(?:[.,]\d+)?)\s*(kg|kilo|kilogram|کیلو(?:گرم)?|lbs?|pounds?)\b/i.exec(l))) return { kg: kgOf(m[1], m[2]), m };
  if ((m = /\((\d+(?:[.,]\d+)?)s?\)/.exec(after)) && !/sec|min/.test(after)) return { kg: kgOf(m[1]), m, guess: true };
  return null;
}

function cleanName(s) {
  return s
    .replace(/\((?:[^()]*\d[^()]*)\)/g, ' ')
    .replace(/\s*(?:[-–:|,=@]|\bx\b)\s*$/g, '')
    .replace(/^\s*[-–:|,]\s*/, '')
    .replace(/\s+(?:with|med|af|of|for|to|i)\s*$/i, '')
    .replace(/\s+/g, ' ').trim();
}

function isHeading(raw, l, hasNums) {
  if (hasNums && !/^(day|dag|روز|uge|week|workout|session|pas)\b/i.test(l)) return false;
  if (/:\s*$/.test(raw)) return true;
  if (DAY_RE.test(l)) return true;
  const letters = l.replace(/[^A-Za-zÆØÅæøå]/g, '');
  if (letters.length >= 3 && letters === letters.toUpperCase() && !/^(OHP|RDL|BSS|CGBP|SLDL|DB|BB|KB|EZ|SM)\b/.test(l)) return true;
  return false;
}

// 0.25.0: "rest 90 s" / "rest 2 min" / "rest 60-90 s" in an item's note → seconds for its rest timer (the longer end of a range)
export function restFromNote(note) {
  const m = /(?:^|;\s*)rest (\d+)(?:-(\d+))? (s|min)(?=;|$)/.exec(note || '');
  if (!m) return null;
  const v = Math.max(+m[1], +(m[2] || 0)) * (m[3] === 'min' ? 60 : 1);
  return v >= 10 && v <= 900 ? v : null;
}
export const noteWithoutRest = note => (note || '').split(/;\s*/).filter(x => !/^rest \d+(-\d+)? (s|min)$/.test(x)).join('; ');

export function parseProgram(text) {
  const lines = normText(text).split('\n');
  const days = [];
  let day = null, globalPlan = null, globalRest = null, pending = null, cols = null, skipBullets = false;
  const ensureDay = () => { if (!day) { day = { name: '', items: [] }; days.push(day); } return day; };
  const push = it => { ensureDay().items.push(it); return it; };

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    if (!raw) { pending = null; continue; }
    // spreadsheet paste: "Name<TAB>Sets<TAB>Reps<TAB>Load<TAB>Rest"
    if (raw.includes('\t')) {
      const cols = raw.split('\t').map(c => c.trim());
      if (/^(exercise|øvelse|حرکت|name|navn)$/i.test(cols[0])) { day && (day.cols = cols.map(c => c.toLowerCase())); continue; }
      if (day && day.cols && cols.length >= 2 && /^\d/.test(cols[1] || '')) {
        const at = k => cols[day.cols.findIndex(c => k.test(c))] || '';
        const [lo, hi] = (at(/rep|gent|تکرار/).match(/(\d+)(?:-(\d+))?/) || []).slice(1);
        const kg = at(/load|kg|vægt|belast|وزنه/).match(/(\d+(?:[.,]\d+)?)/);
        const rest = at(/rest|pause|hvile|استراحت/);
        const rr = lo ? range(lo, hi) : [null, null];
        push({ name: cols[0], sets: +(at(/set|sæt|ست/).match(/\d+/) || [null])[0] || null, reps: rr[0], top: rr[1], kg: kg ? num(kg[1]) : null, note: rest ? `rest ${rest}` : '' });
        continue;
      }
      if (cols.filter(Boolean).length <= 2 && !/\d+\s*x/i.test(raw)) { day = { name: cols.filter(Boolean).join(' - '), items: [] }; days.push(day); continue; }
    }
    const l = stripLine(raw);
    if (!l) continue;
    if (!/\d/.test(l) && (l.match(/(^|\s)(ست|تکرار|sets?|reps?|sæt|gentagelser|استراحت|rest|pause|ریتم|tempo)(?=\s|$)/gi) || []).length >= 2) {
      cols = [...l.matchAll(/(ست|تکرار|sets?|reps?|sæt|gentagelser|استراحت|rest|pause|hvile|ریتم|tempo)/gi)].map(x => /ست|set|sæt/i.test(x[1]) && !/استراحت/.test(x[1]) ? 'sets' : /تکرار|rep|gent/i.test(x[1]) ? 'reps' : /ریتم|tempo/i.test(x[1]) ? 'tempo' : 'rest')
        .filter((c, k, a) => a.indexOf(c) === k);
      continue;
    }
    if (cols) {
      const m = /^(.*?[^\d\s-])\s+((?:[\d.]+(?:-[\d.]+)*\s*){2,})$/.exec(l);
      if (m) {
        const vals = m[2].trim().split(/\s+/), it = base(cleanName(m[1]));
        cols.forEach((c, k) => {
          const v = vals[k]; if (!v) return;
          const [a, b] = v.split('-');
          if (c === 'sets') { const [lo, hi] = range(a, b); it.sets = lo; if (hi) it.note = [it.note, `${lo}-${hi} sets`].filter(Boolean).join('; '); }
          else if (c === 'reps') { const [lo, hi] = range(a, b); it.reps = lo; it.top = hi; }
          else if (c === 'tempo') it.note = [it.note, `tempo ${/[آ-ی]/.test(raw) ? v.split('-').reverse().join('-') : v}`].filter(Boolean).join('; ');
          else it.note = [it.note, `rest ${v} s`].filter(Boolean).join('; ');
        });
        push(it); continue;
      }
    }
    if (WEEK_RE.test(l) || /^(5\/3\/1|gzclp|program|træningsprogram|basis)/i.test(l) && !readNumbers(l)) {
      if (!days.length || (day && !day.items.length)) continue;
      continue;
    }
    // rest lines
    const rm = REST_RE.exec(l);
    if (rm && l.length < 60) { const note = `rest ${rm[2]}${rm[3] ? '-' + rm[3] : ''} ${new RegExp(`^${MIN}$`, 'i').test(rm[4] || '') ? 'min' : 's'}`; const last = day && day.items[day.items.length - 1]; if (last) last.note = [last.note, note].filter(Boolean).join('; '); else globalRest = note; continue; }
    // global rule: "Alle øvelser udføres med 3 sæt a 12-15 gentagelser"
    if (GLOBAL_RE.test(l)) { const g = readNumbers(l); if (g) { globalPlan = g; for (const d of days) for (const it of d.items) if (it.sets == null && it.reps == null) Object.assign(it, { sets: g.sets, reps: g.reps, top: g.top }); continue; } }
    if (NOTE_RE.test(l)) {
      const restL = l.replace(NOTE_RE, '').trim(), rn = restL && readNumbers(restL);
      const nm = rn && cleanName(restL.slice(0, rn.start) + ' ' + restL.slice(rn.end));
      pending = null;
      if (!restL) skipBullets = true;
      if (nm && nm.length >= 3 && /warm|opvarm|گرم/i.test(l) && restL.length < 50) { for (const it of oneLine(restL)) push({ ...it, warm: true, note: [it.note, 'warm-up'].filter(Boolean).join('; ') }); }
      continue;
    }
    if (skipBullets && /^\s*[•●▪◦·*-]/.test(raw)) continue;
    skipBullets = false;

    const nums = readNumbers(l);
    // app per-set lines "Set 1: 60 kg x 10" under a name
    if (nums && /^set\s*(w|\d+)\s*:/i.test(l) && pending) {
      const last = pending.parts || (pending.parts = []);
      last.push({ reps: nums.reps, kg: nums.kg, warm: !!nums.warm });
      pending.sets = last.filter(p => !p.warm).length; pending.reps = last.find(p => !p.warm)?.reps ?? nums.reps;
      const kgs = last.filter(p => !p.warm).map(p => p.kg);
      pending.kg = kgs.length ? Math.max(...kgs) : nums.kg;
      continue;
    }
    // "4–5 sets" / "6-10 reps" / "AMRAP" lines under a name line (web tables)
    if (pending && (nums && nums.start === 0 && cleanName(l.slice(nums.end)) === '' || AMRAP.test(l) && l.length < 16)) {
      if (nums) { if (nums.sets != null) pending.sets = nums.sets; if (nums.reps != null) { pending.reps = nums.reps; pending.top = nums.top; } if (nums.note) pending.note = [pending.note, nums.note].filter(Boolean).join('; '); }
      else pending.reps = 'AMRAP';
      continue;
    }
    // heading?
    const head = l.replace(/:\s*$/, '');
    const colon = /^([^:]{2,40}):\s*(.+)$/.exec(l);
    const nextL = nextLine(lines, i), nextN = nextL && readNumbers(nextL);
    const numsOnly = nextN && cleanName(nextL.slice(0, nextN.start) + ' ' + nextL.slice(nextN.end)).replace(/\b(sets?|reps?|sæt|ست|تکرار)\b/gi, '').trim() === '';
    const nextIsCols = nextL && !/\d/.test(nextL) && (nextL.match(/(^|\s)(ست|تکرار|sets?|reps?|sæt|gentagelser)(?=\s|$)/gi) || []).length >= 2;
    const blockStart = i === 0 || !lines[i - 1].trim() || (day && !day.items.length);
    const bare = l.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    const bareHead = nums && !readNumbers(bare) && isHeading(raw, bare, false);
    if (bareHead || !nums && !numsOnly && (isHeading(raw, l, false) || nextIsCols || blockStart && nextN && !globalPlan && !/^set\s*(w|\d)/i.test(nextL))) {
      const nm = (bareHead ? bare : head).replace(/:\s*$/, '').replace(/\s*-\s*(uge|week)\s*\d+\s*$/i, '').trim();
      if (day && !day.items.length && day.name) day.name += ' – ' + nm; else { day = { name: nm, items: [] }; days.push(day); }
      pending = null; continue;
    }
    if (colon && !readNumbers(colon[1]) && DAY_RE.test(colon[1]) && !readNumbers(colon[2])) { day = { name: l, items: [] }; days.push(day); pending = null; continue; }

    if (!nums) {
      // a bare name: either a web-table name (numbers on the next lines), a global-rule program, or "2 sets" missing
      const it = push(base(cleanName(l)));
      if (globalPlan) Object.assign(it, { sets: globalPlan.sets, reps: globalPlan.reps, top: globalPlan.top });
      pending = it;
      continue;
    }
    pending = null;
    // a whole sentence of several exercises: split on "then", ",", ";" when each part has numbers
    const parts = splitParts(l);
    for (const p of parts) {
      for (const it of oneLine(p)) push(it);
    }
    if (parts.length === 1) pending = day && day.items[day.items.length - 1];
    if (pending && pending.sets != null) pending = null;
  }
  for (const d of days) {
    // app exports: collapse per-set parts into items
    d.items = d.items.flatMap(it => it.parts ? expandParts(it) : [it]);
    for (const it of d.items) { delete it.parts; if (globalRest && !/rest/.test(it.note || '')) it.note = [it.note, globalRest].filter(Boolean).join('; '); }
    delete d.cols;
  }
  return days.filter(d => d.items.length);
}

function skipNote() {}
function nextLine(lines, i) { for (let k = i + 1; k < lines.length; k++) { const t = stripLine(lines[k].trim()); if (t) return t; if (!lines[k].trim()) return null; } return null; }

function base(name) { return { name, sets: null, reps: null, top: null, kg: null, note: '' }; }

function expandParts(it) {
  const out = [];
  for (const p of it.parts) {
    const last = out[out.length - 1];
    if (last && !p.warm && !last.warm && last.reps === p.reps && last.kg === p.kg) { last.sets++; continue; }
    out.push({ ...base(it.name), sets: 1, reps: p.reps, kg: p.kg, warm: p.warm || undefined, note: p.warm ? 'warm-up' : '' });
  }
  return out;
}

function splitParts(l) {
  if (!/\b(then|og så|derefter|بعد)\b|[,;]/.test(l)) return [l];
  let bits = l.split(/\s*(?:\bthen\b|\bog så\b|\bderefter\b|\bبعد\b|;|,(?!\s*\d+\s*(?:x|\+|kg|s\b|$)))\s*/i).map(s => s.trim()).filter(Boolean);
  bits = bits.reduce((a, b) => { if (a.length && /^(rest|pause|hvile|tempo|rpe|rir|last|sidste|light|heavy|each|per|pr\.|\+|@|استراحت)/i.test(b)) a[a.length - 1] += ', ' + b; else a.push(b); return a; }, []);
  if (bits.length < 2) return [l];
  const named = bits.filter(b => /[A-Za-zÆØÅæøåآ-ی]{3}/.test(b.replace(/\b(sets?|reps?|of|x|kg|sæt|ست|تکرار|each|superset|rpe|rir|top|back-?off|warm|up|bar|kg|lbs|set)\b/gi, '')));
  if (!(bits.every(b => readNumbers(b) || /^finish|however/i.test(b)) && named.length >= 1 && readNumbers(bits[0]))) return [l];
  if (named.length < 2 && bits.slice(1).every(b => !readNumbers(b).start)) {   // "Bench 1x5 @ RPE 8, then 3x5 @ -10%", "Squat: bar x10, 60x5, 3x5 @ 100kg"
    const n0 = readNumbers(bits[0]); const name = cleanName(bits[0].slice(0, n0.start));
    return name ? [bits[0], ...bits.slice(1).map(b => name + ' ' + b)] : [l];
  }
  return named.length >= 2 ? bits : [l];
}

// One exercise line (may hold "A SS B" supersets, "A OR B" alternatives, "+ drop set" notes)
const LABEL = /^(finisher|reverse pyramid|pyramid|cardio|kondition|superset|supersæt|tri-?set|giant set|circuit|سوپرست|تری ست|جاینت ست)([^:]{0,30}):\s*/i;
function oneLine(l) {
  const lab = LABEL.exec(l);
  if (lab) {
    const body = l.slice(lab[0].length);
    const rounds = /(\d+)\s*(?:rounds?|runder|دور|sets?|sæt)/i.exec(lab[2]);
    const parts = body.split(/\s+\+\s+(?!(?:drop|دراپ))/);
    const tag = /super|سوپر/i.test(lab[1]) ? 'superset' : /tri|تری/i.test(lab[1]) ? 'tri-set' : /giant|جاینت|circuit/i.test(lab[1]) ? 'circuit' : '';
    if (parts.length > 1) return parts.flatMap(p => {
      const n = readNumbers(p);
      if (!n && rounds) return [{ ...base(cleanName(p)), sets: +rounds[1], note: tag }];
      const m = !n && /^(.*\D)\s(\d+)$/.exec(p.trim());
      if (m) return [{ ...base(cleanName(m[1])), sets: rounds ? +rounds[1] : null, reps: +m[2], note: tag }];
      return oneLine(p).map(it => ({ ...it, sets: it.sets == null || (rounds && it.sets === 1 && typeof it.reps === 'string') ? (rounds ? +rounds[1] : it.sets) : it.sets, note: [it.note, tag].filter(Boolean).join('; ') }));
    });
    if (readNumbers(body)) return oneLine(body).map(it => ({ ...it, note: [it.note, tag].filter(Boolean).join('; ') }));
  }
  // supersets written on one line: "3x8-12 triceps pushdowns SS 3x15-20 lateral raises", "rope pushdowns + overhead ext superset 3x12 each"
  const ss = l.split(/\s+(?:SS|superset|supersæt|سوپرست)\s+(?:med|with|و)?\s*/i);
  if (ss.length > 1 && ss.every(p => readNumbers(p)) && ss.every(p => /[A-Za-zÆØÅæøåآ-ی]{3}/.test(p))) return ss.flatMap(p => oneLine(p)).map(it => ({ ...it, note: [it.note, 'superset'].filter(Boolean).join('; ') }));
  const ssw = /^(.+?)\s*\+\s*(.+?)\s+(?:superset|supersæt|سوپرست)\s+(\d.*)$/i.exec(l);
  if (ssw) return [oneLine(`${ssw[1]} ${ssw[3]}`), oneLine(`${ssw[2]} ${ssw[3]}`)].flat().map(it => ({ ...it, note: [it.note, 'superset'].filter(Boolean).join('; ') }));

  const lp = l.replace(/\([^()]*\)/g, m => ' '.repeat(m.length));
  const n = readNumbers(lp) || readNumbers(l);
  if (!n) return [base(cleanName(l))];
  const before = l.slice(0, n.start), after = l.slice(n.end);
  let name = cleanName(before);
  let tail = after;
  if (!name || name.length < 2) {          // numbers first ("3x8-12 Pulldowns OR Pullups")
    const nm = /^\s*([^(@\d,][^(@,]*?)(?:\s*\((.*)\)|\s+@|\s*,|\s+(?:rest|pause|tempo|RPE|RIR|\+|each|per|e\/s|ea)\b|$)/i.exec(after);
    name = cleanName(nm ? nm[1] : after);
    tail = nm ? after.slice(nm[0].length - (nm[2] != null ? nm[0].length - nm[0].indexOf('(') : 0)) : '';
  }
  const it = { ...base(name), sets: n.sets, reps: n.reps, top: n.top, kg: n.kg, note: n.note || '' };
  if (n.per) it.per = n.per;
  // kg
  if (it.kg == null && (l.match(/\d\s*(kg|lbs?)\b/gi) || []).length < 2) {
    const k = readKg(l.slice(n.start), after);
    if (k && k.kg) {
      const isDb = /\b(db|dumbbell|håndvægt)/i.test(name) || /دمبل/.test(name);
      if (!k.guess || isDb || /\(\d+(?:[.,]\d+)?\)/.test(after)) it.kg = k.kg;
    }
  }
  // alternatives
  const alt = name.split(/\s+(?:or|OR|eller|یا)\s+/);
  if (alt.length > 1) { it.name = alt[0].trim(); it.alt = alt.slice(1).map(s => s.trim()); }
  const altP = /\((?:eller|or|alternate with|alt\.?)\s+([^)]+)\)/i.exec(l);
  if (altP) (it.alt = it.alt || []).push(altP[1].replace(/\s*\d.*$/, '').trim());
  // extra notes
  const notes = [];
  const t = l.slice(n.start);
  let m;
  if ((m = /@\s*RPE\s*([\d.-]+)|RPE\s*([\d.-]+)/i.exec(t))) notes.push(`RPE ${m[1] || m[2]}`);
  if ((m = /RIR\s*([\d-]+)|([\d-]+)\s*RIR/i.exec(t))) notes.push(`RIR ${m[1] || m[2]}`);
  if ((m = /(\d+)\s*%/.exec(t)) && !/heart|puls|ضربان/i.test(t)) notes.push(`${m[1]} %`);
  if ((m = /tempo\s*([\d-]{3,7})|ریتم\s*([\d-]{3,7})/i.exec(t))) notes.push(`tempo ${m[1] || m[2]}`);
  if (/drop ?s(et|æt)|dropsæt|دراپ|drops?\b/i.test(t)) notes.push('drop set');
  if (/rest-?pause/i.test(t)) notes.push('rest-pause');
  if (/each (side|leg|arm)|per (side|leg|arm)|\/(side|leg|arm)|\be\/s\b|\bea\b|pr\.? (side|ben|arm)|hver side|\bhs\b|هر (پا|طرف|دست)/i.test(t + ' ' + name)) notes.push('each side');
  if ((m = /\brest\s*(\d+(?:-\d+)?)\s*(s|sec|min)/i.exec(t)) || (m = /(?:pause|hvile)\s*(\d+(?:-\d+)?)\s*(sek|s|min)/i.exec(t))) notes.push(`rest ${m[1]} ${/min/.test(m[2]) ? 'min' : 's'}`);
  if (/warm-?up|opvarmning|گرم کردن/i.test(t)) notes.push('warm-up');
  if ((m = /(\d+)\s*m\b(?!in)/.exec(t)) && !it.reps) notes.push(`${m[1]} m`);
  it.name = it.name.replace(/\s*\b(each (side|leg|arm)|per (side|leg|arm)|e\/s|ea)\b\s*$/i, '').trim();
  it.note = [...new Set([it.note, ...notes].filter(Boolean))].join('; ');
  return [it];
}
