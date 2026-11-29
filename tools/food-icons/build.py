import json, sys, os, importlib
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import icons_src, icons_fruit, icons_meat, icons_sea, icons_more, mapping
OUT = os.path.normpath(os.path.join(HERE, "..", "..", "data", "food-icons.json"))

def build_icon(name, palette, rows, noout):
    rows = [r for r in rows]
    assert len(rows) <= 16, (name, "too many rows", len(rows))
    g = []
    for i, r in enumerate(rows):
        assert len(r) <= 16, (name, i, r, len(r))
        g.append(list(r.ljust(16, ".")))
    while len(g) < 16:
        g.append(list("." * 16))
    out = [row[:] for row in g]
    for y in range(16):
        for x in range(16):
            if g[y][x] != ".":
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < 16 and 0 <= ny < 16 and g[ny][nx] != "." and g[ny][nx] not in noout:
                    out[y][x] = "k"
                    break
    used = set("".join("".join(r) for r in out)) - {"."}
    pal = {k: v for k, v in palette.items() if k in used}
    missing = used - set(palette)
    assert not missing, (name, missing)
    return {"palette": pal, "rows": ["".join(r) for r in out]}

icons = {}
problems = []
for n, v in icons_src.I.items():
    try:
        icons[n] = build_icon(n, *v)
    except AssertionError as e:
        problems.append(str(e))
if problems:
    print("\n".join(problems)); sys.exit(1)
doc = {"size": 16, "default": "plate", "icons": icons,
       "groupMap": mapping.GROUP_MAP, "keywords": [list(k) for k in mapping.KEYWORDS]}

# compact but readable JSON: one row string per line would be huge; keep rows on one line each icon
def dump(doc):
    parts = ['{\n  "size": 16,\n  "default": %s,\n  "icons": {\n' % json.dumps(doc["default"])]
    items = []
    for n, ic in doc["icons"].items():
        rows = ",\n        ".join(json.dumps(r) for r in ic["rows"])
        items.append('    %s: {\n      "palette": %s,\n      "rows": [\n        %s\n      ]\n    }' % (json.dumps(n), json.dumps(ic["palette"]), rows))
    parts.append(",\n".join(items))
    parts.append('\n  },\n  "groupMap": {\n')
    parts.append(",\n".join("    %s: %s" % (json.dumps(k), json.dumps(v)) for k, v in doc["groupMap"].items()))
    parts.append('\n  },\n  "keywords": [\n')
    parts.append(",\n".join("    " + json.dumps(k) for k in doc["keywords"]))
    parts.append("\n  ]\n}\n")
    return "".join(parts)

s = dump(doc)
json.loads(s)
open(OUT, "w").write(s)
print("wrote", OUT, len(icons), "icons")
