"""Persian food (owner, 0.12.0: "very important to me": a Persian food tab with the popular dishes, real calories, good sources).

Input: tools/foods/persian-research*.json (batch 1 = 0.12.0, -2 = next batch...; web research, one or more sources per dish, see "sources" and "notes" there).
Output: data/foods/persian.json, loaded by js/data.js: own tab "Persian" in Add food + category "Persian food" in Browse,
keys "pe:<slug>". Values are per 100 g as eaten; "portion" is a typical serving in grams.
Every dish must add up (Atwater: 4 kcal/g protein and carbs, 9 kcal/g fat, within 15 %), or the build stops.
Run: python3 tools/foods/persian.py
"""
import json, os, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
import glob
src, seen = [], set()
for fn in sorted(glob.glob(os.path.join(ROOT, 'tools', 'foods', 'persian-research*.json'))):  # batch 1, -2, -3 ...
    for it in json.load(open(fn)):
        if it['slug'] in seen: sys.exit(f"{it['slug']} is in two research files")
        seen.add(it['slug']); src.append(it)
ICON = {  # pixel icon from data/food-icons.json per dish (the keyword list does not know Persian names); first match wins
    'sibzamini': 'potato', 'kotlet': 'meatballs', 'olivieh': 'mayosalad', 'albaloo': 'cherry', 'tahchin': 'rice',
    'joojeh': 'joojeh', 'kebab': 'skewer', 'koobideh': 'skewer', 'barg': 'skewer', 'chelo': 'rice', 'polo': 'rice', 'tahdig': 'rice',
    'ghormeh': 'curry', 'gheymeh': 'curry', 'fesenjan': 'walnut', 'mirza': 'aubergine', 'bademjan': 'aubergine', 'kuku': 'herbs',
    'abgoosht': 'soup', 'dizi': 'soup', 'halim': 'soup', 'ash-': 'soup', 'mast': 'yogurt', 'doogh': 'yogurt', 'shirazi': 'salad',
    'barbari': 'bread', 'sangak': 'bread', 'lavash': 'bread', 'taftoon': 'bread', 'nan-e-berenji': 'cookie', 'sholeh': 'pudding',
    'faloodeh': 'icecream', 'bastani': 'icecream', 'zoolbia': 'candy', 'bamieh': 'candy', 'gaz': 'candy', 'mahi': 'fish',
    'lubia': 'rice', 'adas': 'rice', 'baghali': 'rice', 'zereshk': 'rice',
}
items, bad = [], []
for it in src:
    n = {k: round(float(v), 1) for k, v in it['per100g'].items() if v is not None}
    n['kcal'] = round(n['kcal'])
    calc = 4 * n.get('protein', 0) + 4 * n.get('carbs', 0) + 9 * n.get('fat', 0) + 2 * n.get('fibre', 0)
    if abs(calc - n['kcal']) > max(12, 0.15 * n['kcal']): bad.append(f"{it['slug']}: label {n['kcal']} vs {round(calc)} from macros")
    icon = next((v for k, v in ICON.items() if k in it['slug']), 'plate')
    words = ' '.join([it.get('fa_latin', ''), it.get('fa', '')] + it.get('search_words', []) + ['persian iransk persisk'])
    items.append({'id': it['slug'], 'en': it['en'], 'da': it.get('da') or it['en'], 'n': n, 'icon': icon, 'kw': words,
                  'portion': {'g': it['portion']['g'], 'en': it['portion'].get('label_en', '1 portion'), 'da': it['portion'].get('label_da', '1 portion')},
                  'method': it.get('method', ''), 'note': it.get('note_short', ''), 'sources': [s['url'] for s in it.get('sources', []) if s.get('url')]})
if bad: sys.exit('Numbers do not add up:\n  ' + '\n  '.join(bad))
out = os.path.join(ROOT, 'data', 'foods', 'persian.json')
json.dump({'source': 'Persian dishes: values per dish from the sources listed with it (food composition studies, '
                     'nutrition databases, or calculated from a traditional recipe).', 'items': items},
          open(out, 'w'), ensure_ascii=False, indent=0)
print(f'wrote {out}: {len(items)} dishes')
