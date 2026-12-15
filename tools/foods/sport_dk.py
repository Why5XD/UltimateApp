"""Sports nutrition sold in Denmark (0.23.0, owner: "find ... supplements you can buy in Denmark that have a barcode I
can scan ... and add their barcode as well").

Reads tools/foods/sport-dk-research.json (protein bars, shakes, powders, energy/sports drinks that were NOT in the Open
Food Facts export; every product: barcode + where it is sold in Denmark + the label numbers per 100 g / 100 ml + evidence)
and adds them to data/foods/off-dk.json as normal shop products (keys o:<barcode>), so the scanner finds them offline.

Run AFTER off_dk.py (which rebuilds off-dk.json from scratch) and BEFORE like_fill.py (fibre + vitamins):
    python3 tools/foods/off_dk.py ... && python3 tools/foods/sport_dk.py && python3 tools/foods/like_fill.py
Running it twice is safe: rows it added before (field "x": "sport") are replaced.

Checks (a product that fails is left out and printed): GS1 check digit; kcal/protein/carbs/fat present; nothing above
100 g per 100 g; protein + carbs + fat <= 100.5 g; kcal within max(15, 25 %) of 4P + 4C + 9F + 2 fibre (EU labels count
polyols at 2.4 kcal, so bars with sweeteners land under 4C: the 25 % covers it); barcode not already in the file.
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RESEARCH = os.path.join(ROOT, 'tools/foods/sport-dk-research.json')
OUT = os.path.join(ROOT, 'data/foods/off-dk.json')

# extra search words per kind (Danish + English), so "proteinbar" or "protein shake" finds them
WORDS = {
    'protein bar': 'proteinbar protein bar', 'protein drink': 'proteindrik protein drink shake proteinshake',
    'protein powder': 'proteinpulver protein powder whey shake', 'energy drink': 'energidrik energy drink',
    'gainer': 'gainer weight gainer', 'sports drink': 'sportsdrik sports drink', 'other': 'sport',
}


# The similar food that lends fibre/vitamins/minerals the label lacks (tools/foods/like-picks-sport.json, read by
# like_fill.py): picked by kind, because matching by numbers alone gave nonsense (protein shake -> baby spinach, oysters).
# Protein bars -> whey protein powder: bars are mostly milk protein; scaled by energy its calcium (~250 mg/100 g) is close
# to what bar labels that print minerals show.
def like_for(p, k):
    cat, name = p.get('category'), str(p.get('name') or '').lower()
    if cat in ('protein powder', 'gainer', 'protein bar'): return 1747            # Whey protein powder
    if cat == 'protein drink': return 1107 if re.search(r'choc|kakao|cocoa|mocha', name) else 1049   # skimmed milk (+ chocolate)
    if cat == 'energy drink': return 2385 if k < 15 else 2384                   # Energy drink, sugar free / sugar added
    if cat == 'sports drink': return 1890 if k < 15 else 1893                   # soft drink (sweetener / sugar, not carbonated)
    if re.search(r'pancake|waffle|vaffel|pandekage|oat|havre', name): return 59  # protein pancake mixes are mostly oats + whey
    return None


# label vitamins/minerals that may be copied, with a sanity limit per 100 g (a bigger number is a typo or per-day value)
MICRO_CAP = {'vitA': 5000, 'vitD': 100, 'vitE': 200, 'vitK': 1000, 'vitB1': 50, 'vitB2': 50, 'niacin': 200, 'vitB6': 50,
             'folate': 2000, 'vitB12': 100, 'vitC': 3000, 'potassium': 5000, 'calcium': 5000, 'magnesium': 2000, 'iron': 100,
             'zinc': 100, 'selenium': 500, 'iodine': 1000, 'phosphorus': 5000}


def gs1_ok(code):
    if not re.fullmatch(r'\d{8}|\d{12,14}', code): return False
    d = [int(c) for c in code]
    body, chk = d[:-1], d[-1]
    s = sum(v * (3 if i % 2 == 0 else 1) for i, v in enumerate(reversed(body)))
    return (10 - s % 10) % 10 == chk


def num(v):
    try:
        return None if v is None or v == '' else float(v)
    except (TypeError, ValueError):
        return None


def main():
    res = json.load(open(RESEARCH, encoding='utf-8'))
    off = json.load(open(OUT, encoding='utf-8'))
    rows = [r for r in off['products'] if r.get('x') != 'sport']
    have = {r['c'].lstrip('0') for r in rows}
    added, bad, picks = [], [], {}
    for p in res['products']:
        code = re.sub(r'\D', '', str(p.get('barcode') or ''))
        name = str(p.get('name') or '').strip()[:80]
        g = p.get('per100g') or {}
        k, pr, cb, ft = (num(g.get(x)) for x in ('kcal', 'protein', 'carbs', 'fat'))
        fi = num(g.get('fibre'))
        why = None
        if not gs1_ok(code): why = 'barcode check digit'
        elif code.lstrip('0') in have: why = 'barcode already in off-dk.json'
        elif not name: why = 'no name'
        elif None in (k, pr, cb, ft): why = 'kcal/protein/carbs/fat missing'
        elif max(pr, cb, ft) > 100 or pr + cb + ft > 100.5 or k > 900: why = 'more than 100 g in 100 g'
        else:
            calc = 4 * pr + 4 * cb + 9 * ft + 2 * (fi or 0)
            if abs(calc - k) > max(15, 0.25 * k): why = f'kcal {k} vs {calc:.0f} from the macros'
        if why:
            bad.append((code, name, why)); continue
        row = {'c': code, 'n': name, 'k': round(k), 'p': round(pr, 1), 'cb': round(cb, 1), 'f': round(ft, 1)}
        b = str(p.get('brand') or '').strip()
        if b and b.lower() not in name.lower(): row['b'] = b[:30]
        for key, src, d in (('su', 'sugar', 1), ('sf', 'satFat', 1), ('fi', 'fibre', 1), ('sa', 'salt', 2)):
            v = num(g.get(src))
            if v is not None and 0 <= v <= 100: row[key] = round(v, d)
        if row.get('su', 0) > cb + 0.5: row.pop('su')
        if row.get('sf', 0) > ft + 0.5: row.pop('sf')
        # vitamins & minerals printed on the label (NOCCO, Celsius, BLOOM, gainers...): per 100 g / 100 ml, same units as
        # Frida (µg for A, D, K, folate, B12, selenium, iodine; mg for the rest). The app takes them before borrowing.
        v = {}
        for key, cap in MICRO_CAP.items():
            x = num(g.get(key))
            if x is not None and 0 <= x <= cap: v[key] = round(x, 3)
        if v: row['v'] = v
        pq, sq = num(p.get('pack_g')), num(p.get('serving_g'))
        if pq and 5 <= pq <= 5000: row['pq'] = round(pq)
        if sq and 5 <= sq < 400 and (not pq or sq <= pq): row['sq'] = round(sq)
        row['w'] = WORDS.get(p.get('category'), 'sport')
        row['x'] = 'sport'
        rows.append(row); have.add(code.lstrip('0')); added.append(row)
        lk = like_for(p, k)
        if lk: picks[code.lstrip('0')] = lk
    off['products'] = rows
    off['count'] = len(rows)
    with open(OUT, 'w', encoding='utf-8') as f:
        json.dump(off, f, ensure_ascii=False, separators=(',', ':'))
    with open(os.path.join(ROOT, 'tools/foods/like-picks-sport.json'), 'w', encoding='utf-8') as f:
        json.dump(picks, f, ensure_ascii=False, indent=0, sort_keys=True)
    print(f'{len(added)} sports products added ({len(rows)} shop products in all); left out {len(bad)}:')
    for b in bad: print('  ', *b)


if __name__ == '__main__':
    sys.exit(main())
