"""Fix-up prompts: exercises whose ChatGPT drawing came out wrong (tools/exercises/redo.json: {id: "START ... END: ..."}),
drawn again with descriptions written by hand. Only ids that still have no drawing are used. They are added to
chatgpt-grid-prompts.json as NEW pictures numbered after the highest existing one (earlier fix-up pictures 24-27 stay,
so their cell lists are kept for re-cutting); 20 per picture, same 5 x 4 grid. Writes all prompts the owner still has
to make (missing pictures + the new fix-ups) to docs/chatgpt-last-prompts.txt.
Usage: python3 make_redo_prompts.py [<picture numbers never made, e.g. 18,23>]"""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..')
PER, COLS = 20, 4
groups = json.load(open(os.path.join(HERE, 'chatgpt-grid-prompts.json')))
drawn = json.load(open(os.path.join(ROOT, 'data', 'exercises', 'extra-drawings.json')))
planned = {i for g in groups if g['batch'] == 'fix-up' for i in g['ids']}
redo = {k: v for k, v in json.load(open(os.path.join(HERE, 'redo.json'))).items() if not k.startswith('_') and k not in drawn}
# ids already in a fix-up picture that was never sent stay there; the rest get a new picture
sent = {g['group'] for g in groups if g['batch'] == 'fix-up' and any(i in drawn for i in g['ids'])}
groups = [g for g in groups if g['batch'] != 'fix-up' or g['group'] in sent]
FIRST = max(g['group'] for g in groups) + 1
names = {e['id']: e['name'] for e in json.load(open(os.path.join(ROOT, 'data', 'exercises', 'exercises-extra.json')))}
STYLE = ('Make ONE new illustration in EXACTLY the same style as the attached picture: black line art on a pure white background, '
         'no shading, no grey, no colour, no shadows, no floor lines, NO text, NO numbers, NO labels. The same muscular man with a plain '
         'face, wearing only shorts, barefoot, muscles drawn as thin contour lines, the same line thickness.')
items = list(redo.items())
for k, i in enumerate(range(0, len(items), PER)):
    chunk = items[i:i + PER]
    cols = min(COLS, len(chunk)); rows = (len(chunk) + cols - 1) // cols
    lines = [f"{n}. {names[eid]}. START (left): {desc.replace(' END:', ' END (right):', 1)}" for n, (eid, desc) in enumerate(chunk, 1)]
    prompt = (f"{STYLE}\n\nMake it a large {'PORTRAIT' if rows > 1 else 'WIDE (landscape)'} picture: a grid of {len(chunk)} cells, "
              f"{rows} row{'s' if rows > 1 else ''} x {cols} columns, evenly spaced, "
              "with clear white space between cells and NO borders, lines, numbers or text. Read the cells left to right, top to bottom, "
              "in the order of the list below. In EVERY cell draw the same man TWICE SIDE BY SIDE (never one above the other), "
              "small but complete and the same size: LEFT = START, RIGHT = END, exactly as described. Every figure and its equipment must "
              "stay fully inside its own cell and must not touch the next cell. Draw equipment as simple black line art. "
              "Make the men as big as the cells allow.\n\n" + '\n'.join(lines))
    groups.append({'group': FIRST + k, 'batch': 'fix-up', 'cols': COLS, 'ids': [e for e, _ in chunk],
                   'names': [names[e] for e, _ in chunk], 'prompt': prompt})
json.dump(groups, open(os.path.join(HERE, 'chatgpt-grid-prompts.json'), 'w'), indent=1, ensure_ascii=False)
missing = [int(x) for x in (sys.argv[1].split(',') if len(sys.argv) > 1 and sys.argv[1] else [])]
todo = [g for g in groups if g['group'] in missing or g['group'] >= FIRST]
assert all(i not in drawn for g in todo if g['group'] >= FIRST for i in g['ids'])
out = ['LifeStyle - the last ChatGPT pictures to make',
       '',
       'Same as before: new chat in ChatGPT, attach the style picture (docs/layout/0.8/chatgpt-style-reference.png),',
       'paste ONE prompt, send. Save the picture and send it to Claude WITH ITS PICTURE NUMBER.',
       'Check before saving: every cell has the man TWICE side by side, nothing touches the next cell, no text.', '']
for g in todo:
    out += ['=' * 70, f"PICTURE {g['group']}" + ('  (fix-up: drawings that came out wrong)' if g['group'] >= FIRST else '  (never made)'),
            '=' * 70, g['prompt'], '']
open(os.path.join(ROOT, 'docs', 'chatgpt-last-prompts.txt'), 'w').write('\n'.join(out))
print(len(todo), 'prompts ->', 'docs/chatgpt-last-prompts.txt;', len(items), 'fix-up exercises')
