"""Adds Everkinetic drawings from the repo's src/images-web/ folder (same artist, same CC BY-SA 4.0 licence as the
SVGs we already use) to exercises in data/exercises/exercises-drawn.json that had NO drawing.
Usage: python3 add_everkinetic_web.py <path to a clone of github.com/everkinetic/data>
Images are made greyscale, scaled to 640 px high and saved as small PNGs: data/exercises/drawings/ekw-<id>-<n>.png
(first and last position, used as "relaxation" and "tension" for the animation)."""
import json, os, re, sys
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
SRC = os.path.join(sys.argv[1], 'src', 'images-web')
DB = os.path.join(ROOT, 'data', 'exercises', 'exercises-drawn.json')
OUT = os.path.join(ROOT, 'data', 'exercises', 'drawings')
ex = json.load(open(DB))
files = os.listdir(SRC)
added = 0
for e in ex:
    if e.get('drawings') or not e.get('primaryMuscle'): continue  # skip empty duplicate records
    pos = sorted((f for f in files if re.fullmatch(re.escape(e['id']) + r'-(\d+)\.png', f)), key=lambda f: int(re.search(r'-(\d+)\.png$', f).group(1)))
    if len(pos) < 2: continue
    names = []
    for n, f in enumerate([pos[0], pos[-1]], 1):
        im = Image.open(os.path.join(SRC, f)).convert('L')
        im = im.resize((round(im.width * 640 / im.height), 640), Image.LANCZOS)
        im = im.point(lambda v: 255 if v > 235 else v)          # clean white background (dark mode inverts it)
        im = im.quantize(colors=16, dither=Image.Dither.NONE)
        name = f'ekw-{e["id"]}-{n}.png'
        im.save(os.path.join(OUT, name), optimize=True)
        names.append(name)
    e['drawings'] = names
    added += 1
    print('added', e['id'], names)
json.dump(ex, open(DB, 'w'), ensure_ascii=False, indent=1)
print(added, 'exercises got drawings')
