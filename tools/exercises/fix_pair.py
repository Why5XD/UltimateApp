"""Fixes a two-position drawing pair whose figures were drawn at different sizes (or with a stray line):
python3 fix_pair.py <frame1.png> <frame2.png> <scale for frame 2> [<px to blank at frame 2's left edge> [<px to blank at frame 1's right edge>]]
Frame 2 is scaled, both are cropped to their ink and pasted on one canvas lined up by the bottom-centre of the
figure (where it touches the floor), then saved over the same files (greyscale, white background, 640 px high)."""
import sys
from PIL import Image
a_path, b_path, k = sys.argv[1], sys.argv[2], float(sys.argv[3])
blank = int(sys.argv[4]) if len(sys.argv) > 4 else 0
blank_a = int(sys.argv[5]) if len(sys.argv) > 5 else 0
def ink(im): return im.point(lambda v: 255 if v < 160 else 0).getbbox()
a = Image.open(a_path).convert('L'); b = Image.open(b_path).convert('L')
if blank: b.paste(255, (0, 0, blank, b.height))
if blank_a: a.paste(255, (a.width - blank_a, 0, a.width, a.height))
a = a.crop(ink(a)); b = b.crop(ink(b))
b = b.resize((round(b.width * k), round(b.height * k)), Image.LANCZOS)
def anchor(im):  # centre of the ink in the lowest 15% rows, bottom edge
    m = im.point(lambda v: 255 if v < 160 else 0); h = max(4, im.height * 15 // 100)
    band = m.crop((0, im.height - h, im.width, im.height)); xs = [x for x in range(band.width) for y in range(band.height) if band.getpixel((x, y))]
    return (sum(xs) / len(xs) if xs else im.width / 2), im.height
(ax, ay), (bx, by) = anchor(a), anchor(b)
left = max(ax, bx); right = max(a.width - ax, b.width - bx); up = max(ay, by); pad = 24
W, H = int(left + right) + 2 * pad, int(up) + 2 * pad
for im, (x, y), path in ((a, (ax, ay), a_path), (b, (bx, by), b_path)):
    c = Image.new('L', (W, H), 255); c.paste(im, (int(pad + left - x), int(pad + up - y)))
    if c.height != 640: c = c.resize((round(c.width * 640 / c.height), 640), Image.LANCZOS)
    c.point(lambda v: 255 if v > 235 else v).quantize(colors=16, dither=Image.Dither.NONE).save(path, optimize=True)
print('fixed', a_path, b_path, W, H)
