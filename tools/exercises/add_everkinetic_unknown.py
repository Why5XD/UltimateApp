"""Adds Everkinetic drawings from src/images-png-unknown/ (numbered groups with no names; same artist and
CC BY-SA 4.0 licence) to exercises in data/exercises/exercises-extra.json.
The groups were identified by eye and matched by hand: mapping.json (list of {group, use, match, confidence,
alreadyDrawn?}). Only "high"/"medium" matches are used; low guesses, groups duplicating an exercise we already have
drawn, and group 405 (two identical frames) are skipped.
Usage: python3 add_everkinetic_unknown.py <everkinetic clone> <mapping.json>
Writes data/exercises/drawings/eku-<file>.png (greyscale, both positions cropped to the same box, 640 px high)
and data/exercises/extra-drawings.json  { "<exercises-extra id>": ["eku-...png", ...] }."""
import json, os, sys
from PIL import Image, ImageChops
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import add_picture as ap
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
SRC = os.path.join(sys.argv[1], 'src', 'images-png-unknown')
mapping = json.load(open(sys.argv[2]))
extra_ids = {e['id'] for e in json.load(open(os.path.join(ROOT, 'data', 'exercises', 'exercises-extra.json'))) if e.get('category') != 'stretching'}  # the app hides stretches
OUT = os.path.join(ROOT, 'data', 'exercises', 'drawings')
# keep pictures added by add_picture.py (ChatGPT, gpt-*.png); this script only (re)writes the Everkinetic ones
EXTRA = os.path.join(ROOT, 'data', 'exercises', 'extra-drawings.json')
result = {k: v for k, v in (json.load(open(EXTRA)) if os.path.exists(EXTRA) else {}).items() if not any(f.startswith('eku-') for f in v)}  # keep ChatGPT (gpt-) and moved ekw- pictures
for m in mapping:
    if m.get('confidence') not in ('high', 'medium') or not m.get('match') or m.get('alreadyDrawn') or m['group'] == '405': continue
    if m['match'] not in extra_ids or m['match'] in result: continue  # a ChatGPT picture wins
    ims = [Image.open(os.path.join(SRC, f)).convert('L') for f in m['use']]
    # per-group fixes found by the picture check: stray marks at an edge, a frame drawn at another size, hanging = bar stays still
    for k, side, px in m.get('blank', []):
        im = ims[k]; im.paste(255, (im.width - px, 0, im.width, im.height) if side == 'right' else (0, 0, px, im.height))
    names = []
    parts = ap.align_pair(ims, anchor=m.get('anchor', 'bottom'), scale2=m.get('scale2', 1.0)) if len(ims) == 2 else \
        [ap.align_pair([ims[0], ims[0]])[0]]
    for f, c in zip(m['use'], parts):
        name = 'eku-' + f.replace('.svg.png', '.png')
        c.save(os.path.join(OUT, name), optimize=True)
        names.append(name)
    result[m['match']] = names
json.dump(result, open(os.path.join(ROOT, 'data', 'exercises', 'extra-drawings.json'), 'w'), indent=1)
print(len(result), 'exercises got drawings;', sum(len(v) for v in result.values()), 'files')
