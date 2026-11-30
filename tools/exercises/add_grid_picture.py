"""Cuts a ChatGPT grid picture (several exercises, one per ROW, LEFT start / RIGHT end) into separate exercises
and adds them like add_picture.py does, after the automatic checks.
Usage: python3 add_grid_picture.py <image> <group number from chatgpt-grid-prompts.json> [--dry]
--dry only cuts, checks and writes the review sheet (nothing is added).
A review sheet (all rows, both positions, problems in red) is written next to the image as <image>-review.png:
LOOK AT IT before publishing: the checks catch broken cuts, not a wrong exercise."""
import json, os, sys
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import add_picture as ap

HERE = os.path.dirname(os.path.abspath(__file__))


def rows_of(im, n):
    """Split into n horizontal bands at the n-1 widest white gaps between ink."""
    g = im.convert('L').point(lambda v: 255 if v > ap.WHITE else v)
    w, h = g.size
    small = g.resize((max(1, w // 4), h))
    ink = [sum(1 for x in range(small.width) if small.getpixel((x, y)) < 160) for y in range(h)]
    gaps, start = [], None
    for y in range(h + 1):
        empty = y < h and ink[y] == 0
        if empty and start is None: start = y
        if not empty and start is not None:
            if start > 0 and y < h: gaps.append((y - start, start, y))
            start = None
    cuts = sorted((s + e) // 2 for _, s, e in sorted(gaps, reverse=True)[:n - 1])
    if len(cuts) < n - 1: raise SystemExit(f'found only {len(cuts) + 1} rows, expected {n}')
    edges = [0] + cuts + [h]
    return [im.crop((0, edges[i], w, edges[i + 1])) for i in range(n)]


def main(args):
    dry = '--dry' in args
    args = [a for a in args if a != '--dry']
    img, group = args[0], int(args[1])
    g = next(x for x in json.load(open(os.path.join(HERE, 'chatgpt-grid-prompts.json'))) if x['group'] == group)
    pic = Image.open(img).convert('RGB')
    rows = rows_of(pic, len(g['ids']))
    review, ok = [], []
    for ex_id, name, row in zip(g['ids'], g['names'], rows):
        try:
            parts = ap.split_and_crop(None, row)
            problems = ap.check(row, parts)
        except SystemExit as e:
            parts, problems = [], [str(e)]
        review.append((name, parts, problems))
        if not problems: ok.append((ex_id, row))
        print(('OK    ' if not problems else 'CHECK ') + name + ('' if not problems else '  -> ' + '; '.join(problems)))
    # review sheet
    H = 300; sheet = Image.new('RGB', (900, (H + 40) * len(review)), 'white'); d = ImageDraw.Draw(sheet)
    for i, (name, parts, problems) in enumerate(review):
        y = i * (H + 40)
        d.text((10, y + 8), name + ('   PROBLEM: ' + '; '.join(problems) if problems else '   ok'), fill=(200, 0, 0) if problems else (0, 120, 0))
        for k, p in enumerate(parts):
            t = p.convert('RGB'); t.thumbnail((430, H)); sheet.paste(t, (10 + k * 450, y + 32))
    sheet.save(img + '-review.png')
    print('review sheet:', img + '-review.png')
    if not dry:
        for ex_id, row in ok:
            tmp = img + f'-{ex_id}.png'; row.save(tmp)
            ap.main([tmp, ex_id]); os.remove(tmp)


if __name__ == '__main__':
    main(sys.argv[1:])
