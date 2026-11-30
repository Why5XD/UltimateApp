// Animated stick figures for exercises that have no drawing (owner's choice, 0.9.1).
// Each exercise is sorted into a movement pattern (squat, bench press, curl, row...). A pattern gives two poses,
// "relaxed" and "tensed", plus props (bench, bar, floor) and where the equipment sits. The figure is drawn
// side-on, facing right, as black lines on white (like the drawings, so dark mode can invert it); the body
// parts of the worked muscles are red. Poses are solved with two-bone IK so arms and legs keep their length,
// and the animation is SVG <animate> (no script), so it also plays inside an <img>.

const L = { torso: 52, neck: 7, head: 10, ua: 28, fa: 27, th: 42, sh: 40, foot: 13 };
const FLOOR = 200;
const rad = d => (d * Math.PI) / 180;
const dir = (a, len) => [Math.cos(rad(a)) * len, Math.sin(rad(a)) * len];
const addv = (p, v) => [p[0] + v[0], p[1] + v[1]];

// Joint between root and target with bone lengths l1, l2; prefer = 'down' | 'up' | 'front' | 'back'.
function ik(root, target, l1, l2, prefer) {
  let dx = target[0] - root[0], dy = target[1] - root[1], d = Math.hypot(dx, dy) || 0.001;
  const max = l1 + l2 - 0.5;
  if (d > max) { dx *= max / d; dy *= max / d; d = max; }
  const a = Math.atan2(dy, dx), c = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))), b = Math.acos(c);
  const j1 = [root[0] + Math.cos(a + b) * l1, root[1] + Math.sin(a + b) * l1], j2 = [root[0] + Math.cos(a - b) * l1, root[1] + Math.sin(a - b) * l1];
  const score = j => (prefer === 'down' ? j[1] : prefer === 'up' ? -j[1] : prefer === 'back' ? -j[0] : j[0]);
  const joint = score(j1) >= score(j2) ? j1 : j2;
  const end = [root[0] + dx, root[1] + dy];
  return [joint, end];
}

// pose: { hip, torso (deg, 0 = right, -90 = up), hand / handFar (relative to shoulder) or handAbs / handFarAbs,
//         foot / footFar (absolute) or footRel / footFarRel (relative to hip), footAng, elbow, knee }
function solve(p) {
  const hip = p.hip, sh = addv(hip, dir(p.torso, L.torso)), neck = addv(sh, dir(p.torso, L.neck)), head = addv(neck, dir(p.torso, L.head));
  const hand = k => p[k + 'Abs'] || addv(sh, p[k] || [2, L.ua + L.fa - 2]);
  const foot = k => p[k] || addv(hip, p[k + 'Rel'] || [3, L.th + L.sh - 2]);
  const [elN, wrN] = ik(sh, hand('hand'), L.ua, L.fa, p.elbow || 'down');
  const [elF, wrF] = ik(sh, p.handFar || p.handFarAbs ? hand('handFar') : hand('hand'), L.ua, L.fa, p.elbowFar || p.elbow || 'down');
  const [knN, anN] = ik(hip, foot('foot'), L.th, L.sh, p.knee || 'front');
  const [knF, anF] = ik(hip, p.footFar || p.footFarRel ? foot('footFar') : foot('foot'), L.th, L.sh, p.kneeFar || p.knee || 'front');
  const fa = p.footAng ?? 0, faF = p.footAngFar ?? fa;
  return { hip, sh, head, elN, wrN, elF, wrF, knN, anN, knF, anF, toeN: addv(anN, dir(fa, L.foot)), toeF: addv(anF, dir(faF, L.foot)) };
}
const lerp = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => lerp(v, b[i], t)) : typeof a === 'number' ? a + (b - a) * t : t < 0.5 ? a : b);
function mix(p, q, t) { const o = {}; for (const k of new Set([...Object.keys(p), ...Object.keys(q)])) o[k] = p[k] === undefined ? q[k] : q[k] === undefined ? p[k] : lerp(p[k], q[k], t); return o; }

