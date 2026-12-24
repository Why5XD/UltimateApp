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
files = glob.glob(os.path.join(ROOT, 'tools', 'foods', 'persian-research*.json'))
for fn in sorted(files, key=lambda f: (len(f), f)):  # batch 1 first, then -2, -3 ...
    for it in json.load(open(fn)):
        if it['slug'] in seen: sys.exit(f"{it['slug']} is in two research files")
        seen.add(it['slug']); src.append(it)
ICON = {  # pixel icon from data/food-icons.json per dish (the keyword list does not know Persian names); first match wins
    'khoresh-loobia-sabz': 'greenbeans', 'meygoo-polo': 'shrimp', 'morgh-shekam-por': 'chicken', 'morabba-ye-beh': 'quince', 'gondi': 'meatballs',  # batch 18
    'shirini-napoleoni': 'cake', 'pirashki-kremi': 'creampuff', 'nan-e-panjereh': 'cookie', 'morabba-ye-havij': 'marmalade', 'ab-talebi': 'melon',  # batch 17
    'ab-doogh-khiar': 'cucumber', 'shir-moz': 'banana', 'salad-makaroni': 'pasta', 'tokhm-e-sharbati': 'seeds', 'majoon': 'smoothie',  # batch 16
    'keshmesh-polo': 'raisins', 'morgh-e-zaferani': 'drumstick', 'borani-laboo': 'beetroot', 'halva-ardeh': 'seeds', 'shirini-nargili': 'coconut',  # batch 15
    'mahicheh': 'lambleg', 'shami-kabab': 'meatballs', 'khoresh-sib': 'apple', 'chelo-kabab-soltani': 'skewer', 'kabab-bakhtiari': 'skewer', 'halim-bademjan': 'aubergine', 'kolompeh': 'cookie', 'gosh-e-fil': 'danish', 'nan-e-badami': 'almond', 'shirini-zaban': 'croissant', 'sohan-asali': 'candy', 'reshteh-khoshkar': 'cracker', 'ardeh-shireh': 'honey', 'ajil-e-shirin': 'raisins', 'ash-e-doogh': 'soup', 'pashmak': 'candy', 'lavashak': 'plum',  # batch 14 (0.26.0)
    'kuku-kadoo': 'courgette', 'dal-adas': 'lentils', 'mahi-shekam-por': 'fish', 'khorak-e-loobia': 'beans', 'jaghur-baghur': 'liver',
    'dolmeh-bademjan': 'aubergine',
    'gol-kalam': 'cauliflower', 'shishlik': 'lambchop', 'ghotab': 'cookie', 'balal': 'corn', 'beh-limoo': 'applejuice',
    'torsh-e-tareh': 'herbs', 'koobideh-morgh': 'skewer', 'kalleh-gonjeshki': 'meatballs', 'gheymeh-nesar': 'rice', 'gojeh-sabz': 'plum',
    'kal-kabab': 'aubergine', 'naz-khatoon': 'aubergine', 'ab-havij-bastani': 'carrot', 'sharbat-albaloo': 'berryjuice', 'komaj': 'roll',
    'shirmal': 'bread',
    'kuku-loobia': 'greenbeans', 'sosis': 'sausage', 'yazdi': 'cake', 'keshmeshi': 'cookie', 'gerdooee': 'cookie', 'ash-e-mast': 'soup',
    'makaroni': 'pasta', 'tas-kabab': 'plum', 'khoresh-bamieh': 'okra', 'meygoo': 'shrimp', 'rivas': 'rhubarb', 'dolmeh-kalam': 'cabbage',
    'morgh-e-torsh': 'herbs', 'morgh-aloo': 'plum', 'dopiazeh': 'potato', 'kaleh-joosh': 'walnut', 'kachi': 'pudding', 'ash-e-sholeh': 'soup',
    'shami': 'meatballs', 'kadoo': 'courgette', 'ghalieh': 'fishfillet', 'havij': 'carrot', 'laboo': 'beetroot', 'baghali-pokhteh': 'beans',
    'khamei': 'creampuff', 'khagineh': 'egg',
    'khoresh-e-mast': 'yogurt', 'yatimcheh': 'aubergine', 'eshkeneh': 'soup', 'baghala-ghatogh': 'beans', 'nargesi': 'spinach',
    'aloo-esfenaj': 'spinach', 'kashk-e-bademjan': 'aubergine', 'khoresh-beh': 'quince', 'yakh-dar-behesht': 'pudding', 'sibzamini': 'potato', 'kotlet': 'meatballs', 'kufteh': 'meatballs', 'olivieh': 'mayosalad', 'albaloo': 'cherry',
    'jigar': 'liver', 'mahi': 'fishfillet', 'dolmeh-felfel': 'greenpepper', 'dolmeh': 'springroll', 'adasi': 'lentils',
    'sabzi-khordan': 'herbs', 'panir': 'feta', 'zeytoon': 'olive', 'torshi': 'jar', 'nimroo': 'egg', 'omlet': 'egg',
    'kashk': 'yogurt', 'borani': 'yogurt', 'chai': 'tea', 'nabat': 'sugar', 'sharbat': 'juice', 'ajil': 'nuts', 'tokhmeh': 'seeds',
    'noghl': 'almond', 'ranginak': 'date', 'fereni': 'pudding', 'shir-berenj': 'pudding', 'yakh-dar-behesht': 'pudding',
    'halva': 'pudding', 'baghlava': 'cake', 'nokhodchi': 'cookie', 'koloocheh': 'cookie', 'nan-e-berenji': 'cookie',
    'sohan': 'candy', 'poolaki': 'candy', 'pashmak': 'candy', 'masghati': 'candy', 'lavashak': 'candy', 'gaz': 'candy',
    'tahchin': 'rice', 'dami': 'rice', 'joojeh': 'joojeh', 'kebab': 'skewer', 'kabab': 'skewer', 'chelo': 'rice', 'polo': 'rice', 'tahdig': 'rice',
    'ghormeh': 'curry', 'gheymeh': 'curry', 'fesenjan': 'walnut', 'mirza': 'aubergine', 'bademjan': 'aubergine', 'khoresh': 'curry',
    'kuku': 'herbs', 'abgoosht': 'soup', 'dizi': 'soup', 'halim': 'soup', 'ash-': 'soup', 'soup': 'soup', 'kaleh': 'soup',
    'mast': 'yogurt', 'doogh': 'yogurt', 'shirazi': 'salad', 'barbari': 'bread', 'sangak': 'bread', 'lavash': 'bread', 'taftoon': 'bread',
    'sholeh': 'pudding', 'faloodeh': 'icecream', 'bastani': 'icecream', 'zoolbia': 'candy', 'bamieh': 'candy',
}
KIND = [  # sections of the Persian tab, in this order; first matching word in the slug wins
    ('rice', ['gheymeh-nesar']),  # a rice dish, before 'gheymeh' (stew)
    ('side', ['kal-kabab', 'halim-bademjan', 'ardeh-shireh', 'salad-makaroni']),  # eggplant dip, no meat: before 'kabab'; halim bademjan = a mash like kashk-e bademjan; ardeh shireh = breakfast dip; salad makaroni = cold pasta salad, before 'makaroni' (rice)
    ('stew', ['ash-e-sholeh', 'morgh-e-torsh', 'tas-kabab', 'torsh-e-tareh', 'kalleh-gonjeshki', 'dal-adas', 'khorak-e-loobia', 'ash-e-doogh', 'ab-doogh-khiar']),  # ash-e doogh, ab doogh khiar (cold soup): before 'doogh' (a drink, in sweets)  # before 'sholeh' (sholeh zard = sweet); morgh-e torsh has no 'khoresh' in its slug
    ('bread', ['nan-barbari', 'nan-sangak', 'nan-lavash', 'nan-taftoon', 'nan-e-komaj', 'nan-e-shirmal']),
    ('sweet', ['sholeh', 'bastani', 'faloodeh', 'zoolbia', 'gaz', 'sohan', 'nan-e-', 'koloocheh', 'baghlava', 'halva', 'fereni',
               'shir-berenj', 'yakh-dar', 'ranginak', 'poolaki', 'pashmak', 'noghl', 'masghati', 'lavashak', 'ajil', 'tokhmeh',
               'sharbat', 'chai', 'nabat', 'doogh', 'khagineh', 'kachi', 'yazdi', 'ghotab', 'kolompeh', 'gosh-e-fil', 'shirini-zaban', 'reshteh-khoshkar', 'shirini-nargili', 'shir-moz', 'majoon',
               'napoleoni', 'pirashki', 'morabba', 'talebi']),  # batch 17 (nan-e panjereh is matched by 'nan-e-')
    ('stew', ['ghormeh', 'gheymeh', 'fesenjan', 'khoresh', 'abgoosht', 'ash-', 'halim', 'soup', 'adasi', 'kaleh', 'eshkeneh', 'baghala-ghatogh', 'ghalieh']),
    ('kebab', ['kabab', 'kebab', 'joojeh', 'kotlet', 'kufteh', 'jigar', 'mahi', 'shami', 'sosis', 'shishlik', 'jaghur', 'morgh-e-zaferani',
               'morgh-shekam-por', 'gondi']),  # batch 18: stuffed roast chicken; gondi = chicken dumplings (like kufteh)
    ('rice', ['chelo', 'polo', 'tahdig', 'tahchin', 'dami', 'makaroni']),
    ('side', ['']),  # everything else: mirza ghasemi, kashk-e bademjan, kuku, dolmeh, salads, yogurt dips, eggs, cheese
]
ORDER = ['kebab', 'stew', 'rice', 'side', 'bread', 'sweet']
# Meal filters on top of the Persian tab (owner 0.12.3: "different sections, like desserts, lunch... and delicacies").
# A dish can be in several. Kebabs, stews and rice dishes are always "lunch & dinner"; breads always "breakfast".
MEALS = {
    'breakfast': ['adasi', 'halim', 'nimroo', 'omlet-gojeh-farangi', 'panir', 'panir-sabzi', 'sabzi-khordan', 'chai-nabat', 'fereni',
                  'kuku-sabzi', 'adasi', 'nargesi', 'eshkeneh', 'khagineh', 'nan-e-shirmal', 'nan-e-komaj', 'ardeh-shireh', 'halva-ardeh', 'shir-moz', 'morabba-ye-havij', 'morabba-ye-beh'],
    'main': ['adasi', 'kotlet', 'kufteh-tabrizi', 'dolmeh-barg', 'dolmeh-felfel', 'kuku-sabzi', 'kuku-sibzamini', 'kuku-bademjan',
             'mirza-ghasemi', 'salad-olivieh', 'abgoosht', 'halim', 'ash-reshteh', 'ash-e-jo', 'ash-anar', 'baghala-ghatogh', 'eshkeneh',
             'nargesi', 'yatimcheh', 'dopiazeh-aloo', 'dolmeh-kalam', 'kuku-loobia-sabz', 'sosis-bandari', 'kal-kabab', 'kuku-gol-kalam',
             'kuku-kadoo', 'dolmeh-bademjan', 'mahicheh', 'shami-kabab', 'khoresh-sib', 'chelo-kabab-soltani', 'kabab-bakhtiari', 'halim-bademjan', 'ash-e-doogh', 'salad-makaroni'],
    'side': ['mast-o-musir', 'mast-o-khiar', 'salad-shirazi', 'kashk-e-bademjan', 'mirza-ghasemi', 'borani-esfenaj', 'borani-bademjan',
             'zeytoon-parvardeh', 'sabzi-khordan', 'torshi', 'kashk', 'tahdig', 'soup-e-jo', 'ash-reshteh', 'dolmeh-barg',
             'kuku-sabzi', 'kuku-sibzamini', 'kuku-bademjan', 'doogh', 'chelo', 'yatimcheh', 'khoresh-e-mast', 'kateh-polo',
             'laboo', 'baghali-pokhteh', 'dopiazeh-aloo', 'kuku-loobia-sabz', 'kal-kabab', 'naz-khatoon', 'kuku-gol-kalam', 'kuku-kadoo', 'dolmeh-bademjan', 'halim-bademjan', 'borani-laboo', 'salad-makaroni', 'gondi'],
    'dessert': ['yakh-dar-behesht', 'sholeh-zard', 'bastani-sonnati', 'faloodeh', 'fereni', 'shir-berenj', 'halva', 'baghlava', 'zoolbia-bamieh',
                'ranginak', 'masghati', 'khoresh-e-mast', 'nan-e-khamei', 'khagineh', 'kachi', 'cake-yazdi', 'ab-havij-bastani', 'ghotab', 'gosh-e-fil', 'reshteh-khoshkar', 'pashmak', 'shirini-napoleoni', 'pirashki-kremi'],
    'snack': ['ajil', 'tokhmeh', 'noghl', 'nabat', 'chai-nabat', 'sohan', 'nan-e-berenji', 'nan-e-nokhodchi', 'koloocheh',
              'baghlava', 'zoolbia-bamieh', 'kotlet', 'gaz', 'poolaki', 'shami-lapeh', 'laboo', 'baghali-pokhteh',
              'nan-e-khamei', 'khagineh', 'kachi', 'sosis-bandari', 'cake-yazdi', 'nan-e-keshmeshi', 'nan-e-gerdooee', 'ab-havij-bastani',
              'nan-e-komaj', 'nan-e-shirmal', 'ghotab', 'balal', 'jaghur-baghur', 'shami-kabab', 'kolompeh', 'gosh-e-fil', 'nan-e-badami', 'shirini-zaban', 'sohan-asali', 'reshteh-khoshkar', 'ardeh-shireh', 'ajil-e-shirin', 'pashmak', 'lavashak', 'halva-ardeh', 'shirini-nargili', 'shir-moz', 'majoon', 'shirini-napoleoni', 'pirashki-kremi', 'nan-e-panjereh', 'morabba-ye-beh'],
    'drink': ['doogh', 'sharbat-sekanjabin', 'chai-nabat', 'sharbat-albaloo', 'ab-havij-bastani', 'sharbat-beh-limoo', 'shir-moz', 'sharbat-tokhm-e-sharbati', 'majoon', 'ab-talebi'],
    'festive': ['albaloo-polo', 'reshteh-polo', 'sabzi-polo', 'mahi-sorkh-kardeh', 'kuku-sabzi', 'ash-reshteh', 'morasa-polo', 'shirin-polo', 'baghlava',
                'nan-e-berenji', 'nan-e-nokhodchi', 'noghl', 'ajil', 'sholeh-zard', 'halva', 'fesenjan', 'tahchin',
                'zereshk-polo-ba-morgh', 'sohan', 'baghali-polo', 'kalam-polo', 'gaz', 'masghati', 'havij-polo', 'nan-e-khamei', 'ash-e-sholeh-ghalamkar', 'nan-e-keshmeshi', 'nan-e-gerdooee', 'gheymeh-nesar', 'ghotab', 'mahi-shekam-por', 'mahicheh', 'kolompeh', 'gosh-e-fil', 'nan-e-badami', 'shirini-zaban', 'sohan-asali', 'reshteh-khoshkar', 'ajil-e-shirin', 'zereshk-polo', 'shirini-nargili', 'nan-e-panjereh', 'shirini-napoleoni',
                'morgh-shekam-por', 'meygoo-polo', 'gondi'],
}
# Vitamins & minerals (owner 0.13.1: "calculate the vitamins of the Persian dishes from what they are made of"):
# tools/foods/persian-micros*.json {slug: {n: {vitC: .., iron: ..}, method, note}} — computed from the SAME recipes
# and USDA ingredients as the macros (or the closest USDA food for label-based items). Macros are never overwritten.
MICROS = {}
for fn in glob.glob(os.path.join(ROOT, 'tools', 'foods', 'persian-micros*.json')):
    MICROS.update(json.load(open(fn)))
