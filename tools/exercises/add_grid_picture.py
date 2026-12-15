"""Cuts a ChatGPT grid picture (20 exercises: 5 rows x 4 cells, left to right, top to bottom; in each cell the same
man twice, LEFT start / RIGHT end) into separate exercises, lines both positions up, traces them into clean sharp
SVG lines (trace.py), runs the automatic checks, and adds the ones that pass (drawings/gpt-<id>-1.svg / -2.svg).
Usage: python3 add_grid_picture.py <image> <picture number from chatgpt-grid-prompts.json> [--dry]
        [--skip 0,5] [--reverse 17] [--stack 4,19] [--force 3] [--top 2,16] [--keep 3,5] [--solo 14]
--dry only cuts, checks and writes the review sheet (nothing is added).
--skip: cells (0-19) that show the WRONG movement: not added (make a new prompt for them).
--reverse: cells drawn in the wrong order (end position on the left): the two positions are swapped.
--force: cells flagged by a check that were LOOKED AT and are fine (e.g. a lying man: small, or lying -> sitting:
         different sizes); trace them anyway and look at the result.
--top: hanging exercises (pull-ups, rings, rope): line the two positions up by the BAR, not the feet.
--keep: jumps: keep the height each man has in the picture (otherwise both are put down at the feet).
--solo: keep only the man (and what touches him) in each position: drops a stray ball / object from the next cell.
--stack: cells where the two positions are stacked (top = start) but so close that the automatic guess splits them
         side by side.
A review sheet (all rows, both positions, problems in red) is written next to the image as <image>-review.png:
LOOK AT IT before publishing: the checks catch broken cuts, not a wrong exercise."""
import json, os, re, sys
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
    """Split one row into n cells: start from equal widths and move each cut into the middle of the widest empty
    gap nearby (ink measured at full resolution so thin lines count), else to the emptiest column."""
    g = row.convert('L'); w, h = g.size; px = g.load()
    ink = [sum(1 for y in range(h) if px[x, y] < 160) for x in range(w)]
    cuts = []
    for k in range(1, n):
        c = w * k // n; r = w // (n * 3)
        lo, hi = max(1, c - r), min(w - 1, c + r)
        runs, start = [], None
        for x in range(lo, hi + 1):
            empty = x < hi and ink[x] == 0
            if empty and start is None: start = x
            if not empty and start is not None: runs.append((x - start, -abs((start + x) // 2 - c), (start + x) // 2)); start = None
        # an empty gap at least 4 px wide, the one nearest to the equal cut (the widest can be the gap INSIDE a cell)
        good = [r for r in runs if r[0] >= 4]
        cuts.append(max(good, key=lambda r: r[1])[2] if good else max(runs)[2] if runs else
                    min(range(lo, hi), key=lambda x: (ink[x], abs(x - c))))
    edges = [0] + cuts + [w]
    # Each connected piece of ink belongs to the cell where its CENTRE is: a drawing that reaches over the cut (no
    # straight empty line between two cells) stays whole and leaves nothing behind in the neighbour.
    groups = [[] for _ in range(n)]
    for bl in ap.blobs_of(g.point(lambda v: 255 if v > ap.WHITE else v)):
        cx = (bl[1][0] + bl[1][2]) / 2
        groups[next(i for i in range(n) if cx < edges[i + 1] or i == n - 1)].append(bl)
    cells = []
    for i, grp in enumerate(groups):
        x0 = min([edges[i]] + [b[1][0] for b in grp]); x1 = max([edges[i + 1]] + [b[1][2] for b in grp])
        cells.append(ap.keep_blobs(row, grp).crop((x0, 0, x1, h)))
    return cells


def main(args):
    dry = '--dry' in args
    args = [a for a in args if a != '--dry']
    def opt(flag):
        if flag not in args: return set()
        i = args.index(flag); v = args[i + 1]; del args[i:i + 2]
        return {int(x) for x in v.split(',') if x}
    skip, reverse, stack, force, top, solo, keep = opt('--skip'), opt('--reverse'), opt('--stack'), opt('--force'), opt('--top'), opt('--solo'), opt('--keep')
    img, group = args[0], int(args[1])
    g = next(x for x in json.load(open(os.path.join(HERE, 'chatgpt-grid-prompts.json'))) if x['group'] == group)
    pic = Image.open(img).convert('RGB')
    cols = min(g.get('cols', 1), len(g['ids']))   # a last picture with fewer exercises than one row
    n_rows = (len(g['ids']) + cols - 1) // cols
    cells = [c for row in rows_of(pic, n_rows) for c in (cells_of(row, cols) if cols > 1 else [row])][:len(g['ids'])]
    review, ok = [], []
    for i, (ex_id, name, cell) in enumerate(zip(g['ids'], g['names'], cells)):
        try:
            parts = ap.split_and_crop(None, cell, 'stack' if i in stack else None, 'top' if i in top else 'keep' if i in keep else 'bottom', i in solo)
            problems = ap.check(cell, parts)
            if i in reverse: parts = parts[::-1]
        except SystemExit as e:
            parts, problems = [], [str(e)]
        if i in skip: problems = ['skipped: wrong movement'] + problems
        if i in force and parts and not (i in skip): problems = []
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
                name = f"gpt-{re.sub(r'[/:]', '_', ex_id)}-{n}.svg"  # m: ids (0.24.0 versions) -> gpt-m_<slug>
                open(os.path.join(root, 'drawings', name), 'w').write(svg)
                names.append(name)
            extra[ex_id] = names
            print('added', ex_id)
        json.dump(extra, open(os.path.join(root, 'extra-drawings.json'), 'w'), indent=1)

if __name__ == '__main__':
    main(sys.argv[1:])
