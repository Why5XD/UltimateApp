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


def drop_edge_bits(half, side, share=0.25):
    """Remove loose pieces of the OTHER figure that the cut left at one edge ('left' or 'right'): every ink blob that
    touches that edge and is small (< share of this half's ink) is painted white. Works on an 'L' image."""
    from PIL import ImageDraw
    m = half.point(lambda v: 0 if v < WHITE else 255)          # ink = 0
    total = m.histogram()[0] or 1
    x = 0 if side == 'left' else m.width - 1
    out = half.copy()
    for y in range(m.height):
        if m.getpixel((x, y)) != 0: continue
        probe = m.copy(); ImageDraw.floodfill(probe, (x, y), 128)
        size = probe.histogram()[128]
        blob = probe.point(lambda v: 255 if v == 128 else 0)
        m.paste(255, mask=blob)                                 # do not visit this blob again
        if size < total * share: out.paste(255, mask=blob)
    return out


def drop_specks(half, share=0.02, margin=6):
    """Remove small loose marks that lie OUTSIDE the main figure (stray bits of a neighbouring drawing): ink blobs
    smaller than `share` of all ink whose box is not inside the box of the big blobs (+ margin). Details inside the
    figure (eyes, small lines) are kept."""
    from PIL import ImageDraw
    m = half.point(lambda v: 0 if v < WHITE else 255)
    total = m.histogram()[0] or 1
    blobs, work = [], m.copy()
    px = work.load()
    for y in range(work.height):
        for x in range(work.width):
            if px[x, y] != 0: continue
            ImageDraw.floodfill(work, (x, y), 128)
            mask = work.point(lambda v: 255 if v == 128 else 0)
            blobs.append((mask.histogram()[255], mask.getbbox(), mask))
            work.paste(255, mask=mask); px = work.load()
    big = [b for n, b, _ in blobs if n >= total * share]
    if not big: return half
    bx = (min(b[0] for b in big) - margin, min(b[1] for b in big) - margin, max(b[2] for b in big) + margin, max(b[3] for b in big) + margin)
    out = half.copy()
    for n, b, mask in blobs:
        inside = b[0] >= bx[0] and b[1] >= bx[1] and b[2] <= bx[2] and b[3] <= bx[3]
        if n < total * share and not inside: out.paste(255, mask=mask)
    return out


def split_and_crop(path, im=None):
    """path: a file, or im: an already loaded PIL image (one row cut from a grid picture)."""
    rgb = im if im is not None else Image.open(path)
    im = rgb.convert('L')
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
    # stray bits: at the cut between the two men (share 25%) and at the outer edges of the cell (bits of the
    # neighbouring exercise, share 15%), then loose specks outside the figure
    left_half = drop_edge_bits(drop_edge_bits(im.crop((0, 0, cut, h)), 'right'), 'left', 0.15)
    right_half = drop_edge_bits(drop_edge_bits(im.crop((cut, 0, w, h)), 'left'), 'right', 0.15)
    halves = [drop_specks(left_half), drop_specks(right_half)]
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


def align_pair(frames, anchor='bottom', scale2=1.0, pad=24, height=640):
    """Two drawings of one exercise at the SAME scale (source pixels), each cropped to its ink, pasted on one canvas so
    the part that stays still lines up: anchor='bottom' = centre of the lowest ink (feet / floor / bench), 'top' = the
    highest ink (a pull-up bar). scale2 resizes frame 2 when the artist drew it at another size. Returns 2 images."""
    imgs = []
    for k, f in enumerate(frames):
        g = f.convert('L').point(lambda v: 255 if v > WHITE else v)
        b = g.point(lambda v: 255 if v < 160 else 0).getbbox()
        if not b: raise SystemExit('a frame has no drawing')
        g = g.crop(b)
        if k == 1 and scale2 != 1.0: g = g.resize((round(g.width * scale2), round(g.height * scale2)), Image.LANCZOS)
        imgs.append(g)
    def anchor_of(g):
        m = g.point(lambda v: 255 if v < 160 else 0); h = max(4, g.height * 15 // 100)
        band = m.crop((0, g.height - h if anchor == 'bottom' else 0, g.width, g.height if anchor == 'bottom' else h))
        xs = [x for x in range(0, band.width, 2) for y in range(0, band.height, 2) if band.getpixel((x, y))]
        return (sum(xs) / len(xs) if xs else g.width / 2), (g.height if anchor == 'bottom' else 0)
    an = [anchor_of(g) for g in imgs]
    left = max(ax for ax, _ in an); right = max(g.width - ax for g, (ax, _) in zip(imgs, an))
    if anchor == 'bottom':
        up = max(g.height for g in imgs); W, H = int(left + right) + 2 * pad, int(up) + 2 * pad
        pos = [(int(pad + left - ax), int(pad + up - g.height)) for g, (ax, _) in zip(imgs, an)]
    else:
        down = max(g.height for g in imgs); W, H = int(left + right) + 2 * pad, int(down) + 2 * pad
        pos = [(int(pad + left - ax), pad) for g, (ax, _) in zip(imgs, an)]
    out = []
    for g, xy in zip(imgs, pos):
        c = Image.new('L', (W, H), 255); c.paste(g, xy)
        if c.height > height: c = c.resize((round(c.width * height / c.height), height), Image.LANCZOS)
        out.append(c.point(lambda v: 255 if v > WHITE else v).quantize(colors=16, dither=Image.Dither.NONE))
    return out


def check(rgb, parts):
    """Automatic checks on one exercise picture. Returns a list of problems ([] = looks fine)."""
    issues = []
    small = rgb.convert('RGB').resize((max(1, rgb.width // 4), max(1, rgb.height // 4)))
    coloured = sum(1 for r, g, b in small.getdata() if max(r, g, b) - min(r, g, b) > 45)
    if coloured > small.width * small.height * 0.003: issues.append('has colour')
    boxes = [p.convert('L').point(lambda v: 255 if v < 160 else 0).getbbox() for p in parts]
    if not all(boxes): return issues + ['a figure is missing']
    hs = [b[3] - b[1] for b in boxes]; ws = [b[2] - b[0] for b in boxes]
    if max(hs) / max(1, min(hs)) > 1.6 and max(ws) / max(1, min(ws)) > 1.6: issues.append('the two figures are very different sizes')
    if min(max(b[2] - b[0], b[3] - b[1]) for b in boxes) < 120: issues.append('drawing is very small')
    a, b = [p.convert('L').resize((64, 64)) for p in parts]
    diff = sum(abs(x - y) for x, y in zip(a.getdata(), b.getdata())) / (64 * 64)
    if diff < 3: issues.append('the two positions look the same')
    return issues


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
        parts = split_and_crop(img)
        problems = check(Image.open(img), parts)
        if problems: print('CHECK', ex_id, '->', '; '.join(problems))
        for n, part in enumerate(parts, 1):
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
