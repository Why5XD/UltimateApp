"""Takeaway & fast food as eaten in Denmark (owner 0.11.0: "be more accurate with fast food, e.g. shawarma").

Input: tools/foods/takeaway-research.json (web research, sources per item):
  - DTU "Sammensætningen af takeaway-måltider i Danmark" (2024) + lab report (2025): 726 takeaway meals bought in
    small shops in all five regions and WEIGHED (dürüm 451 g = 955 kcal, kebab pita 388 g, pizza 349 g ...);
  - official chain values: MAX (max.dk), McDonald's (official Nordic values), Burger King; FatSecret only where
    nothing official exists (marked "estimate").
Output: data/foods/takeaway.json. Items with a known weight are stored per 100 g with that portion; chain items
without a published weight are stored PER PORTION ("per": "portion": 1 Big Mac = 544 kcal) and logged in portions.
"replaces": Frida everyday foods that a measured takeaway item now covers (taken out of the everyday list so there
are not two dürüms; they stay in "All foods").
Run: python3 tools/foods/takeaway.py   (then python3 tools/foods/everyday.py)
"""
import json, os, re, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
src = json.load(open(os.path.join(ROOT, 'tools', 'foods', 'takeaway-research.json')))
KEEP = {1209, 1262, 1968, 1954, 1976}  # plain fries, ketchup, remoulade, garlic dressing, seaweed: still useful alone
CHAINS = ("McDonald's", 'Burger King', 'MAX Burgers')
items, replaces = [], set()
for i, it in enumerate(src['items']):
    g, kc = it.get('portion_g'), it.get('kcal_per_portion')
    if not kc: continue
    mac = {'protein': it.get('protein_g'), 'carbs': it.get('carbs_g'), 'fat': it.get('fat_g')}
    if g:
        n = {'kcal': round(kc / g * 100)}
        for k, v in mac.items():
            if v is not None: n[k] = round(v / g * 100, 1)
        per = '100g'
    else:
        n = {'kcal': round(kc)}
        for k, v in mac.items():
            if v is not None: n[k] = round(v, 1)
        per = 'portion'
    place = it.get('place', '')
    brand = place if place in CHAINS else ''
    slug = re.sub(r'[^a-z0-9]+', '-', (it['name_en'] or it['name_da']).lower()).strip('-')[:48]
    items.append({'id': slug, 'da': it['name_da'], 'en': it['name_en'], 'place': place, 'brand': brand, 'per': per,
                  'portion': {'da': it.get('portion_label_da') or '1 portion', 'en': it.get('portion_label_en') or '1 portion', 'g': g},
                  'n': n, 'confidence': it.get('confidence', ''), 'sources': it.get('source_urls') or [], 'note': it.get('note', ''), **({'kw': it['kw']} if it.get('kw') else {})})
    fid = it.get('frida_id')
    if fid and fid not in KEEP and it.get('confidence') == 'measured': replaces.add(fid)
# Vitamins & minerals (0.13.1): tools/foods/takeaway-micros.json {id: {n, frida, factor, note}} = the closest Frida dish,
# scaled by energy density (clamped 0.75-1.33). Only weighed items (per 100 g); macros are never overwritten.
mfile = os.path.join(ROOT, 'tools', 'foods', 'takeaway-micros.json')
MICROS = json.load(open(mfile)) if os.path.exists(mfile) else {}
for x in items:
    mi = MICROS.get(x['id'])
    if not mi or x['per'] != '100g': continue
    for k, v in (mi.get('n') or {}).items():
        if k not in ('kcal', 'protein', 'carbs', 'fat') and v is not None and v >= 0: x['n'].setdefault(k, round(float(v), 2))
    x['microNote'] = mi.get('note', '')