MACRO_KEYS = {'kcal', 'protein', 'carbs', 'fat'}
items, bad = [], []
for it in src:
    n = {k: round(float(v), 1) for k, v in it['per100g'].items() if v is not None}
    n['kcal'] = round(n['kcal'])
    mi = MICROS.get(it['slug'])
    if mi:
        for k, v in (mi.get('n') or {}).items():
            if k not in MACRO_KEYS and v is not None and v >= 0: n.setdefault(k, round(float(v), 2))
    # a sub-value borrowed from a "similar food" can't be more than its main value on THIS label (0.20.1: sohan sugar 63.5 > carbs 45.7)
    for sub_k, main_k in (('sugar', 'carbs'), ('addedSugar', 'carbs'), ('satFat', 'fat')):
        if n.get(sub_k) is not None and n.get(main_k) is not None and n[sub_k] > n[main_k]: n[sub_k] = n[main_k]
    calc = 4 * n.get('protein', 0) + 4 * n.get('carbs', 0) + 9 * n.get('fat', 0) + 2 * n.get('fibre', 0)
    if abs(calc - n['kcal']) > max(12, 0.15 * n['kcal']): bad.append(f"{it['slug']}: label {n['kcal']} vs {round(calc)} from macros")
    icon = next((v for k, v in ICON.items() if k in it['slug']), 'plate')
    words = ' '.join([it.get('fa_latin', ''), it.get('fa', '')] + it.get('search_words', []) + ['persian iransk persisk'])
    kind = next(k for k, words in KIND if any(w in it['slug'] for w in words))
    items.append({'id': it['slug'], 'kind': kind, 'en': it['en'], 'da': it.get('da') or it['en'], 'fa': it.get('fa', ''), 'n': n, 'icon': icon, 'kw': words,
                  'portion': {'g': it['portion']['g'], 'en': it['portion'].get('label_en', '1 portion'), 'da': it['portion'].get('label_da', '1 portion')},
                  'method': it.get('method', ''), 'note': it.get('note_short', ''), 'microNote': (MICROS.get(it['slug']) or {}).get('note', ''), 'sources': [s['url'] for s in it.get('sources', []) if s.get('url')]})
