"""Supplements sold in Denmark (0.23.0, owner: "find ... supplements you can buy in Denmark that have a barcode I can scan,
... and add their barcode as well").

Reads tools/supplements/dk-supplements.json (research: every product with its label per ONE tick, the barcodes seen next
to it on a shop / Open Food Facts page, sources and evidence) and writes data/supplements.json, which js/habits.js loads
into PILLS (the supplement tracker: each tick adds the dose's vitamins & minerals to the day). Scanning a barcode in the
setup sheet or in Add food finds the product.

    python3 tools/supplements/build.py [research.json]

Checks (a product that fails is left out and printed; a single bad barcode is dropped, the product kept):
key slug, unique, not one of the built-in keys; kind multi|other; icon from the habit icons; goal 1-10; short <= 18;
"n" only the app's nutrient keys, each > 0 and under a per-tick ceiling (a typo like vitamin D 1000 µg is refused);
"extra" rows [label, amount > 0, unit mg|µg|g|mL|IU|CFU|billion CFU, reference >= 0]; barcodes pass the GS1 check digit
and are not used twice. A research product that IS one of the built-in bottles (same brand + name) only adds its
barcodes to that built-in key.
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tools/supplements/dk-supplements.json')
OUT = os.path.join(ROOT, 'data/supplements.json')

BUILT_IN = {  # js/habits.js PILLS: research rows for these bottles only bring barcodes
    'spektro': r'solaray.*spektro(?!.*50)', 'webber-men50': r'webber.*(men|mænd).*50', 'webber-omega3': r'webber.*omega',
    'kirkland-gcm': r'kirkland.*glucosamin',
}
ICONS = {'pill', 'drop', 'vitamins', 'creatine', 'shaker', 'leaf', 'heart', 'star', 'tooth'}
# per ONE tick: ceilings far above any real label (EU tolerable upper levels x ~2-4), to catch unit typos
CEIL = {'vitA': 3000, 'vitD': 125, 'vitE': 600, 'vitK': 1000, 'vitC': 3000, 'vitB1': 300, 'vitB2': 300, 'niacin': 1000,
        'vitB6': 200, 'folate': 1500, 'vitB12': 5000, 'calcium': 1500, 'magnesium': 800, 'iron': 120, 'zinc': 60,
        'selenium': 400, 'iodine': 1200, 'potassium': 2000, 'phosphorus': 1500}
UNITS = {'mg', 'µg', 'g', 'mL', 'IU', 'CFU', 'billion CFU', 'mia. CFU'}


def gs1_ok(code):
    if not re.fullmatch(r'\d{8}|\d{12,14}', code): return False
    d = [int(c) for c in code]
    s = sum(v * (3 if i % 2 == 0 else 1) for i, v in enumerate(reversed(d[:-1])))
    return (10 - s % 10) % 10 == d[-1]


def main():
    res = json.load(open(SRC, encoding='utf-8'))
    out, codes, bad, notes = {}, {}, [], []
    for p in res.get('products', []):
        key = str(p.get('key') or '')
        name = str(p.get('name') or '').strip()
        label = f'{key} ({name})'
        built = next((k for k, rx in BUILT_IN.items() if re.search(rx, name, re.I)), None)
        bcs = []
        for c in p.get('barcodes') or []:
            c = re.sub(r'\D', '', str(c))
            if not gs1_ok(c): notes.append(f'{label}: barcode {c} fails the check digit, dropped'); continue
            k0 = c.lstrip('0')
            if k0 in codes and codes[k0] != (built or key): notes.append(f'{label}: barcode {c} already used by {codes[k0]}, dropped'); continue
            bcs.append(k0)
        if built:
            for c in bcs: codes[c] = built
            notes.append(f'{label}: is the built-in "{built}", added {len(bcs)} barcode(s)')
            continue
        why = None
        n = p.get('n') or {}
        ex = p.get('extra') or []
        if not re.fullmatch(r'[a-z0-9]+(-[a-z0-9]+)*', key) or key in BUILT_IN: why = 'key'
        elif key in out: why = 'key used twice'
        elif not name: why = 'no name'
        elif p.get('kind') not in ('multi', 'other'): why = 'kind'
        elif p.get('icon') not in ICONS: why = f'icon {p.get("icon")}'
        elif not isinstance(p.get('goal'), (int, float)) or not 1 <= p['goal'] <= 10: why = f'goal {p.get("goal")}'
        elif not str(p.get('short') or '').strip() or len(str(p['short'])) > 18: why = 'short name'
        elif not str(p.get('item') or '').strip() or not str(p.get('dose') or '').strip(): why = 'item / dose'
        elif any(k not in CEIL for k in n): why = 'unknown nutrient ' + ','.join(k for k in n if k not in CEIL)
        elif any(not isinstance(v, (int, float)) or not 0 < v <= CEIL[k] for k, v in n.items()):
            why = 'amount out of range ' + ','.join(f'{k}={v}' for k, v in n.items() if not isinstance(v, (int, float)) or not 0 < v <= CEIL[k])
        elif not n and not ex: why = 'nothing in it'
        else:
            for r in ex:
                if not (isinstance(r, list) and len(r) == 4 and isinstance(r[0], str) and r[0].strip()
                        and isinstance(r[1], (int, float)) and r[1] > 0 and r[2].replace('ug', 'µg') in UNITS
                        and isinstance(r[3], (int, float)) and r[3] >= 0):
                    why = f'extra row {r}'; break
        if p.get('kind') == 'multi' and len(n) < 5 and not why: why = 'a multivitamin with fewer than 5 vitamins/minerals'
        if why:
            bad.append((label, why)); continue
        for c in bcs: codes[c] = key
        row = {'name': name[:60], 'brand': str(p.get('brand') or '').strip()[:30], 'short': str(p['short']).strip(),
               'kind': p['kind'], 'item': str(p['item']).strip()[:24], 'icon': p['icon'], 'dose': str(p['dose']).strip()[:24],
               'goal': int(p['goal']), 'n': {k: float('%.4g' % v) for k, v in n.items()},
               'extra': [[r[0].strip()[:40], float('%.4g' % r[1]), r[2].replace('ug', 'µg'), r[3]] for r in ex]}
        if p.get('pack'): row['pack'] = str(p['pack'])[:24]
        out[key] = row
    data = {'source': 'Product labels and Danish shop pages (tools/supplements/dk-supplements.json has the source of every product).',
            'products': out, 'codes': dict(sorted(codes.items()))}
    with open(OUT, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    multi = sum(1 for r in out.values() if r['kind'] == 'multi')
    print(f'{len(out)} supplements ({multi} multivitamins), {len(codes)} barcodes -> {os.path.relpath(OUT, ROOT)}; left out {len(bad)}')
    for b in bad: print('  LEFT OUT', *b)
    for x in notes: print('  note', x)
    # item names, doses and label lines are shown through t(): list them in tools/i18n/dynamic.json and translate them
    texts = sorted({r['item'] for r in out.values()} | {r['dose'] for r in out.values()} | {e[0] for r in out.values() for e in r['extra']})
    dyn_p = os.path.join(ROOT, 'tools/i18n/dynamic.json')
    dyn = json.load(open(dyn_p, encoding='utf-8'))
    new = [x for x in texts if x not in dyn]
    if new:
        dyn.extend(new)
        with open(dyn_p, 'w', encoding='utf-8') as f: json.dump(dyn, f, ensure_ascii=False, indent=1)
    for lang in ('da', 'fa'):
        tr = json.load(open(os.path.join(ROOT, f'data/i18n/{lang}.json'), encoding='utf-8'))
        miss = [x for x in texts if x not in tr]
        if miss: print(f'  NOT TRANSLATED ({lang}): ' + ' | '.join(miss))


if __name__ == '__main__':
    main()