/* ---------- movement patterns ---------- */
const STAND = { hip: [100, 112], torso: -90, foot: [104, FLOOR], footFar: [98, FLOOR] };
const SEAT = { hip: [96, 150], torso: -92, foot: [140, FLOOR], footFar: [134, FLOOR], seat: [60, 106, 152] };
const st = (o = {}) => ({ ...STAND, ...o });
const P = {
  squat: f => ({ a: st({ hand: f.front ? [16, 2] : [-6, 4], elbow: f.front ? 'down' : 'down' }),
    b: st({ hip: [80, 150], torso: -58, hand: f.front ? [16, 2] : [-6, 4] }), floor: 1, gear: 'hand' }),
  lunge: () => ({ a: st({ hand: [3, 52] }), b: { hip: [100, 150], torso: -88, foot: [140, FLOOR], footFar: [64, FLOOR], footAngFar: 40, hand: [3, 52] }, floor: 1, gear: 'hand' }),
  hinge: () => ({ a: st({ hand: [3, 53] }), b: st({ hip: [74, 124], torso: -18, hand: [3, 53] }), floor: 1, gear: 'hand' }),
  swing: () => ({ a: st({ hip: [76, 126], torso: -28, hand: [-10, 50] }), b: st({ hand: [52, 4], elbow: 'down' }), floor: 1, gear: 'hand' }),
  olympic: f => ({ a: st({ hip: [76, 128], torso: -30, hand: [3, 53] }), b: st({ hand: f.overhead ? [3, -53] : [16, 2], elbow: f.overhead ? 'back' : 'down' }), floor: 1, gear: 'hand' }),
  calf: () => ({ a: st({ hand: [3, 52] }), b: st({ hip: [98, 102], foot: [100, FLOOR - 10], footFar: [94, FLOOR - 10], footAng: 42, hand: [3, 52] }), floor: 1, gear: 'hand' }),
  jump: () => ({ a: st({ hip: [94, 144], torso: -62, hand: [-8, 48] }), b: st({ hip: [100, 82], foot: [104, FLOOR - 32], footFar: [98, FLOOR - 32], footAng: 50, hand: [10, -50], elbow: 'back' }), floor: 1 }),
  run: () => ({ a: st({ hip: [100, 108], foot: [132, FLOOR - 4], footFar: [72, FLOOR - 14], footAngFar: 50, hand: [-18, 40], handFar: [26, 18] }),
    b: st({ hip: [100, 108], foot: [72, FLOOR - 14], footAng: 50, footFar: [132, FLOOR - 4], footAngFar: 0, hand: [26, 18], handFar: [-18, 40] }), floor: 1 }),
  curl: f => ({ a: (f.seated ? { ...SEAT } : st()), b: null, arms: [[2, 53], [20, 6]], elbow: 'down', floor: !f.seated, gear: 'hand', cable: f.cable && [150, FLOOR - 6] }),
  triceps: f => f.overhead ? ({ a: f.seated ? { ...SEAT } : st(), arms: [[-18, -16], [4, -53]], elbow: 'up', floor: !f.seated, gear: 'hand' })
    : ({ a: st({ hip: [100, 114], torso: -80 }), arms: [[20, 8], [6, 52]], elbow: 'down', floor: 1, gear: 'hand', cable: f.cable && [124, 16] }),
  raise: f => ({ a: f.seated ? { ...SEAT } : st(), arms: [[3, 53], [52, -2]], elbow: 'down', floor: !f.seated, gear: 'hand', cable: f.cable && [70, FLOOR - 6] }),
  ohp: f => ({ a: f.seated ? { ...SEAT } : st(), arms: [[12, -2], [3, -53]], elbow: 'down', floor: !f.seated, gear: 'hand' }),
  uprightrow: () => ({ a: st(), arms: [[6, 50], [10, 4]], elbow: 'up', floor: 1, gear: 'hand' }),
  shrug: () => ({ a: st({ hand: [2, 53] }), b: st({ hip: [100, 108], hand: [2, 53] }), floor: 1, gear: 'hand' }),
  row: f => f.seated ? ({ a: { hip: [70, 176], torso: -88, foot: [150, 186], footFar: [146, 186], knee: 'up', seat: [40, 110, 178] }, arms: [[50, 8], [8, 26]], elbow: 'back', gear: 'hand', cable: [192, 176] })
    : ({ a: st({ hip: [80, 126], torso: -22 }), arms: [[3, 53], [-14, 24]], elbow: 'up', floor: 1, gear: 'hand', cable: f.cable && [150, FLOOR - 6] }),
  facepull: () => ({ a: st(), arms: [[52, -6], [8, -10]], elbow: 'back', floor: 1, gear: 'hand', cable: [192, 70] }),
  pulldown: () => ({ a: { ...SEAT, torso: -96 }, arms: [[6, -53], [14, -6]], elbow: 'down', gear: 'hand', cable: [108, 8] }),
  pullup: () => ({ a: { hip: [100, 128], torso: -90, handAbs: [112, 24], footRel: [-8, 70], knee: 'back' }, b: { hip: [100, 94], torso: -90, handAbs: [112, 24], footRel: [-8, 70], knee: 'back' }, elbow: 'down', bar: 24 }),
  dip: () => ({ a: { hip: [104, 112], torso: -92, handAbs: [110, 112], footRel: [-26, 66], knee: 'front' }, b: { hip: [102, 138], torso: -78, handAbs: [110, 112], footRel: [-26, 66], knee: 'front' }, elbow: 'back', bars: 112 }),
  pushup: () => ({ a: { hip: [96, 166], torso: -12, handAbs: [150, FLOOR], foot: [20, FLOOR], footAng: 70, knee: 'down' }, b: { hip: [96, 182], torso: -4, handAbs: [150, FLOOR], foot: [20, FLOOR], footAng: 70, knee: 'down' }, elbow: 'back', floor: 1 }),
  plank: () => ({ a: { hip: [96, 178], torso: -8, handAbs: [146, FLOOR], foot: [18, FLOOR], footAng: 70, knee: 'down', elbow: 'back' }, b: { hip: [96, 174], torso: -8, handAbs: [146, FLOOR], foot: [18, FLOOR], footAng: 70, knee: 'down', elbow: 'back' }, floor: 1 }),
  bench: f => { const t = f.incline ? -150 : f.decline ? 168 : 180;
    return { a: { hip: [112, 150], torso: t, foot: [150, FLOOR], footFar: [146, FLOOR] }, arms: [[8, -10], [2, -54]], elbow: 'down', bench: [46, 130, 154, t], gear: 'hand', floor: 1 }; },
  fly: f => { const t = f.incline ? -150 : 180;
    return f.cable && !f.lying ? { a: st({ torso: -80 }), arms: [[-20, 30], [44, 18]], elbow: 'down', floor: 1, gear: 'hand', cable: [40, 30] }
      : { a: { hip: [112, 150], torso: t, foot: [150, FLOOR], footFar: [146, FLOOR] }, arms: [[-8, 6], [2, -54]], elbow: 'down', bench: [46, 130, 154, t], gear: 'hand', floor: 1 }; },
  crunch: () => ({ a: { hip: [100, 190], torso: 182, foot: [150, FLOOR], footFar: [146, FLOOR], knee: 'up', hand: [-6, -10], elbow: 'up' },
    b: { hip: [100, 190], torso: 214, foot: [150, FLOOR], footFar: [146, FLOOR], knee: 'up', hand: [-6, -10], elbow: 'up' }, floor: 1 }), // 214 = -146 turned the short way
  legraise: f => f.hanging ? ({ a: { hip: [100, 154], torso: -90, handAbs: [104, 46], footRel: [2, 80] }, b: { hip: [100, 154], torso: -90, handAbs: [104, 46], footRel: [70, -6] }, elbow: 'down', bar: 46 })
    : ({ a: { hip: [96, 192], torso: 182, footRel: [80, 2], hand: [10, 20] }, b: { hip: [96, 192], torso: 182, footRel: [12, -78], hand: [10, 20] }, floor: 1 }),
  bridge: () => ({ a: { hip: [96, 190], torso: 184, foot: [150, FLOOR], footFar: [146, FLOOR], knee: 'up', hand: [30, 18] }, b: { hip: [104, 160], torso: 196, foot: [150, FLOOR], footFar: [146, FLOOR], knee: 'up', hand: [30, 18] }, floor: 1 }),
  legpress: () => ({ a: { hip: [70, 150], torso: -136, foot: [118, 128], footFar: [114, 128], knee: 'up', hand: [24, 30] }, b: { hip: [70, 150], torso: -136, foot: [150, 106], footFar: [146, 106], knee: 'up', hand: [24, 30] }, plate: 1, seat: [40, 96, 152] }),
  legext: () => ({ a: { ...SEAT, foot: [132, FLOOR - 4], footFar: [128, FLOOR - 4], hand: [20, 40] }, b: { ...SEAT, foot: [174, 146], footFar: [170, 146], hand: [20, 40] } }),
  legcurl: () => ({ a: { hip: [96, 150], torso: 180, footRel: [80, 0], hand: [-8, 18] }, b: { hip: [96, 150], torso: 180, footRel: [30, -54], knee: 'down', hand: [-8, 18] }, bench: [30, 132, 154, 180] }),
  twist: f => ({ a: st({ hand: [-24, 44] }), b: st({ hand: [44, -34] }), floor: 1, gear: 'hand', cable: f.cable && [190, 30] }),
};

