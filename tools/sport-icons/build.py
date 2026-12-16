"""Draws the 16x16 pixel sport icons and writes data/sport-icons.json (same format as data/food-icons.json:
rows of characters + a palette). Run: python3 build.py (writes the JSON and a contact sheet)."""
import json, os
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..')
K = (24, 24, 28)  # outline

def new(): im = Image.new('RGBA', (16, 16), (0, 0, 0, 0)); return im, ImageDraw.Draw(im)
def px(d, pts, c):
    for x, y in pts: d.point((x, y), fill=c)

def ball(fill, seam):
    im, d = new(); d.ellipse((1, 1, 14, 14), fill=fill, outline=K); return im, d
def basketball():
    im, d = ball((240, 120, 40), K)
    d.line((8, 2, 8, 13), fill=K); d.line((2, 8, 13, 8), fill=K)
    d.arc((-4, 2, 6, 13), -60, 60, fill=K); d.arc((9, 2, 19, 13), 120, 240, fill=K)
    px(d, [(5, 4), (11, 4)], (255, 170, 90)); return im
def volleyball():
    im, d = ball((250, 250, 245), K)
    d.arc((4, -6, 20, 9), 100, 190, fill=(40, 90, 200)); d.arc((-4, 4, 10, 18), 270, 360, fill=(40, 90, 200))
    d.arc((5, 6, 19, 20), 180, 260, fill=(240, 200, 40)); d.line((7, 7, 9, 9), fill=K)
    px(d, [(4, 4)], (255, 255, 255)); return im
def football():
    im, d = ball((250, 250, 250), K)
    d.polygon([(8, 5), (10, 7), (9, 10), (7, 10), (6, 7)], fill=K)
    px(d, [(8, 2), (7, 2), (9, 2), (2, 7), (2, 8), (13, 7), (13, 8), (4, 12), (5, 13), (11, 12), (10, 13)], K)
    d.line((8, 3, 8, 4), fill=K); d.line((3, 7, 5, 7), fill=K); d.line((11, 7, 12, 7), fill=K); d.line((6, 11, 5, 12), fill=K); d.line((10, 11, 11, 12), fill=K)
    return im
def handball():
    im, d = ball((40, 110, 220), K)
    d.pieslice((1, 1, 14, 14), 200, 340, fill=(230, 60, 60), outline=K); d.line((3, 9, 12, 9), fill=(250, 250, 250)); return im
def padel():
    im, d = new()
    d.ellipse((1, 0, 11, 10), fill=(40, 40, 48), outline=K); d.ellipse((2, 1, 10, 9), fill=(70, 160, 230))
    for x, y in [(4, 3), (6, 3), (8, 3), (4, 5), (6, 5), (8, 5), (5, 7), (7, 7)]: d.point((x, y), fill=(20, 60, 110))
    d.line((6, 10, 6, 15), fill=(40, 40, 48)); d.line((7, 10, 7, 15), fill=(60, 60, 70))
    d.ellipse((11, 10, 15, 14), fill=(210, 240, 60), outline=(120, 150, 20)); return im
def tennis():
    im, d = new(); d.ellipse((2, 2, 13, 13), fill=(210, 240, 60), outline=(110, 140, 20))
    d.arc((-3, 2, 7, 13), -70, 70, fill=(255, 255, 255)); d.arc((8, 2, 18, 13), 110, 250, fill=(255, 255, 255)); return im
def badminton():
    im, d = new()
    d.polygon([(4, 1), (11, 1), (10, 9), (5, 9)], fill=(250, 250, 250), outline=K)
    d.line((6, 2, 7, 8), fill=(200, 200, 210)); d.line((9, 2, 8, 8), fill=(200, 200, 210))
    d.rectangle((5, 9, 10, 10), fill=(230, 60, 60)); d.ellipse((5, 10, 10, 14), fill=(245, 245, 240), outline=K); return im