# Danish + Persian versions of the plain note and the vitamins note (0.17.1, tools/foods/persian-notes-i18n.json
# {slug: {da: {note, microNote}, fa: {...}}}); the app shows the one for its language, English when one is missing
NOTES = json.load(open(os.path.join(ROOT, 'tools', 'foods', 'persian-notes-i18n.json'), encoding='utf-8')) if os.path.exists(os.path.join(ROOT, 'tools', 'foods', 'persian-notes-i18n.json')) else {}
for x in items:
    for lg in ('da', 'fa'):
        tr = (NOTES.get(x['id']) or {}).get(lg) or {}
        if tr.get('note') and x['note']: x['note_' + lg] = tr['note']
        if tr.get('microNote') and x['microNote']: x['microNote_' + lg] = tr['microNote']
for x in items:
    m = [k for k, ids in MEALS.items() if x['id'] in ids]
    if x['kind'] in ('kebab', 'stew', 'rice') and 'main' not in m: m.append('main')
    if x['kind'] == 'bread' and 'breakfast' not in m: m.append('breakfast')
    if not m: sys.exit(f"{x['id']} is in no meal filter: add it to MEALS")
    x['meals'] = m
unknown = {i for ids in MEALS.values() for i in ids} - {x['id'] for x in items}
if unknown: print('note: MEALS names dishes that do not exist (yet):', sorted(unknown))
items.sort(key=lambda x: ORDER.index(x['kind']))  # stable: batch order kept inside a section
if bad: sys.exit('Numbers do not add up:\n  ' + '\n  '.join(bad))
out = os.path.join(ROOT, 'data', 'foods', 'persian.json')
json.dump({'source': 'Persian dishes: values per dish from the sources listed with it (food composition studies, '
                     'nutrition databases, or calculated from a traditional recipe).', 'items': items},
          open(out, 'w'), ensure_ascii=False, indent=0)
print(f'wrote {out}: {len(items)} dishes')