/* ---------- sorting an exercise into a pattern ---------- */
const RULES = [
  [/pull[- ]?up|chin[- ]?up|muscle[- ]?up/, 'pullup'], [/pull[- ]?down/, 'pulldown'],
  [/hanging.*(leg|knee) raise|hanging pike|toes to bar|knee raise.*hang/, 'legraise', { hanging: 1 }], [/\bdips?\b/, 'dip'],
  [/push[- ]?up|pushup|press[- ]?up/, 'pushup'], [/plank|hollow|l-sit|bird dog|dead bug/, 'plank'],
  [/leg press|sled press/, 'legpress'], [/leg extension|knee extension/, 'legext'], [/leg curl|hamstring curl|glute[- ]ham|nordic/, 'legcurl'],
  [/calf|calves|heel raise|toe raise/, 'calf'], [/hip thrust|glute bridge|\bbridge\b|hip lift|pelvic tilt|hip extension/, 'bridge'],
  [/lunge|split squat|step[- ]?up|bulgarian/, 'lunge'], [/front squat|goblet|zercher/, 'squat', { front: 1 }], [/squat|pistol|thruster|wall sit|sit squat/, 'squat'],
  [/snatch|jerk/, 'olympic', { overhead: 1 }], [/clean/, 'olympic'], [/swing/, 'swing'],
  [/deadlift|good morning|romanian|stiff[- ]leg|hyperextension|back extension|rack pull|pull through|superman|reverse hyper/, 'hinge'],
  [/upright.*row/, 'uprightrow'], [/face pull|rear delt|reverse fly|reverse flye|pull[- ]?apart|external rotation|internal rotation/, 'facepull'],
  [/seated.*row|cable row|row.*seated|rowing machine/, 'row', { seated: 1 }], [/\brow/, 'row'], [/shrug/, 'shrug'],
  [/fly|flye|crossover|pec deck|butterfly/, 'fly'],
  [/bench press|floor press|chest press|(incline|decline).*press|press.*(incline|decline)|close[- ]grip.*press|board press|pin press|spoto/, 'bench'],
  [/skull ?crusher|french press|overhead.*(tricep|extension)|tricep.*overhead|lying tricep|tate press|jm press/, 'triceps', { overhead: 1 }],
  [/pushdown|push-down|kickback|tricep/, 'triceps'], [/curl/, 'curl'],
  [/lateral raise|side lateral|front raise|\braise/, 'raise'], [/press|jerk/, 'ohp'],
  [/leg raise|flutter|scissor|knee tuck|jackknife|v-up|reverse crunch/, 'legraise'], [/crunch|sit[- ]?up|ab roll|rollout|toe touch/, 'crunch'],
  [/twist|rotation|chop|russian|oblique|side bend|windmill|landmine/, 'twist'],
  [/jump|hop|bound|burpee|skater|tuck|plyo|depth/, 'jump'],
  [/run|sprint|jog|walk|carry|farmer|march|climb|stair|bike|bicycl|cycling|elliptical|jumping jack|rope|treadmill|skip/, 'run'],
];
const BY_MUSCLE = { quadriceps: 'squat', hamstrings: 'hinge', glutes: 'bridge', calves: 'calf', chest: 'bench', shoulders: 'ohp', triceps: 'triceps', biceps: 'curl',
  forearms: 'curl', lats: 'pulldown', 'middle back': 'row', 'lower back': 'hinge', traps: 'shrug', neck: 'shrug', abdominals: 'crunch', adductors: 'lunge', abductors: 'lunge' };
