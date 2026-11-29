import json, sys
from PIL import Image, ImageDraw
d = json.load(open("/home/user/ultimateapp/data/food-icons.json"))
names = list(d["icons"])
if len(sys.argv) > 2:
    names = [n for n in names if n in sys.argv[2:]]
S = int(sys.argv[1]) if len(sys.argv) > 1 else 8
COLS = 9 if len(names) > 12 else max(1, min(6, len(names)))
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
out = "/tmp/claude-0/-home-user/5ff99a7d-f049-5d68-9a2a-ac90e322e4fb/scratchpad/" + ("food-icons-sheet.png" if len(sys.argv) <= 2 else "part.png")
img.save(out)
print(out, img.size)
