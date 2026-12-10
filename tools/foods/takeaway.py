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
def like_value(like, key, kcal):
    tot = sum(sh for _, sh in like)
    if any(sh / tot >= 0.1 and FRIDA[fid].get(key) is None for fid, sh in like): return None
    return kcal * sum(sh / tot * FRIDA[fid][key] / FRIDA[fid]['kcal'] for fid, sh in like if FRIDA[fid].get(key) is not None)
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
items = [x for x in items if not (x['id'] in chain_ids and 'how' not in x)]  # the research copy of a replaced item goes
items.sort(key=lambda x: 0 if not x['brand'] else 1 if x.get('how') else 2)  # Browse: DTU-weighed, then McDonald's / Burger King, then MAX
BRAND_WORDS = {"McDonald's": 'mcdonalds mcdonald mcd macdonalds mc donalds', 'Burger King': 'burgerking bk'}
for x in items:
    if x.get('how') and BRAND_WORDS.get(x['brand']): x['kw'] = (x.get('kw', '') + ' ' + BRAND_WORDS[x['brand']]).strip()
ids = [x['id'] for x in items]
assert len(ids) == len(set(ids)), 'duplicate ids'
json.dump({'source': 'DTU Fødevareinstituttet, "Sammensætningen af takeaway-måltider i Danmark" (2024/2025): weighed and lab-tested takeaway; '
                     'official values from MAX, McDonald\'s and Burger King. Sources per item.',
           'replaces': sorted(replaces), 'items': items},
          open(os.path.join(ROOT, 'data', 'foods', 'takeaway.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(items), 'takeaway items;', sum(x['per'] == 'portion' for x in items), 'per portion;', len(chain_ids), 'chain items with full numbers; replaces', sorted(replaces))