const BY_CATEGORY = { plyometrics: 'jump', cardio: 'run', 'olympic weightlifting': 'olympic', strongman: 'hinge' };
const EQUIP = { barbell: 'barbell', 'e-z curl bar': 'barbell', dumbbell: 'dumbbell', kettlebells: 'kettlebell', cable: 'cable', bands: 'band', 'medicine ball': 'medball', 'exercise ball': 'ball', machine: 'machine' };
// e: { name, category?, equipment?, primaryMuscles? (free-exercise-db words) }
export function stickSpec(e) {
  const n = String(e.name || '').toLowerCase(), eq = EQUIP[String(e.equipment || '').toLowerCase()] || (/dumbbell/.test(n) ? 'dumbbell' : /barbell/.test(n) ? 'barbell' : /kettlebell/.test(n) ? 'kettlebell' : /cable/.test(n) ? 'cable' : /band/.test(n) ? 'band' : '');
  const f = { seated: /seated|sitting/.test(n), incline: /incline/.test(n), decline: /decline/.test(n), lying: /lying|prone|supine/.test(n), cable: eq === 'cable' || /cable/.test(n) };
  let pattern = null;
  for (const [re, p, extra] of RULES) if (re.test(n)) { pattern = p; Object.assign(f, extra || {}); break; }
  if (!pattern) pattern = BY_CATEGORY[e.category] || BY_MUSCLE[(e.primaryMuscles || [])[0]] || 'squat';
  return { pattern, equip: eq, f };
}

