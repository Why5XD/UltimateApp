"""ChatGPT prompts that draw SEVERAL exercises in one picture (owner's idea, to make fewer pictures).
Each picture is a grid: one ROW per exercise, the same man twice in each row (LEFT start, RIGHT end).
Output: tools/exercises/chatgpt-grid-prompts.json  [{group, ids:[...], names:[...], prompt}]
Cut the picture apart again with:  python3 add_grid_picture.py <image> <group number>"""
import json, os, re
HERE = os.path.dirname(os.path.abspath(__file__))
PER = 4  # exercises per picture: more makes each drawing too small and ChatGPT starts mixing them up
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
    rows = []
    for r, it in enumerate(chunk, 1):
        e = extra[it['id']]
        rows.append(f"Row {r}: {it['name']} (equipment: {EQUIP.get(e.get('equipment'), e.get('equipment'))}). {how(e)}")
    prompt = (f"{STYLE}\n\nThe picture is a grid with {len(chunk)} ROWS, one exercise per row, rows clearly separated by white space. "
              "In EVERY row draw the same man TWICE side by side, at the same size and from the same camera angle: LEFT = the starting "
              "position, RIGHT = the end position (hardest point). Keep every figure fully inside its own row; nothing may overlap the "
              "next row. Draw equipment as simple black line art.\n\n" + '\n'.join(rows))
    groups.append({'group': g, 'ids': [x['id'] for x in chunk], 'names': [x['name'] for x in chunk], 'prompt': prompt})
json.dump(groups, open(os.path.join(HERE, 'chatgpt-grid-prompts.json'), 'w'), indent=1, ensure_ascii=False)
print(len(groups), 'grid prompts for', len(items), 'exercises')
print(groups[0]['prompt'])