def running():
    im, d = new()
    d.polygon([(2, 7), (6, 6), (8, 8), (13, 9), (14, 11), (14, 12), (2, 12)], fill=(255, 90, 90), outline=K)
    d.line((2, 13, 14, 13), fill=(250, 250, 250)); d.line((2, 14, 14, 14), fill=K)
    d.line((4, 8, 6, 10), fill=(255, 255, 255)); d.line((7, 9, 8, 10), fill=(255, 255, 255))
    px(d, [(0, 4), (1, 4), (0, 7), (1, 9)], (150, 150, 160)); return im
def walking():
    im, d = new()
    for ox, oy in [(2, 7), (9, 1)]:
        d.ellipse((ox, oy + 2, ox + 4, oy + 8), fill=(120, 90, 60), outline=K)
        for i in range(3): d.point((ox + i * 2 - (0 if i else 0), oy), fill=(120, 90, 60))
    return im
def cycling():
    im, d = new()
    for cx in (3, 12): d.ellipse((cx - 3, 8, cx + 3, 14), outline=K); d.point((cx, 11), fill=K)
    d.line((3, 11, 7, 7), fill=(40, 170, 110)); d.line((7, 7, 12, 11), fill=(40, 170, 110)); d.line((7, 7, 7, 11), fill=(40, 170, 110))
    d.line((7, 11, 3, 11), fill=(40, 170, 110)); d.line((11, 5, 12, 11), fill=(40, 170, 110))
    d.line((6, 5, 8, 5), fill=K); d.line((10, 4, 12, 4), fill=K); return im
