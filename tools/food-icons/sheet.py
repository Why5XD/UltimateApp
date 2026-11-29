import json, sys, os, tempfile
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
# usage: sheet.py [scale] [icon names...]   output dir: $FOOD_ICON_OUT or the system temp dir
from PIL import Image, ImageDraw
d = json.load(open(os.path.join(ROOT, "data", "food-icons.json")))
names = list(d["icons"])
if len(sys.argv) > 2:
    names = [n for n in names if n in sys.argv[2:]]
S = int(sys.argv[1]) if len(sys.argv) > 1 else 8
COLS = 16 if len(names) > 60 else 12 if len(names) > 12 else max(1, min(6, len(names)))
CW, CH = 16 * S + 24, 16 * S + 30
rows = (len(names) + COLS - 1) // COLS
img = Image.new("RGB", (COLS * CW, rows * CH), "#070b18")
dr = ImageDraw.Draw(img)
for i, n in enumerate(names):
    ic = d["icons"][n]
    ox, oy = (i % COLS) * CW + 12, (i // COLS) * CH + 8
    for y, r in enumerate(ic["rows"]):
        for x, c in enumerate(r):
            if c != ".":
                dr.rectangle([ox + x * S, oy + y * S, ox + x * S + S - 1, oy + y * S + S - 1], fill=ic["palette"][c])
    dr.text((ox, oy + 16 * S + 6), n, fill="#c8d2e6")
out = os.path.join(os.environ.get("FOOD_ICON_OUT", tempfile.gettempdir()), ("food-icons-sheet.png" if len(sys.argv) <= 2 else "part.png"))
img.save(out)
print(out, img.size)
