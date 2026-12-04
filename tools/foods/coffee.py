"""Coffee drinks (owner 0.20.0: "different coffee types like latte ... find the general coffee recipe for those ...
you can even go in Starbucks ... and use their average").

Input: tools/foods/coffee-research.json (research per drink: recipe in ml/g, kcal + macros calculated from the recipe
(Danish semi-skimmed milk 1.5 %), cross-checked against official chain sheets: Starbucks UK/IRE Spring FY25 beverage
nutrition PDF (semi-skimmed rows) and Coffee#1 UK April 2026 (per 100 ml); the recipe numbers are a bit lower than the
chains on purpose: chains pour more milk/syrup. Costa, Espresso House, McDonald's DK and Joe & The Juice publish no
readable numbers.)
kcal/protein/carbs/fat/fibre/sugar per 100 g = the research's recipe maths. Vitamins + minerals = the same recipe
rebuilt from Frida ingredients (milk 1.5 % id 33, coffee 142, sugar 77, cocoa 1256, whipping cream 1174, whisky 286);
sauces/syrups count as their sugar part.
Output: data/foods/coffee.json (keys cf:<slug> in the app, category "Coffee & café drinks").
Run: python3 tools/foods/coffee.py
"""
import json, os
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
src = json.load(open(os.path.join(ROOT, 'tools', 'foods', 'coffee-research.json')))
frida = {f['id']: f['per100g'] for f in json.load(open(os.path.join(ROOT, 'data', 'foods', 'foods.json')))['foods']}
MAIN = {'kcal', 'protein', 'carbs', 'fat', 'fibre', 'sugar', 'addedSugar', 'satFat', 'water'}
# ingredient name in the research -> list of (Frida id, share of its weight)
PARTS = {
    'milk': [(33, 1)], 'espresso': [(142, 1)], 'syrup': [(77, 0.75)], 'sugar': [(77, 1)], 'cocoa': [(1256, 1)],
    'choc_sauce': [(1256, 0.15), (77, 0.55)], 'white_choc_sauce': [(33, 0.2), (77, 0.6)], 'caramel_sauce': [(77, 0.6), (1174, 0.1)],
    'chai_conc': [(77, 0.35)], 'frappe_base': [(77, 0.45)], 'cream': [(1174, 1)], 'whisky': [(286, 1)],
}
items = []
for d in src['drinks']:
    cup = d['per_cup']['g']
    base = d['per100g']
    if d['chosen'].get('kcal') and abs(d['chosen']['kcal'] - base['kcal'] * cup / 100) > 5:
        # the "normal cup" adds whipped cream (frappuccino: 20 g, as Starbucks serves it): per 100 g from the chosen cup
        cup += 20
        base = {k: round(d['chosen'][k] / cup * 100, 1) for k in ('kcal', 'protein', 'carbs', 'fat', 'fibre', 'sugar') if d['chosen'].get(k) is not None}
    used = {'milk': d.get('milk_g') or 0, 'sugar': d.get('sugar_g') or 0, 'cocoa': d.get('cocoa_g') or 0}
    other = dict(d.get('other_g') or {})
    other.pop('whisky_ml', None)
    if d.get('syrup_g') and not any(k in other for k in ('syrup', 'choc_sauce', 'white_choc_sauce', 'caramel_sauce', 'chai_conc', 'frappe_base')): used['syrup'] = d['syrup_g']
    for k, v in other.items(): used[k] = used.get(k, 0) + v
    if base is not d['per100g'] and 'cream' not in used: used['cream'] = 20
    # the rest of the cup is brewed coffee / hot water (coffee beverage)
    rest = cup - sum(v for k, v in used.items() if k != 'espresso')
    if rest > 0: used['espresso'] = max(used.get('espresso', 0), rest)
    micro = {}
    for k, g in used.items():
        for fid, share in PARTS.get(k, []):
            for nk, nv in frida[fid].items():
                if nk in MAIN or nv is None: continue
                micro[nk] = micro.get(nk, 0) + nv * g * share / cup
    n = {k: v for k, v in base.items() if v is not None}
    for k, v in micro.items():
        if k == 'alcohol' and v < 0.05: continue
        n.setdefault(k, round(v, 3))
    if n.get('sugar') is not None and n.get('carbs') is not None: n['sugar'] = min(n['sugar'], n['carbs'])
    ch = d['chosen']
    items.append({'id': d['slug'], 'en': d['en'], 'da': d['da'], 'fa': d.get('fa', ''), 'kw': ' '.join(d.get('search') or []) + ' kaffe coffee café cafe',
                  'n': n, 'portion': {'g': cup, 'en': ch['size_label_en'], 'da': ch['size_label_da']},
                  'black': (d['per_cup'].get('kcal') or 0) < 10, 'note': d.get('note', ''), 'recipe': (d.get('recipe') or {}).get('text', ''),
                  'sources': [s['url'] for s in d.get('sources') or [] if s.get('url')]})
out = {'source': 'Coffee drinks: recipe maths with Danish semi-skimmed milk, checked against Starbucks UK/IRE (Spring FY25) and Coffee#1 (April 2026) official nutrition sheets; vitamins and minerals from Frida (DTU) ingredients.',
       'items': items}
json.dump(out, open(os.path.join(ROOT, 'data', 'foods', 'coffee.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(items), 'coffee drinks ->', 'data/foods/coffee.json')
for it in items: print(f"  {it['id']:20} {it['n']['kcal']:6} kcal/100 g  portion {it['portion']['g']} g = {round(it['n']['kcal']*it['portion']['g']/100)} kcal  Ca {round(it['n'].get('calcium',0))} mg")
