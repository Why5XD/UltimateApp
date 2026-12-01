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
import json, os, re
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
                  'n': n, 'confidence': it.get('confidence', ''), 'sources': it.get('source_urls') or [], 'note': it.get('note', '')})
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
ids = [x['id'] for x in items]
assert len(ids) == len(set(ids)), 'duplicate ids'
json.dump({'source': 'DTU Fødevareinstituttet, "Sammensætningen af takeaway-måltider i Danmark" (2024/2025): weighed and lab-tested takeaway; '
                     'official values from MAX, McDonald\'s and Burger King. Sources per item.',
           'replaces': sorted(replaces), 'items': items},
          open(os.path.join(ROOT, 'data', 'foods', 'takeaway.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(items), 'takeaway items;', sum(x['per'] == 'portion' for x in items), 'per portion; replaces', sorted(replaces))
