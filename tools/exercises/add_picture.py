"""Adds an exercise picture made by the owner with ChatGPT (one image, the same man drawn twice side by side:
LEFT = start position, RIGHT = end position) to an exercise that has no drawing.

Usage:  python3 add_picture.py <image file> <exercise id> [<image file> <exercise id> ...]
  exercise id = the "id" from data/exercises/exercises-extra.json (e.g. Lateral_Raise_-_With_Bands)
                or "d:<id>" for an entry of exercises-drawn.json.

What it does: greyscale, clean white background, split at the widest empty gap between the two figures, crop both
halves with the SAME window (so the two positions line up and the animation does not jump), scale to 640 px high,
save data/exercises/drawings/gpt-<id>-1.png and -2.png, and register them in data/exercises/extra-drawings.json
(or exercises-drawn.json for "d:" ids). Afterwards: bump the app version (sw.js + js/core.js), test, push."""
import json, os, re, sys
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
DRAW = os.path.join(ROOT, 'data', 'exercises', 'drawings')
EXTRA = os.path.join(ROOT, 'data', 'exercises', 'extra-drawings.json')
WHITE = 225   # lighter than this counts as background


def split_and_crop(path):
    im = Image.open(path).convert('L')
    im = im.point(lambda v: 255 if v > WHITE else v)
    w, h = im.size
    px = im.load()
    ink_col = [sum(1 for y in range(h) if px[x, y] < 160) for x in range(w)]
    # widest run of (almost) empty columns in the middle half of the picture = the gap between the two men
    best, run_start = (0, w // 2, w // 2), None
    for x in range(w // 4, 3 * w // 4 + 1):
        empty = x < 3 * w // 4 and ink_col[x] <= 1
        if empty and run_start is None: run_start = x
        if not empty and run_start is not None:
            if x - run_start > best[0]: best = (x - run_start, run_start, x)
            run_start = None
    cut = (best[1] + best[2]) // 2
    halves = [im.crop((0, 0, cut, h)), im.crop((cut, 0, w, h))]
    # Line the two men up by what usually stays still: the feet / floor contact. Anchor = centre of the ink in the
    # lowest 15% of each figure, at the figure's bottom edge. Both positions are pasted so their anchors meet.
    info = []
    for hf in halves:
        mask = hf.point(lambda v: 255 if v < 160 else 0)
        b = mask.getbbox()
        if not b: raise SystemExit(f'{path}: could not find two figures')
        band = mask.crop((b[0], b[3] - max(4, (b[3] - b[1]) * 15 // 100), b[2], b[3]))
        xs = [x for x in range(band.width) for y in range(band.height) if band.getpixel((x, y))]
        ax = b[0] + (sum(xs) / len(xs) if xs else band.width / 2)
        info.append((hf, b, ax, b[3]))
    left = max(ax - b[0] for _, b, ax, _ in info); right = max(b[2] - ax for _, b, ax, _ in info)
    up = max(ay - b[1] for _, b, _, ay in info)
    pad = 24
    W, H = int(left + right) + 2 * pad, int(up) + 2 * pad
    out = []
    for hf, b, ax, ay in info:
        canvas = Image.new('L', (W, H), 255)
        canvas.paste(hf.crop(b), (int(round(pad + left - (ax - b[0]))), int(round(pad + up - (ay - b[1])))))
        if canvas.height > 640: canvas = canvas.resize((round(canvas.width * 640 / canvas.height), 640), Image.LANCZOS)
        out.append(canvas.point(lambda v: 255 if v > WHITE else v).quantize(colors=16, dither=Image.Dither.NONE))
    return out


def main(args):
    if len(args) < 2 or len(args) % 2: raise SystemExit(__doc__)
    extra = json.load(open(EXTRA))
    extra_ids = {e['id'] for e in json.load(open(os.path.join(ROOT, 'data', 'exercises', 'exercises-extra.json')))}
    drawn_path = os.path.join(ROOT, 'data', 'exercises', 'exercises-drawn.json')
    drawn = json.load(open(drawn_path))
    for img, ex_id in zip(args[::2], args[1::2]):
        drawn_id = ex_id[2:] if ex_id.startswith('d:') else None
        if drawn_id is None and ex_id not in extra_ids: raise SystemExit(f'unknown exercise id: {ex_id}')
        slug = re.sub(r'[^A-Za-z0-9_-]+', '_', drawn_id or ex_id)
        names = []
        for n, part in enumerate(split_and_crop(img), 1):
            name = f'gpt-{slug}-{n}.png'
            part.save(os.path.join(DRAW, name), optimize=True)
            names.append(name)
        if drawn_id:
            rows = [e for e in drawn if e['id'] == drawn_id and e.get('primaryMuscle')]
            if not rows: raise SystemExit(f'unknown drawn exercise: {drawn_id}')
            rows[0]['drawings'] = names
        else:
            extra[ex_id] = names
        print('added', ex_id, names)
    json.dump(extra, open(EXTRA, 'w'), indent=1)
    json.dump(drawn, open(drawn_path, 'w'), ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main(sys.argv[1:])