# 0.23.0 (bug hunt): DTU weighed the sushi pieces but gives only kcal for them, so their protein / carbs / fat (and the sugar
# and saturated fat already filled above, which were bigger than the missing carbs / fat) come from the Frida dish their
# vitamins come from (takeaway sushi 1975), scaled to the piece's kcal; marked `estimated` and said in the note.
FRIDA0 = {f['id']: f['per100g'] for f in json.load(open(os.path.join(ROOT, 'data', 'foods', 'foods.json')))['foods']}
MACRO_FROM = {'deep-fried-sushi-roll-tempura-hot-roll-1-piece': 1975}  # no micros entry: the closest Frida dish is still takeaway sushi
for x in items:
    if x['per'] != '100g' or all(x['n'].get(k) is not None for k in ('protein', 'carbs', 'fat')): continue
    mi = MICROS.get(x['id']) or {}
    fid = int(re.match(r'\D*(\d*)', str(mi.get('frida') or MACRO_FROM.get(x['id']) or '')).group(1) or 0)  # 'f:1975 Sushi, takeaway'
    ref = FRIDA0.get(fid)
    if not ref or not ref.get('kcal'): continue
    r = x['n']['kcal'] / ref['kcal']
    est = [k for k in ('protein', 'carbs', 'fat') if x['n'].get(k) is None]
    for k in est: x['n'][k] = round(ref[k] * r, 1)
    x['estimated'] = est
    x['note'] = (x.get('note', '') + ' Protein, carbs and fat: estimated from the Danish food database\'s takeaway sushi, scaled to these calories (DTU gives only kcal for single pieces).').strip()
for x in items:  # never more sugar than carbs, saturated than all fat, fibre than carbs (0.23.0)
    n = x['n']
    if n.get('carbs') is not None:
        for k in ('sugar', 'fibre'):
            if n.get(k) is not None: n[k] = min(n[k], n['carbs'])
    if n.get('fat') is not None and n.get('satFat') is not None: n['satFat'] = min(n['satFat'], n['fat'])
# Chain items with FULL numbers per portion (0.21.0, owner: "it only added the kcals, no vitamins, no proteins"):
# tools/foods/chains-dk.json {items: [{id, brand, section, en, da, portion_en, portion_da, n: {kcal, protein, carbs, sugar,
# fat, satFat, fibre, salt}, weight, how, country, sources, like: [[frida id, energy share], ...], kw, old, oldG}]}.
# They REPLACE research items with the same id (old diary rows keep working). Vitamins and minerals: the `like` Frida
# dishes, scaled to the item's kcal (energy shares); sodium = salt x 400; a missing official sugar/satFat/fibre/salt is
# filled the same way (said in `estimated`). A nutrient is left out when a part with >= 10 % of the energy lacks it.
cfile = os.path.join(ROOT, 'tools', 'foods', 'chains-dk.json')
CH = json.load(open(cfile, encoding='utf-8'))['items'] if os.path.exists(cfile) else []
FRIDA = {f['id']: f['per100g'] for f in json.load(open(os.path.join(ROOT, 'data', 'foods', 'foods.json')))['foods']}
MICRO = ['vitA', 'vitD', 'vitE', 'vitK', 'vitB1', 'vitB2', 'niacin', 'vitB6', 'folate', 'vitB12', 'vitC', 'potassium', 'calcium',
         'magnesium', 'iron', 'zinc', 'selenium', 'iodine', 'phosphorus']
MAIN = ['protein', 'carbs', 'sugar', 'fat', 'satFat', 'fibre', 'salt']
def r3(v): return round(v, 3) if v < 1 else round(v, 2) if v < 100 else round(v, 1)
# 0.23.0: Frida's own fast-food dishes 1622-1649 (and a few breads) have only 8 of the 19 vitamins/minerals. A like food
# that lacks a value takes it from its TWIN (a close Frida dish with full data), per kcal, so a Subway sub or a bakery
# sandwich still gets every vitamin; the value the like food HAS is always used first.
TWIN = {1622: [1623], 1624: [1138, 1623], 1626: [1465, 1623], 1628: [1138, 1623], 1632: [1616], 847: [1616], 1637: [1636],
        1649: [1646], 1650: [1648], 1647: [1646], 1625: [1623], 1627: [1633], 1629: [1623], 1630: [1138, 1623], 1631: [1623],
        1634: [1623], 1635: [1636], 1617: [1616], 1618: [1620], 1639: [1192], 1641: [1093], 1642: [1192], 1643: [1638],
        1334: [1063], 1014: [1063], 1676: [646], 1674: [646], 1675: [646], 367: [1955], 1465: [1623]}