/* ---------- drawing ---------- */
const MUSCLE_PARTS = { quadriceps: ['th'], hamstrings: ['th'], glutes: ['th'], adductors: ['th'], abductors: ['th'], calves: ['shin'], biceps: ['ua'], triceps: ['ua'],
  forearms: ['fa'], forearm: ['fa'], hamstring: ['th'], gluteal: ['th'], adductor: ['th'], chest: ['torso'], abs: ['torso'], obliques: ['torso'], upper_back: ['torso'], lower_back: ['torso'], trapezius: ['torso', 'neck'], front_deltoids: ['delt'], back_deltoids: ['delt'], abdominals: ['torso'], lats: ['torso'], 'middle back': ['torso'], 'lower back': ['torso'], traps: ['torso', 'neck'], neck: ['neck'], shoulders: ['delt'] };
const INK = '#111', FAR = '#9a9a9a', RED = '#e0312f', PROP = '#b9b9b9';
const N = 10; // frames each way
const f1 = v => v.toFixed(1);

function frames(pat) {
  let a = pat.a, b = pat.b;
  if (pat.arms) { a = { ...a, hand: pat.arms[0], handFar: undefined, elbow: pat.elbow }; b = { ...(pat.b || pat.a), hand: pat.arms[1], elbow: pat.elbow }; }
  else { a = { elbow: pat.elbow, ...a }; b = { elbow: pat.elbow, ...b }; }
  const out = [];
  for (let i = 0; i <= N; i++) { const t = i / N, e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; out.push(solve(mix(a, b, e))); }
  return out; // relaxed → tensed
}

