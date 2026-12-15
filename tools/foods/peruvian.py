"""Peruvian food (owner, 0.23.0: "start adding some Peruvian foods"). Same quality bar as the Persian dishes: every dish
from named sources (recipes with amounts + USDA FoodData Central ingredients, or measured data), an Atwater check, a
typical portion, spelling variants, a plain note, and vitamins & minerals worked out from the same recipes.

Input : tools/foods/peruvian-research-*.json   [{slug, en, es, da, fa, kind, meals, icon, per100g, portion, method, sources,
                                                 notes, note_short, search_words}]
        tools/foods/peruvian-micros-*.json     {slug: {n: {vitC: .., iron: ..}, method, note}}  (same recipes as the macros)
        tools/foods/peruvian-notes-i18n-*.json {slug: {da: {note, microNote}, fa: {note, microNote}}}
Output: data/foods/peruvian.json, loaded by js/data.js: Browse category "Peruvian food" (headings per kind), keys "pu:<slug>".
Values are per 100 g as eaten; "portion" is a typical serving in grams. A dish that does not add up (4 kcal/g protein and
carbs, 9 kcal/g fat, 2 kcal/g fibre, within max(12 kcal, 15 %)) stops the build.
Run: python3 tools/foods/peruvian.py   (then python3 tools/foods/like_fill.py)
"""
import glob, json, os, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
T = os.path.join(ROOT, 'tools', 'foods')
ICONS = set(json.load(open(os.path.join(ROOT, 'data', 'food-icons.json')))['icons'])
KINDS = ['main', 'soup', 'starter', 'street', 'side', 'bread', 'sweet', 'drink']  # Browse headings, in this order
MEALS = {'breakfast', 'main', 'side', 'dessert', 'snack', 'drink', 'festive'}
MACRO = {'kcal', 'protein', 'carbs', 'fat'}

src, seen = [], set()
for fn in sorted(glob.glob(os.path.join(T, 'peruvian-research-*.json'))):
    for it in json.load(open(fn, encoding='utf-8')):
        if it['slug'] in seen: sys.exit(f"{it['slug']} is in two research files")
        seen.add(it['slug']); src.append(it)
MICROS, NOTES = {}, {}
for fn in glob.glob(os.path.join(T, 'peruvian-micros-*.json')): MICROS.update(json.load(open(fn, encoding='utf-8')))
for fn in glob.glob(os.path.join(T, 'peruvian-notes-i18n-*.json')): NOTES.update(json.load(open(fn, encoding='utf-8')))

items, bad = [], []
for it in src:
    s = it['slug']
    n = {k: round(float(v), 1) for k, v in it['per100g'].items() if v is not None}
    n['kcal'] = round(n['kcal'])
    mi = MICROS.get(s) or {}
    for k, v in (mi.get('n') or {}).items():
        if k not in MACRO and v is not None and float(v) >= 0: n.setdefault(k, round(float(v), 3 if float(v) < 1 else 2))
    if n.get('salt') is not None and n.get('sodium') is None: n['sodium'] = round(n['salt'] * 400)
    for sub, main in (('sugar', 'carbs'), ('satFat', 'fat'), ('fibre', 'carbs')):
        if n.get(sub) is not None and n.get(main) is not None and n[sub] > n[main] and sub != 'fibre': n[sub] = n[main]
    calc = 4 * n.get('protein', 0) + 4 * n.get('carbs', 0) + 9 * n.get('fat', 0) + 2 * n.get('fibre', 0) + 7 * n.get('alcohol', 0)
    if n['kcal'] > 5 and abs(calc - n['kcal']) > max(12, 0.15 * n['kcal']): bad.append(f"{s}: {n['kcal']} kcal vs {round(calc)} from the macros")
    kind = it.get('kind') if it.get('kind') in KINDS else None
    if not kind: bad.append(f"{s}: kind {it.get('kind')!r} is not one of {KINDS}")
    meals = [m for m in it.get('meals') or [] if m in MEALS]
    if not meals: meals = ['main'] if kind in ('main', 'soup') else ['snack']
    icon = it.get('icon') if it.get('icon') in ICONS else 'plate'
    words = ' '.join([it.get('es', ''), it.get('fa', '')] + list(it.get('search_words') or []) + ['peruvian peru peruansk peruviansk پرویی پرو غذای پرویی'])  # «غذای پرویی» = Peruvian food
    p = it['portion']
    x = {'id': s, 'kind': kind, 'en': it['en'], 'es': it.get('es', ''), 'da': it.get('da') or it['en'], 'fa': it.get('fa', ''), 'n': n,
         'icon': icon, 'kw': words, 'meals': meals,
         'portion': {'g': p['g'], 'en': p.get('label_en', '1 portion'), 'da': p.get('label_da', '1 portion')},
         'method': it.get('method', ''), 'note': it.get('note_short', ''), 'microNote': mi.get('note', ''),
         'sources': list(dict.fromkeys(q['url'] for q in it.get('sources', []) if q.get('url')))}  # one link once (27 dishes listed a URL twice)
    for lg in ('da', 'fa'):
        tr = (NOTES.get(s) or {}).get(lg) or {}
        if tr.get('note') and x['note']: x['note_' + lg] = tr['note']
        if tr.get('microNote') and x['microNote']: x['microNote_' + lg] = tr['microNote']
    items.append(x)
if bad: sys.exit('Check these:\n  ' + '\n  '.join(bad))
items.sort(key=lambda x: KINDS.index(x['kind']))  # stable: research order kept inside a kind
json.dump({'source': 'Peruvian dishes: values per dish from the sources listed with it (recipes with USDA FoodData Central '
                     'ingredients, Peruvian food composition tables or product labels).', 'items': items},
          open(os.path.join(ROOT, 'data', 'foods', 'peruvian.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
counts = ', '.join(f"{k} {sum(x['kind'] == k for x in items)}" for k in KINDS)
print(f'data/foods/peruvian.json: {len(items)} dishes ({counts})')
