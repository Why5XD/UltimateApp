"""ChatGPT prompts that draw SEVERAL exercises in one picture (owner's idea, to make fewer pictures).
Each picture is a grid of cells (5 rows x 4 columns, left to right, top to bottom): the same man twice per cell (LEFT start, RIGHT end).
Output: tools/exercises/chatgpt-grid-prompts.json  [{group, ids:[...], names:[...], prompt}]
Cut the picture apart again with:  python3 add_grid_picture.py <image> <group number>"""
import json, os, re
HERE = os.path.dirname(os.path.abspath(__file__))
PER = 20      # exercises per picture (owner wanted few, big pictures; at ~100 px per man tracing breaks, ~220 px works)
COLS = 4      # grid: 5 rows x 4 columns, read left to right, top to bottom
BATCH = 5     # pictures per batch on the prompt page (owner: 5 batches)
items = json.load(open(os.path.join(HERE, 'chatgpt-prompts.json')))
extra = {e['id']: e for e in json.load(open(os.path.join(HERE, '..', '..', 'data', 'exercises', 'exercises-extra.json')))}
EQUIP = {'body only': 'no equipment', 'e-z curl bar': 'EZ curl bar', 'kettlebells': 'kettlebell', 'bands': 'resistance band', 'foam roll': 'foam roller', None: 'see name'}
def first_sentence(t, limit=170):
    t = re.sub(r'\s+', ' ', t or '').strip()
    m = re.match(r'(.+?[.!?])(\s|$)', t)
    t = m.group(1) if m else t
    return (t[:limit].rsplit(' ', 1)[0] + '…') if len(t) > limit else t
def how(e):
    st = [x for x in (e.get('instructions') or []) if x.strip()]
    if not st: return 'Standard technique.'
    out = 'Start: ' + first_sentence(st[0])
    MOVE = re.compile(r'\b(raise|lift|pull|push|press|curl|lower|extend|bring|row|squat|lunge|drive|thrust|rotate|twist|bend|jump|swing|flex|contract|squeeze|kick|step|reach|explode|stand up|sit up)', re.I)
    mv = next((x for x in st[1:] if MOVE.search(x)), st[1] if len(st) > 1 else '')
    if mv: out += ' Movement: ' + first_sentence(mv)
    return out
STYLE = ('Make ONE new illustration in EXACTLY the same style as the attached picture: black line art on a pure white background, '
         'no shading, no grey, no colour, no shadows, no floor lines, NO text, NO numbers, NO labels. The same muscular man with a plain '
         'face, wearing only shorts, barefoot, muscles drawn as thin contour lines, the same line thickness.')
groups = []
for g, i in enumerate(range(0, len(items), PER), 1):
    chunk = items[i:i + PER]
    rows_n = (len(chunk) + COLS - 1) // COLS
    lines = [f"{n}. {it['name']} (equipment: {EQUIP.get(extra[it['id']].get('equipment'), extra[it['id']].get('equipment'))}). {how(extra[it['id']])}"
             for n, it in enumerate(chunk, 1)]
    prompt = (f"{STYLE}\n\nMake it a large PORTRAIT picture: a grid of {len(chunk)} cells, {rows_n} rows x {COLS} columns, evenly spaced, "
              "with clear white space between cells and NO borders, lines, numbers or text. Read the cells left to right, top to bottom, "
              "in the order of the list below. In EVERY cell draw the same man TWICE side by side, small but complete and the same size: "
              "LEFT = the starting position, RIGHT = the end position (hardest point). Every figure must stay fully inside its own cell. "
              "Draw equipment as simple black line art. Use the whole picture; make the men as big as the cells allow.\n\n" + '\n'.join(lines))
    groups.append({'group': g, 'batch': (g - 1) // BATCH + 1, 'cols': COLS, 'ids': [x['id'] for x in chunk], 'names': [x['name'] for x in chunk], 'prompt': prompt})
json.dump(groups, open(os.path.join(HERE, 'chatgpt-grid-prompts.json'), 'w'), indent=1, ensure_ascii=False)
print(len(groups), 'grid prompts for', len(items), 'exercises')
print(groups[0]['prompt'][:1600])