// Returns an SVG string. animate=false gives the tensed pose only (for small thumbnails).
export function stickSvg(spec, muscles = [], animate = true) {
  const pat = (P[spec.pattern] || P.squat)(spec.f || {});
  const fr = frames(pat), seq = animate ? [...fr, ...fr.slice(0, -1).reverse()] : [fr[fr.length - 1]];
  const red = new Set(muscles.flatMap(m => MUSCLE_PARTS[m] || []));
  const dur = '2.6s';
  const anim = (attr, vals) => animate ? `<animate attributeName="${attr}" values="${vals.map(f1).join(';')}" dur="${dur}" repeatCount="indefinite"/>` : '';
  const line = (k1, k2, col, w = 7) => { const x1 = seq.map(s => s[k1][0]), y1 = seq.map(s => s[k1][1]), x2 = seq.map(s => s[k2][0]), y2 = seq.map(s => s[k2][1]);
    return `<line x1="${f1(x1[0])}" y1="${f1(y1[0])}" x2="${f1(x2[0])}" y2="${f1(y2[0])}" stroke="${col}" stroke-width="${w}" stroke-linecap="round">${anim('x1', x1)}${anim('y1', y1)}${anim('x2', x2)}${anim('y2', y2)}</line>`; };
  const circ = (k, r, attrs, dx = 0, dy = 0) => { const cx = seq.map(s => s[k][0] + dx), cy = seq.map(s => s[k][1] + dy);
    return `<circle cx="${f1(cx[0])}" cy="${f1(cy[0])}" r="${r}" ${attrs}>${anim('cx', cx)}${anim('cy', cy)}</circle>`; };
  const c = part => (red.has(part) ? RED : INK);
  let props = '';
  if (pat.floor) props += `<line x1="8" y1="${FLOOR + 4}" x2="192" y2="${FLOOR + 4}" stroke="${PROP}" stroke-width="3"/>`;
  if (pat.bench) { const [x1, x2, y] = pat.bench; props += `<rect x="${x1}" y="${y}" width="${x2 - x1}" height="8" rx="3" fill="${PROP}"/><line x1="${x1 + 8}" y1="${y + 8}" x2="${x1 + 8}" y2="${FLOOR + 4}" stroke="${PROP}" stroke-width="4"/><line x1="${x2 - 8}" y1="${y + 8}" x2="${x2 - 8}" y2="${FLOOR + 4}" stroke="${PROP}" stroke-width="4"/>`; }
  if (pat.a.seat || pat.seat) { const [x1, x2, y] = pat.a.seat || pat.seat; props += `<rect x="${x1}" y="${y}" width="${x2 - x1}" height="8" rx="3" fill="${PROP}"/><line x1="${(x1 + x2) / 2}" y1="${y + 8}" x2="${(x1 + x2) / 2}" y2="${FLOOR + 4}" stroke="${PROP}" stroke-width="5"/>`; }
  if (pat.bar) props += `<line x1="60" y1="${pat.bar}" x2="170" y2="${pat.bar}" stroke="${PROP}" stroke-width="5" stroke-linecap="round"/>`;
  if (pat.bars) props += `<line x1="96" y1="${pat.bars + 4}" x2="132" y2="${pat.bars + 4}" stroke="${PROP}" stroke-width="6" stroke-linecap="round"/><line x1="130" y1="${pat.bars + 4}" x2="130" y2="${FLOOR + 4}" stroke="${PROP}" stroke-width="4"/><line x1="8" y1="${FLOOR + 4}" x2="192" y2="${FLOOR + 4}" stroke="${PROP}" stroke-width="3"/>`;
  if (pat.plate) props += `<line x1="${seq[0].toeN[0] + 4}" y1="80" x2="${seq[0].toeN[0] + 4}" y2="150" stroke="${PROP}" stroke-width="5" transform="rotate(-30 ${seq[0].toeN[0]} 120)">${animate ? `<animateTransform attributeName="transform" type="translate" values="0 0;30 -22;0 0" dur="${dur}" repeatCount="indefinite" additive="sum"/>` : ''}</line>`;
  let gear = '';
  const eq = spec.equip;
  if (pat.cable || (eq === 'cable' && pat.gear)) { const an = pat.cable || [190, FLOOR - 6]; const xs = seq.map(s => s.wrN[0]), ys = seq.map(s => s.wrN[1]);
    props += `<circle cx="${an[0]}" cy="${an[1]}" r="5" fill="none" stroke="${PROP}" stroke-width="3"/>`;
    gear += `<line x1="${an[0]}" y1="${an[1]}" x2="${f1(xs[0])}" y2="${f1(ys[0])}" stroke="${FAR}" stroke-width="2">${anim('x2', xs)}${anim('y2', ys)}</line>`; }
  if (pat.gear) {
    if (eq === 'barbell') gear += circ('wrN', 15, `fill="none" stroke="${INK}" stroke-width="4"`) + circ('wrN', 4, `fill="${INK}"`);
    else if (eq === 'dumbbell') gear += circ('wrF', 6, `fill="${FAR}"`) + circ('wrN', 7, `fill="none" stroke="${INK}" stroke-width="4"`);
    else if (eq === 'kettlebell') gear += circ('wrN', 9, `fill="none" stroke="${INK}" stroke-width="4"`, 0, 11);
    else if (eq === 'medball' || eq === 'ball') gear += circ('wrN', eq === 'ball' ? 18 : 10, `fill="none" stroke="${INK}" stroke-width="3"`, 6, 0);
    else if (eq === 'band') { const xs = seq.map(s => s.wrN[0]), ys = seq.map(s => s.wrN[1]); gear += `<line x1="110" y1="${FLOOR}" x2="${f1(xs[0])}" y2="${f1(ys[0])}" stroke="${FAR}" stroke-width="2" stroke-dasharray="5 4">${anim('x2', xs)}${anim('y2', ys)}</line>`; }
  }
  const body =
    line('hip', 'knF', FAR) + line('knF', 'anF', FAR) + line('anF', 'toeF', FAR, 5) + line('sh', 'elF', FAR) + line('elF', 'wrF', FAR) +
    line('hip', 'sh', c('torso'), 9) + line('hip', 'knN', c('th')) + line('knN', 'anN', c('shin')) + line('anN', 'toeN', INK, 5) +
    line('sh', 'elN', c('ua')) + line('elN', 'wrN', c('fa')) +
    (red.has('delt') ? circ('sh', 7, `fill="${RED}"`) : '') +
    circ('head', L.head, `fill="#fff" stroke="${red.has('neck') ? RED : INK}" stroke-width="5"`);
  // still picture (thumbnails): crop to the figure so it fills the small square instead of floating in white space
  let vb = [0, -26, 200, 238];
  if (!animate) {
    const pts = Object.values(seq[0]).filter(Array.isArray);
    const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]);
    const x0 = Math.min(...xs) - 18, x1 = Math.max(...xs) + 18, y0 = Math.min(...ys) - 18, y1 = Math.max(...ys) + 14;
    const size = Math.max(x1 - x0, y1 - y0), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    vb = [cx - size / 2, cy - size / 2, size, size].map(v => Math.round(v));
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.join(' ')}"><rect x="${vb[0]}" y="${vb[1]}" width="${vb[2]}" height="${vb[3]}" fill="#fff"/>${props}${body}${gear}</svg>`;
}

const cache = new Map();
export function stickUrl(spec, muscles = [], animate = true) {
  const key = JSON.stringify([spec, muscles, animate]);
  if (!cache.has(key)) cache.set(key, 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(stickSvg(spec, muscles, animate)));
  return cache.get(key);
}