def density(fid, key):
    for f in [fid] + TWIN.get(fid, []):
        if FRIDA[f].get(key) is not None and FRIDA[f].get('kcal'): return FRIDA[f][key] / FRIDA[f]['kcal']
    return None
def like_value(like, key, kcal):
    tot = sum(sh for _, sh in like)
    if any(sh / tot >= 0.1 and density(fid, key) is None for fid, sh in like): return None
    return kcal * sum(sh / tot * density(fid, key) for fid, sh in like if density(fid, key) is not None)
chain_ids = set()
for c in CH:
    n = {'kcal': round(c['n']['kcal'])}
    est = []
    for k in MAIN:
        v = c['n'].get(k)
        if v is None and c.get('like'):
            v = like_value(c['like'], k, n['kcal'])
            if v is not None: est.append(k)
        if v is not None: n[k] = round(v, 2 if k == 'salt' else 1)
    if c.get('like'):
        for k in MICRO:
            v = like_value(c['like'], k, n['kcal'])
            if v is not None: n[k] = r3(v)
    if n.get('salt') is not None: n['sodium'] = round(n['salt'] * 400)
    if n.get('sugar') is not None and n.get('carbs') is not None: n['sugar'] = min(n['sugar'], n['carbs'])
    if n.get('fibre') is not None and n.get('carbs') is not None: n['fibre'] = min(n['fibre'], n['carbs'])
    if n.get('satFat') is not None and n.get('fat') is not None: n['satFat'] = min(n['satFat'], n['fat'])
    x = {'id': c['id'], 'da': c['da'], 'en': c['en'], 'place': c['brand'], 'brand': c['brand'], 'per': 'portion',
         'portion': {'da': c.get('portion_da') or '1 portion', 'en': c.get('portion_en') or '1 portion', 'g': None},
         'n': n, 'confidence': 'official' if c['how'] != 'estimate' else 'estimate', 'how': c['how'], 'country': c.get('country') or '',
         'sources': c.get('sources') or [], 'section': c.get('section') or '', 'weight': c.get('weight') or 0,
         'microFrom': ['f:%d' % fid for fid, _ in c.get('like') or []], 'kw': c.get('kw') or '', 'estimated': est}
    if c.get('old'): x['old'] = True
    if c.get('oldG'): x['oldG'] = c['oldG']
    if c.get('icon'): x['icon'] = c['icon']  # pixel icon (burger, fries, icecream...); the name alone finds none for "Big Mac"
    chain_ids.add(c['id'])
    items.append(x)
