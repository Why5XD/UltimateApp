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
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
SRC = os.path.join(sys.argv[1], 'src', 'images-png-unknown')
mapping = json.load(open(sys.argv[2]))
extra_ids = {e['id'] for e in json.load(open(os.path.join(ROOT, 'data', 'exercises', 'exercises-extra.json')))}
OUT = os.path.join(ROOT, 'data', 'exercises', 'drawings')
# keep pictures added by add_picture.py (ChatGPT, gpt-*.png); this script only (re)writes the Everkinetic ones
EXTRA = os.path.join(ROOT, 'data', 'exercises', 'extra-drawings.json')
result = {k: v for k, v in (json.load(open(EXTRA)) if os.path.exists(EXTRA) else {}).items() if any(f.startswith('gpt-') for f in v)}
for m in mapping:
    if m.get('confidence') not in ('high', 'medium') or not m.get('match') or m.get('alreadyDrawn') or m['group'] == '405': continue
    if m['match'] not in extra_ids or m['match'] in result: continue  # a ChatGPT picture wins
    ims = [Image.open(os.path.join(SRC, f)).convert('L') for f in m['use']]
    # one crop box for both positions so the animation does not jump
    box = None
    for im in ims:
        b = ImageChops.invert(im).point(lambda v: 255 if v > 20 else 0).getbbox() or (0, 0, im.width, im.height)
        box = b if box is None else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
    pad = 20
    names = []
    for f, im in zip(m['use'], ims):
        c = im.crop((max(0, box[0] - pad), max(0, box[1] - pad), min(im.width, box[2] + pad), min(im.height, box[3] + pad)))
        c = c.resize((max(1, round(c.width * 640 / c.height)), 640), Image.LANCZOS) if c.height > 640 else c
        c = c.point(lambda v: 255 if v > 235 else v).quantize(colors=16, dither=Image.Dither.NONE)
        name = 'eku-' + f.replace('.svg.png', '.png')
        c.save(os.path.join(OUT, name), optimize=True)
        names.append(name)
    result[m['match']] = names
json.dump(result, open(os.path.join(ROOT, 'data', 'exercises', 'extra-drawings.json'), 'w'), indent=1)
print(len(result), 'exercises got drawings;', sum(len(v) for v in result.values()), 'files')
