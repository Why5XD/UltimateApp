"""Cuts a ChatGPT grid picture (20 exercises: 5 rows x 4 cells, left to right, top to bottom; in each cell the same
man twice, LEFT start / RIGHT end) into separate exercises, lines both positions up, traces them into clean sharp
SVG lines (trace.py), runs the automatic checks, and adds the ones that pass (drawings/gpt-<id>-1.svg / -2.svg).
Usage: python3 add_grid_picture.py <image> <picture number from chatgpt-grid-prompts.json> [--dry]
--dry only cuts, checks and writes the review sheet (nothing is added).
A review sheet (all rows, both positions, problems in red) is written next to the image as <image>-review.png:
LOOK AT IT before publishing: the checks catch broken cuts, not a wrong exercise."""
import json, os, sys
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import add_picture as ap
import trace as tr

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


def cells_of(row, n):
    """Split one row into n cells: start from equal widths and move each cut to the emptiest column nearby."""
    g = row.convert('L'); w, h = g.size
    small = g.resize((w, max(1, h // 4)))
    ink = [sum(1 for y in range(small.height) if small.getpixel((x, y)) < 160) for x in range(w)]
    cuts = []
    for k in range(1, n):
        c = w * k // n; r = w // (n * 3)
        cuts.append(min(range(max(1, c - r), min(w - 1, c + r)), key=lambda x: (ink[x], abs(x - c))))
    edges = [0] + cuts + [w]
    return [row.crop((edges[i], 0, edges[i + 1], h)) for i in range(n)]


def main(args):
    dry = '--dry' in args
    args = [a for a in args if a != '--dry']
    img, group = args[0], int(args[1])
    g = next(x for x in json.load(open(os.path.join(HERE, 'chatgpt-grid-prompts.json'))) if x['group'] == group)
    pic = Image.open(img).convert('RGB')
    cols = g.get('cols', 1)
    n_rows = (len(g['ids']) + cols - 1) // cols
    cells = [c for row in rows_of(pic, n_rows) for c in (cells_of(row, cols) if cols > 1 else [row])][:len(g['ids'])]
    review, ok = [], []
    for ex_id, name, cell in zip(g['ids'], g['names'], cells):
        try:
            parts = ap.split_and_crop(None, cell)
            problems = ap.check(cell, parts)
        except SystemExit as e:
            parts, problems = [], [str(e)]
        review.append((name, parts, problems))
        if not problems: ok.append((ex_id, parts))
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
        root = os.path.join(HERE, '..', '..', 'data', 'exercises')
        extra = json.load(open(os.path.join(root, 'extra-drawings.json')))
        for ex_id, parts in ok:
            names = []
            for n, part in enumerate(parts, 1):
                svg, _ = tr.trace(part, 640)          # both parts share one canvas size, so they stay lined up
                name = f"gpt-{ex_id.replace('/', '_')}-{n}.svg"
                open(os.path.join(root, 'drawings', name), 'w').write(svg)
                names.append(name)
            extra[ex_id] = names
            print('added', ex_id)
        json.dump(extra, open(os.path.join(root, 'extra-drawings.json'), 'w'), indent=1)

if __name__ == '__main__':
    main(sys.argv[1:])
