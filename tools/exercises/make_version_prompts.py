"""ChatGPT grid prompts for the exercise VERSIONS added in 0.24.0 (data/exercises/exercises-more.json, ids m:...).
Order (owner, 15 Dec 2026): first the versions WITHOUT any picture, then the ones whose borrowed drawing shows other
equipment / attachment (EZ bar, V-bar, rope, one arm, band ...). Versions whose borrowed drawing already fits are left out.
Same 5 x 4 grid and style as make_grid_prompts.py; groups are numbered after the highest group already in
chatgpt-grid-prompts.json and APPENDED there, so `python3 add_grid_picture.py <image> <group>` cuts them the usual way.
Also writes docs/chatgpt-version-prompts.txt (the page to copy prompts from). Re-running replaces the version groups."""
import json, os, re
from make_grid_prompts_style import STYLE, first_sentence
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..')
PER, COLS = 20, 4
more = json.load(open(os.path.join(ROOT, 'data', 'exercises', 'exercises-more.json')))
more = more if isinstance(more, list) else more['exercises']
names = {}
for e in json.load(open(os.path.join(ROOT, 'data', 'exercises', 'exercises-drawn.json'))): names['d:' + e['id']] = e['name']
for e in json.load(open(os.path.join(ROOT, 'data', 'exercises', 'exercises-extra.json'))): names['x:' + e['id']] = e['name']
done = json.load(open(os.path.join(ROOT, 'data', 'exercises', 'extra-drawings.json')))
# words that change what the drawing must show
KEYS = {'ez': r'\bez\b', 'v-bar': r'\bv[- ]?bar\b', 'rope': r'\brope\b', 'one arm': r'\b(one|single)[- ](arm|hand)\b',
  'one leg': r'\b(one|single)[- ]leg\b', 'band': r'\bbands?\b', 'cable': r'\bcable', 'dumbbell': r'\bdumbbells?\b',
  'barbell': r'\bbarbell\b', 'kettlebell': r'\bkettlebells?\b', 'smith': r'\bsmith\b', 'machine': r'\bmachine\b',
  'trap bar': r'\btrap[- ]bar\b', 'landmine': r'\blandmine\b', 'suspension': r'\b(suspension|trx|rings?)\b',
  'weighted': r'\bweighted\b', 'incline': r'\bincline\b', 'decline': r'\bdecline\b', 'seated': r'\bseated\b', 'kneeling': r'\bkneeling\b',
  'wide': r'\bwide\b', 'close': r'\bclose\b', 'reverse': r'\breverse\b', 'neutral': r'\bneutral\b', 'behind': r'\bbehind\b', 'overhead': r'\boverhead\b'}
def keys(s): s = s.lower(); return {k for k, r in KEYS.items() if re.search(r, s)}
def how(e):
    st = [x for x in e.get('steps') or [] if x.strip()]
    if not st: return 'Standard technique.'
    out = 'Start: ' + first_sentence(st[0])
    MOVE = re.compile(r'\b(raise|lift|pull|push|press|curl|lower|extend|bring|row|squat|lunge|drive|thrust|rotate|twist|turn|bend|jump|swing|'
                      r'squeeze|kick|step|reach|explode|stand up|sit up|hang|hold|walk|carry|chop|open)', re.I)
    mv = next((x for x in st[1:] if MOVE.search(x) and not re.match(r'\s*(set|attach|adjust|sit|lie|stand|kneel|grip|take|place|put|hold)\b', x, re.I)), None) \
        or next((x for x in st[1:] if MOVE.search(x)), st[1] if len(st) > 1 else '')
    if mv: out += ' Movement: ' + first_sentence(mv)
    return out
none, wrong = [], []
for e in more:
    if e['id'] in done: continue                      # already has its own drawing
    if not e.get('from'): none.append(e); continue
    miss = keys(e['name']) - keys(names.get(e['from'], ''))
    if miss: wrong.append((e, sorted(miss)))
items = [(e, 'no picture yet') for e in none] + [(e, 'borrowed drawing lacks: ' + ', '.join(m)) for e, m in wrong]
grid_path = os.path.join(HERE, 'chatgpt-grid-prompts.json')
grid = [g for g in json.load(open(grid_path)) if not g.get('versions')]
start = max(g['group'] for g in grid) + 1
groups = []
for k, i in enumerate(range(0, len(items), PER)):
    chunk = items[i:i + PER]; rows_n = (len(chunk) + COLS - 1) // COLS
    lines = [f"{n}. {e['name']} (equipment: {e.get('equipment') or 'see name'}). {how(e)}" for n, (e, _) in enumerate(chunk, 1)]
    prompt = (f"{STYLE}\n\nMake it a large PORTRAIT picture: a grid of {len(chunk)} cells, {rows_n} rows x {COLS} columns, evenly spaced, "
              "with clear white space between cells and NO borders, lines, numbers or text. Read the cells left to right, top to bottom, "
              "in the order of the list below. In EVERY cell draw the same man TWICE side by side, small but complete and the same size: "
              "LEFT = the starting position, RIGHT = the end position (hardest point). Every figure must stay fully inside its own cell. "
              "Draw equipment as simple black line art, and draw the attachment exactly as named (EZ bar = zig-zag bar, V-bar = small "
              "V-shaped handle, rope = two rope ends, one arm = only one hand on the handle). Use the whole picture; make the men as big "
              "as the cells allow.\n\n" + '\n'.join(lines))
    groups.append({'group': start + k, 'batch': 'versions', 'versions': True, 'cols': COLS, 'ids': [e['id'] for e, _ in chunk],
                   'names': [e['name'] for e, _ in chunk], 'why': [w for _, w in chunk], 'prompt': prompt})
json.dump(grid + groups, open(grid_path, 'w'), indent=1, ensure_ascii=False)
txt = ['ChatGPT pictures for the new exercise versions (LifeStyle 0.24.0)',
       'For every picture: open a NEW ChatGPT chat, attach docs/layout/0.8/chatgpt-style-reference.png, paste the prompt, send.',
       'Send the finished picture back in a new message with its picture number.', '']
for g in groups:
    txt += [f'=== PICTURE {g["group"]} ({len(g["ids"])} exercises) ===', g['prompt'], '']
open(os.path.join(ROOT, 'docs', 'chatgpt-version-prompts.txt'), 'w').write('\n'.join(txt))
print(f'{len(none)} without a picture + {len(wrong)} with a wrong borrowed drawing = {len(items)} -> pictures {start}-{start + len(groups) - 1}')