def swimming():
    im, d = new()
    d.ellipse((3, 3, 7, 7), fill=(240, 190, 150), outline=K); d.rectangle((3, 3, 7, 4), fill=(230, 60, 60))
    d.line((8, 6, 13, 3), fill=(240, 190, 150)); d.line((8, 7, 13, 4), fill=K)
    for y, col in [(9, (60, 140, 230)), (12, (40, 110, 200))]:
        for x in range(0, 16): d.point((x, y + (1 if (x // 2) % 2 else 0)), fill=col)
    d.rectangle((0, 14, 15, 15), fill=(40, 110, 200)); return im
def boxing():
    im, d = new()
    d.rounded_rectangle((2, 1, 12, 11), 4, fill=(220, 40, 50), outline=K)
    d.rounded_rectangle((0, 5, 4, 10), 2, fill=(200, 30, 40), outline=K)
    d.rectangle((4, 11, 11, 14), fill=(250, 250, 250), outline=K); d.line((5, 3, 8, 3), fill=(255, 120, 120)); return im
def yoga():
    im, d = new()
    for box, col in [((6, 1, 9, 9), (190, 120, 230)), ((1, 5, 7, 11), (160, 90, 210)), ((8, 5, 14, 11), (160, 90, 210))]:
        d.ellipse(box, fill=col, outline=K)
    d.rectangle((1, 12, 14, 13), fill=(60, 170, 120)); return im
def rowing():
    im, d = new()
    d.line((1, 14, 14, 1), fill=(150, 100, 50), width=1); d.line((1, 1, 14, 14), fill=(150, 100, 50))
    d.polygon([(11, 1), (15, 0), (15, 3), (13, 4)], fill=(230, 180, 60), outline=K); d.polygon([(11, 14), (15, 15), (15, 12), (13, 11)], fill=(230, 180, 60), outline=K); return im
def hiking():
    im, d = new()
    d.polygon([(0, 14), (6, 3), (11, 10), (13, 7), (15, 14)], fill=(110, 120, 140), outline=K)
    d.polygon([(4, 7), (6, 3), (8, 6), (7, 7), (6, 6), (5, 7)], fill=(250, 250, 250)); d.line((0, 15, 15, 15), fill=(60, 160, 80)); return im
def dancing():
    im, d = new()
    d.ellipse((1, 10, 6, 14), fill=(255, 120, 180), outline=K); d.ellipse((9, 8, 14, 12), fill=(255, 120, 180), outline=K)
    d.line((5, 3, 5, 11), fill=K); d.line((13, 1, 13, 9), fill=K); d.polygon([(5, 2), (13, 0), (13, 3), (5, 5)], fill=K); return im
def climbing():
    im, d = new()
    d.rounded_rectangle((4, 0, 11, 15), 3, outline=(230, 150, 40), width=2); d.line((11, 4, 11, 8), fill=(0, 0, 0, 0))
    d.line((12, 5, 12, 8), fill=(120, 120, 130)); return im
def tabletennis():
    im, d = new()
    d.ellipse((1, 1, 11, 11), fill=(220, 50, 50), outline=K); d.line((9, 9, 14, 14), fill=(150, 100, 50), width=2)
    d.ellipse((11, 1, 14, 4), fill=(250, 250, 250), outline=K); return im
def golf():
    im, d = new()
    d.line((7, 1, 7, 13), fill=K); d.polygon([(8, 1), (14, 3), (8, 5)], fill=(230, 50, 50))
    d.ellipse((1, 11, 14, 15), fill=(70, 180, 80)); d.point((7, 13), fill=K); return im
def skating():
    im, d = new()
    d.polygon([(3, 2), (8, 2), (8, 7), (13, 8), (13, 11), (3, 11)], fill=(250, 250, 250), outline=K)
    d.line((2, 13, 14, 13), fill=(160, 170, 190)); d.line((4, 12, 4, 13), fill=K); d.line((12, 12, 12, 13), fill=K); return im
def other():
    im, d = new()
    d.polygon([(9, 0), (3, 9), (7, 9), (5, 15), (13, 5), (9, 5), (11, 0)], fill=(250, 200, 40), outline=K); return im

ICONS = {n: f() for n, f in [('basketball', basketball), ('volleyball', volleyball), ('football', football), ('handball', handball),
    ('padel', padel), ('tennis', tennis), ('badminton', badminton), ('running', running), ('walking', walking), ('cycling', cycling),
    ('swimming', swimming), ('boxing', boxing), ('yoga', yoga), ('rowing', rowing), ('hiking', hiking), ('dancing', dancing),
    ('climbing', climbing), ('tabletennis', tabletennis), ('golf', golf), ('skating', skating), ('other', other)]}

# Hand-drawn grids (clearer than the shapes above). Letters map to colours in COL.
COL = {'K': K, 'W': (250, 250, 250), 'B': (40, 90, 200), 'Y': (245, 200, 40), 'S': (240, 190, 150), 'T': (40, 170, 160),
       'P': (60, 64, 90), 'M': (60, 170, 120), 'O': (170, 120, 60), 'H': (150, 95, 50), 'A': (70, 150, 230), 'B': (110, 110, 245), 'R': (230, 70, 80), 'G': (205, 205, 215), 'V': (150, 160, 178)}
GRIDS = {
 'sauna': """
................
...V....V.......
..V....V........
...V....V....H..
..V....V....H...
...V....V..H....
..........H.....
.KKKKKKKKHKKKK..
.KAAAAAAAAAAAK..
.KOOOOOOOOOOOK..
..KOOOOOOOOOK...
..KGGGGGGGGGK...
..KOOOOOOOOOK...
..KOOOOOOOOOK...
...KGGGGGGGK....
...KKKKKKKKK....""",
 'indoorclimb': """
................
.GGGGGGGGGGGGGG.
.GGRGGGGGGGGYGG.
.GGGSGGGGGGGGGG.
.GGGGTGSSGGGGGG.
.GGGGGTSSGGGGMG.
.GYGGGTTTTGGGGG.
.GGGGGTTTTTSGGG.
.GGGGGTTTTGGOGG.
.GGGGGBBBBGGGGG.
.GMGGBBGGBBGGGG.
.GGGGBGGGGBGGRG.
.GGGSGGGGGGSGGG.
.GGGRGGGGGGYGGG.
.HHHHHHHHHHHHHH.
................""",
 'gym': """
................
................
................
..BB........BB..
.BBBB......BBBB.
.BBBB......BBBB.
.BBBBGGGGGGBBBB.
.BBBBGGGGGGBBBB.
.BBBB......BBBB.
.BBBB......BBBB.
..BB........BB..
................
................
................
................
................""",
 'football': """
................
.....KKKKKK.....
...KKWWWWWWKK...
..KWWWWKKWWWWK..
..KWWWKKKKWWWK..
.KWWWKKKKKKWWWK.
.KKWWWKKKKWWWKK.
.KKKWWWKKWWWKKK.
.KKWWWWWWWWWWKK.
.KWWWWWWWWWWWWK.
.KWWKKWWWWKKWWK.
..KKKKWWWWKKKK..
..KWKKWWWWKKWK..
...KKWWWWWWKK...
.....KKKKKK.....
................""",
 'volleyball': """
................
.....KKKKKK.....
...KKYYYYWWKK...
..KYYYYYWWWWWK..
..KYYYYWWWBBBK..
.KWWWWWWWBBBBBK.
.KWWWWWWBBBBBBK.
.KBBBWWWBBBBBWK.
.KBBBBBWWWWWWWK.
.KBBBBBBWWYYYYK.
.KWBBBBBWWYYYYK.
..KWWBBWWYYYYK..
..KWWWWWYYYYYK..
...KKWWYYYYKK...
.....KKKKKK.....
................""",
 'walking': """
................
.......SS.......
......SSSS......
.......SS.......
......TTTT......
.....TTTTTT.....
.....S.TT.S.....
......TTTT......
......PPPP......
......PP.PP.....
.....PP...PP....
.....PP....PP...
....PP......P...
....KK.....KK...
................
................""",
 'yoga': """
................
................
.......SS.......
......SSSS......
.......SS.......
......TTTT......
.....TTTTTT.....
....STTTTTTS....
...S.TTTTTT.S...
.....TTTTTT.....
...PPPPPPPPPP...
..PPPPPPPPPPPP..
..MMMMMMMMMMMM..
................
................
................""",
 'rowing': """
................
................
.......SS.......
.......SS.......
.O....TTTT....O.
..O..TTTTTT..O..
...O...TT...O...
....OOOTTOOO....
.HHHHHHHHHHHHHH.
..HHHHHHHHHHHH..
...HHHHHHHHHH...
.AA.AA.AA.AA.AA.
A..A..A..A..A..A
................
................
................""",
}
def from_grid(g):
    im, d = new()
    for y, row in enumerate(g.strip('\n').split('\n')):
        for x, ch in enumerate(row):
            if ch in COL: d.point((x, y), fill=COL[ch])
    return im
for _n, _g in GRIDS.items(): ICONS[_n] = from_grid(_g)

CH = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
out = {}
for name, im in ICONS.items():
    pal, rows = {}, []
    for y in range(16):
        row = ''
        for x in range(16):
            r, g, b, a = im.getpixel((x, y))
            if a < 128: row += '.'; continue
            hexc = '#%02x%02x%02x' % (r, g, b)
            if hexc not in pal: pal[hexc] = CH[len(pal)]
            row += pal[hexc]
        rows.append(row)
    out[name] = {'rows': rows, 'palette': {v: k for k, v in pal.items()}}
json.dump({'size': 16, 'icons': out}, open(os.path.join(ROOT, 'data', 'sport-icons.json'), 'w'), separators=(',', ':'))
sheet = Image.new('RGB', (len(ICONS) * 90 + 10, 110), (40, 42, 48))
for i, (n, im) in enumerate(ICONS.items()): sheet.paste(im.resize((80, 80), Image.NEAREST), (10 + i * 90, 15), im.resize((80, 80), Image.NEAREST))
sheet.save(os.path.join(HERE, 'sheet.png')); print(len(out), 'icons')
