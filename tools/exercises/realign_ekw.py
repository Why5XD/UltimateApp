"""Lines up the two positions of every ekw-*.png pair (Everkinetic images-web, imported in 0.9.4 without alignment):
crop to the ink, same scale, anchored at the feet/floor (or at the bar for hanging exercises). Saves in place.
Run once after add_everkinetic_web.py. Then bump DRAW_VERSION in sw.js so phones fetch the new files."""
import json, os, sys
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import add_picture as ap
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
D = os.path.join(ROOT, 'data', 'exercises')
HANGING = {'chin-ups', 'gironda-sternum-chins'}
pairs = [(e['id'], e['drawings']) for e in json.load(open(os.path.join(D, 'exercises-drawn.json'))) if len(e.get('drawings', [])) == 2 and e['drawings'][0].startswith('ekw-')]
pairs += [(k, v) for k, v in json.load(open(os.path.join(D, 'extra-drawings.json'))).items() if len(v) == 2 and v[0].startswith('ekw-')]
for ex_id, files in pairs:
    ims = [Image.open(os.path.join(D, 'drawings', f)) for f in files]
    for f, im in zip(files, ap.align_pair(ims, anchor='top' if ex_id in HANGING else 'bottom')):
        im.save(os.path.join(D, 'drawings', f), optimize=True)
    print('aligned', ex_id)