# 0.23.0 (owner: "add other fast food chains ... 7-Eleven and Max"): tools/foods/chains-more-*.json, one file per group of
# chains (MAX, 7-Eleven + Circle K, burger/chicken, pizza/sandwich/sushi, cafés/bakeries/IKEA), every number with its source:
# {chains: {brand: {...}}, rejected: [...], items: [{id, brand, section, en, da, portion_en, portion_da, weight, n (ONE portion),
# how: dk|official|estimate, country, sources, evidence, like, icon, kw, notes}]}. With a published weight the item is stored
# per 100 g with that portion (the user can log grams or "1 burger"); without one, per portion like the 0.21.0 chain items.
# Vitamins and minerals + a missing sugar/satFat/fibre/salt come from `like` (as above).
import glob
FIDS = set(FRIDA)
for fn in sorted(glob.glob(os.path.join(ROOT, 'tools', 'foods', 'chains-more-*.json'))):
    for c in json.load(open(fn, encoding='utf-8')).get('items', []):
        src_n = {k: v for k, v in (c.get('n') or {}).items() if v is not None}
        if src_n.get('kcal') is None: continue
        like = [[int(fid), float(sh)] for fid, sh in (c.get('like') or []) if int(fid) in FIDS and float(sh) > 0]
        w = c.get('weight') or 0
        kc = float(src_n['kcal'])
        n, est = {'kcal': round(kc)}, []
        for k in MAIN:
            v = src_n.get(k)
            if v is None and like:
                v = like_value(like, k, kc)
                if v is not None: est.append(k)
            if v is not None: n[k] = float(v)
        if like:
            for k in MICRO:
                v = like_value(like, k, kc)
                if v is not None: n[k] = v
        if n.get('sugar') is not None and n.get('carbs') is not None: n['sugar'] = min(n['sugar'], n['carbs'])
        if n.get('fibre') is not None and n.get('carbs') is not None: n['fibre'] = min(n['fibre'], n['carbs'])  # 0.23.0: a MAX dip printed 1.1 g fibre, 0.3 g carbs
        if n.get('satFat') is not None and n.get('fat') is not None: n['satFat'] = min(n['satFat'], n['fat'])
        if c.get('n_per') == '100g':  # 0.23.0: numbers printed per 100 g (Emmerys) + a typical piece weight: already per 100 g
            n = {k: (round(v) if k == 'kcal' else r3(v)) for k, v in n.items()}
        elif w and w > 0:  # per 100 g
            n = {k: (round(v / w * 100) if k == 'kcal' else r3(v / w * 100)) for k, v in n.items()}
        else:
            n = {k: (round(v) if k == 'kcal' else r3(v)) for k, v in n.items()}
        for k in MAIN:
            if k in n: n[k] = round(n[k], 2 if k == 'salt' else 1)
        if n.get('salt') is not None: n['sodium'] = round(n['salt'] * 400)
        x = {'id': c['id'], 'da': c['da'], 'en': c['en'], 'place': c['brand'], 'brand': c['brand'], 'per': '100g' if w else 'portion',
             'portion': {'da': c.get('portion_da') or '1 portion', 'en': c.get('portion_en') or '1 portion', 'g': w or None},
             'n': n, 'confidence': 'official' if c.get('how') != 'estimate' else 'estimate', 'how': c.get('how') or 'estimate',
             'country': c.get('country') or '', 'sources': c.get('sources') or [], 'section': c.get('section') or '', 'weight': w,
             'microFrom': ['f:%d' % fid for fid, _ in like], 'kw': c.get('kw') or '', 'estimated': est}
        if c.get('icon'): x['icon'] = c['icon']
        if c.get('old'): x['old'] = True  # no longer sold: kept for old diary rows, not in the everyday list
        if c['id'] in chain_ids: sys.exit(f"{c['id']} is in two chain files")
        chain_ids.add(c['id'])
        items.append(x)
items = [x for x in items if not (x['id'] in chain_ids and 'how' not in x)]  # the research copy of a replaced item goes
items.sort(key=lambda x: 0 if not x['brand'] else 1 if x.get('how') else 2)  # Browse: DTU-weighed, then McDonald's / Burger King, then MAX
BRAND_WORDS = {"McDonald's": 'mcdonalds mcdonald mcd macdonalds mc donalds', 'Burger King': 'burgerking bk', 'MAX Burgers': 'max maxburgers',
               '7-Eleven': '7eleven seven eleven 7 eleven seveneleven', 'Circle K': 'circlek circle k', "Domino's": 'dominos domino', 'Pizza Hut': 'pizzahut',
               'Sunset Boulevard': 'sunset', 'KFC': 'kfc kentucky', 'Subway': 'subway', 'IKEA': 'ikea', 'Joe & The Juice': 'joe juice joeandthejuice',
               'Starbucks': 'starbucks', 'Espresso House': 'espressohouse', 'Lagkagehuset': 'lagkagehuset ole steen', 'Five Guys': 'fiveguys five guys'}
for x in items:
    if x.get('how') and BRAND_WORDS.get(x['brand']): x['kw'] = (x.get('kw', '') + ' ' + BRAND_WORDS[x['brand']]).strip()
ids = [x['id'] for x in items]
assert len(ids) == len(set(ids)), 'duplicate ids'
json.dump({'source': 'DTU Fødevareinstituttet, "Sammensætningen af takeaway-måltider i Danmark" (2024/2025): weighed and lab-tested takeaway; '
                     'official values from MAX, McDonald\'s and Burger King. Sources per item.',
           'replaces': sorted(replaces), 'items': items},
          open(os.path.join(ROOT, 'data', 'foods', 'takeaway.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(items), 'takeaway items;', sum(x['per'] == 'portion' for x in items), 'per portion;', len(chain_ids), 'chain items with full numbers; replaces', sorted(replaces))
