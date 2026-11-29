import json, random, sys, re, os
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
P = os.path.join(ROOT, "data", "food-icons.json")
d = json.load(open(P))
foods = json.load(open(os.path.join(ROOT, "data", "foods", "foods.json")))["foods"]
errs = []
assert set(d) == {"size", "default", "icons", "groupMap", "keywords"}, set(d)
if d["size"] != 16: errs.append("size")
icons = d["icons"]
for n, ic in icons.items():
    if set(ic) != {"palette", "rows"}: errs.append(f"{n}: keys {set(ic)}")
    if len(ic["rows"]) != 16: errs.append(f"{n}: {len(ic['rows'])} rows")
    for k, v in ic["palette"].items():
        if len(k) != 1 or k == "." or not re.fullmatch(r"#[0-9a-fA-F]{6}", v): errs.append(f"{n}: palette {k}={v}")
    for i, r in enumerate(ic["rows"]):
        if len(r) != 16: errs.append(f"{n}: row {i} len {len(r)}")
        for c in r:
            if c != "." and c not in ic["palette"]: errs.append(f"{n}: row {i} char {c!r} not in palette")
    if all(set(r) == {"."} for r in ic["rows"]): errs.append(f"{n}: empty")
if d["default"] not in icons: errs.append("default missing")
groups = {f["group"] for f in foods}
for g in groups:
    if g not in d["groupMap"]: errs.append(f"group missing: {g!r}")
for g, v in d["groupMap"].items():
    if v not in icons: errs.append(f"groupMap {g!r} -> {v} missing")
    if g not in groups: errs.append(f"groupMap has unknown group {g!r}")
seen = set()
for kw in d["keywords"]:
    if not (isinstance(kw, list) and len(kw) == 2): errs.append(f"bad keyword {kw}"); continue
    if kw[0] != kw[0].lower() or not kw[0]: errs.append(f"keyword not lowercase {kw}")
    if kw[1] not in icons: errs.append(f"keyword {kw} -> missing icon")
    if kw[0] in seen: errs.append(f"dup keyword {kw[0]}")
    seen.add(kw[0])
used = set(d["groupMap"].values()) | {k[1] for k in d["keywords"]} | {d["default"]}
unused = set(icons) - used
print("icons:", len(icons), "groups:", len(groups), "keywords:", len(d["keywords"]), "unused icons:", sorted(unused))
print("VALIDATION", "FAILED" if errs else "PASSED")
for e in errs: print("  ", e)

def resolve(f):
    en = f["en"].lower()
    for k, v in d["keywords"]:
        if k in en: return v, k
    return d["groupMap"].get(f["group"], d["default"]), None

mode = sys.argv[1] if len(sys.argv) > 1 else "sample"
if mode == "sample":
    random.seed(int(sys.argv[2]) if len(sys.argv) > 2 else 1)
    pick = random.sample(foods, 60)
    must = [f for f in foods if f["en"] in ("Apple, raw, all varieties", "Banana, raw") or any(
        s in f["en"].lower() for s in ("pineapple", "peanut butter", "ice cream", "aubergine", "coconut", "grapefruit", "sweet potato"))]
    for f in pick + must:
        ic, k = resolve(f)
        print(f"{ic:11s} <- {f['en'][:60]:60s} [{f['group'][:28]}] kw={k}")
elif mode == "over":   # keyword overrides differing from group icon
    for f in foods:
        ic, k = resolve(f)
        if k and ic != d["groupMap"][f["group"]]:
            print(f"{ic:10s}|{k:14s}|{f['en'][:58]:58s}|{f['group'][:22]}")
elif mode == "nokw":
    for f in foods:
        ic, k = resolve(f)
        if not k: print(f"{ic:10s}|{f['en'][:60]:60s}|{f['group'][:25]}")
elif mode == "dump":   # every food: en | group | icon | how
    for f in foods:
        ic, k = resolve(f)
        print(f"{f['en']} | {f['group']} | {ic} | {'keyword ' + repr(k) if k else 'group'}")
elif mode == "audit":  # compact: per group, per (icon, keyword) the food names
    import collections
    by = collections.OrderedDict()
    for f in sorted(foods, key=lambda f: f["group"]):
        ic, k = resolve(f)
        by.setdefault(f["group"], collections.OrderedDict()).setdefault((ic, k), []).append(f["en"])
    only = sys.argv[2:]
    for g, m in by.items():
        if only and not any(o.lower() in g.lower() for o in only): continue
        print(f"## {g} (group -> {d['groupMap'][g]})")
        for (ic, k), names in sorted(m.items(), key=lambda x: x[0][0]):
            print(f"  {ic} [{k or 'group'}]: " + " ; ".join(names))
elif mode == "counts":
    import collections
    c = collections.Counter(resolve(f)[0] for f in foods)
    print(sorted(c.items(), key=lambda x: -x[1]))
elif mode == "dead":
    hit = {}
    for f in foods:
        ic, k = resolve(f)
        hit[k] = hit.get(k, 0) + 1
    print("unused keywords:", [k for k, v in d["keywords"] if k not in hit])
sys.exit(1 if errs else 0)
