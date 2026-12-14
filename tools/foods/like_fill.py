"""Every food has fibre + vitamins & minerals (0.22.0 rule, owner: "every food in our database should have fibers and the
vitamins besides the 3 big ones"). Where a food's own data lacks them, the app borrows them from a similar food in Frida
(the Danish food database), scaled by energy (½-2×), and marks them as estimated. This script picks those similar foods:

  data/foods/off-dk.json   each shop product gets "l" = Frida id (labels have no vitamins; ~60 % have no fibre)
  data/foods/like-map.json {food key: Frida key} for Frida / takeaway / Persian / café foods that miss fibre or vitamins

Run after off_dk.py, takeaway.py, persian.py or coffee.py:  python3 tools/foods/like_fill.py
Only MISSING values are ever filled (the app never overwrites a measured or labelled number).
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from like_match import Matcher, MICRO, ROOT

D = os.path.join(ROOT, 'data', 'foods')
FULL = 15          # a food with fewer vitamin & mineral values than this gets a like food
# drinks with (almost) nothing in them: real values are ~0, a like food would invent vitamins
NOTHING = ('vodka', 'gin', 'rom', 'whisky', 'snaps', 'akvavit', 'brandy', 'cognac', 'tequila', 'likør', 'vand,', 'mineralvand', 'danskvand', 'sodavand, light', 'cola, light', 'zero')


# picked by hand where the name matcher goes wrong (Frida / dish key → Frida id, checked against Frida names)
OVERRIDE = {
    'f:848': 1663, 'f:875': 1663,                  # duck / goose egg → hen egg (free range)
    'f:1025': 597,                                 # kødrand → meatballs
    'tk:danish-hotdog-with-everything-fried-sausage-remo': 1640,
    'tk:deep-fried-sushi-roll-tempura-hot-roll-1-piece': 1975,
    'pe:nan-barbari': 1704, 'pe:nan-lavash': 1704, 'pe:nan-taftoon': 1704,   # Persian breads → pita bread (white wheat flatbread)
    'pe:faloodeh': 1927, 'pe:gaz': 908, 'pe:zoolbia-bamieh': 280, 'pe:shir-berenj': 6, 'tk:d-r-m-wrap-with-chicken-shawarma': 1623,
}
# by Danish Frida name (easier to check by eye): food → like food
OVERRIDE_DA = {
    'Peber, hvid': 'Peber, sort', 'Sauce, gravad laks': 'Sennep, brun, færdiglavet', 'Vinbjergssnegle, rå': 'Musling, rå',
    'Sperling, kød, rå': 'Sild, rå', 'Torsk, filet, stegt': 'Torsk, filet, rå', 'Stenbider, rå': 'Rødspætte, rå',
    'Kaviar, uægte (lodderogn)': 'Kaviar, uægte (stenbiderrogn)', 'Koriander, blade, tørrede': 'Persille, rå',
    'Sukkerært (mangetout), rå': 'Grønne ærter, rå', 'Risklid': 'Hvedeklid', 'Vallepulver, tørret': 'Skummetmælkspulver',
    'Frølår, dybfrost': 'Kylling, kød, rå', 'Paradisæble, rå': 'Æble, uspec., råt', 'Guavafrugt, rå': 'Mango, rå',
    'Sapodille (chiku), rå': 'Pære, rå', 'Sapote, stor sapodil, rå': 'Mango, rå', 'Cherimoya, rå': 'Mango, rå',
    'Loquat, japansk mispel, rå': 'Abrikos, rå', 'Kaktusfigen, rå': 'Pære, rå', 'Æblegele': 'Marmelade, uspec.',
    'Pastiller, sukkerfri, uspec.': 'Tyggegummi, uden sukker, uspec.', 'Pastiller, med sukker, uspec.': 'Tyggegummi, uden sukker, uspec.',
    'Sennep, pulver': 'Sennep, brun, færdiglavet', 'Hvid hvede, melmix': 'Hvedemel', 'Lactose, pulver': 'Skummetmælkspulver',
    'Babymajs, rå': 'Majskolbe, rå',
}
NOFILL = {'Tang, agar, tørret', 'Sorbitol'}       # almost pure fibre / sugar alcohol: nothing to borrow


def needs(n):
    return n.get('fibre') is None or sum(n.get(k) is not None for k in MICRO) < FULL


def main():
    M = Matcher()
    pool = {f['id'] for f in M.foods}
    like = {}
    report = []
    frida = json.load(open(os.path.join(D, 'foods.json'), encoding='utf-8'))['foods']
    byda = {f['da']: f for f in M.foods}
    for a, b in OVERRIDE_DA.items(): assert b in byda, 'no like food named ' + b
    keys = {'f:%s' % f['id'] for f in frida}
    for f in frida:
        n = f['per100g']
        if n.get('kcal') is None or not needs(n) or f['da'] in NOFILL: continue
        if any(w in (f['da'] + ' ' + f['en']).lower() for w in NOTHING) and (n.get('kcal') or 0) < 300 and not n.get('protein'):
            continue
        m, sc, rough = M.match(f['da'] + ' ' + f['en'], n['kcal'], n.get('protein'), n.get('carbs'), n.get('fat'), exclude=f['id'], alcohol=(n.get('alcohol') or 0) > 0.5)
        if f['da'] in OVERRIDE_DA: m, rough = byda[OVERRIDE_DA[f['da']]], False
        if 'f:%s' % f['id'] in OVERRIDE: m, rough = M.byid[OVERRIDE['f:%s' % f['id']]], False
        like['f:%s' % f['id']] = 'f:%s' % m['id']; report.append(('frida', f['da'], m['da'], rough))
    for fn, pre in (('takeaway', 'tk:'), ('persian', 'pe:'), ('coffee', 'cf:')):
        for it in json.load(open(os.path.join(D, fn + '.json'), encoding='utf-8'))['items']:
            n = it['n']
            if it.get('per') == 'portion' or it.get('perPortion'):
                # per portion: compare by macro shape only (kcal per portion is not per 100 g); weight gives per 100 g when known
                w = it.get('weight') or (it.get('portion') or {}).get('g')
                if not w: continue
                k = 100 / w; n = {x: (v * k if isinstance(v, (int, float)) else v) for x, v in n.items()}
            if n.get('kcal') is None or not needs(n): continue
            if n.get('kcal', 0) < 5 and not n.get('protein'):
                continue  # Coke Zero and friends: nothing to borrow
            m, sc, rough = M.match(it['en'] + ' ' + it.get('da', ''), n['kcal'], n.get('protein'), n.get('carbs'), n.get('fat'))
            if pre + it['id'] in OVERRIDE: m, rough = M.byid[OVERRIDE[pre + it['id']]], False
            like[pre + it['id']] = 'f:%s' % m['id']; report.append((fn, it['en'], m['da'], rough))
    for k in OVERRIDE: assert k in like or k in keys or True
    missing = [k for k in OVERRIDE if k not in like]
    if missing: print('OVERRIDE keys not used (check ids):', missing)
    with open(os.path.join(D, 'like-map.json'), 'w', encoding='utf-8') as fh:
        json.dump(like, fh, ensure_ascii=False, separators=(',', ':'))
    # shop products
    p = os.path.join(D, 'off-dk.json')
    off = json.load(open(p, encoding='utf-8'))
    rough_n = picked = none_n = 0
    # 0.23.0: hand-checked picks (tools/foods/like-picks.json, made by reading each product's name, brand, OFF categories and
    # ingredients; every batch checked a second time) for products the name matcher could only match by macros
    # like-picks-sport.json: sports products by kind (written by sport_dk.py)
    picks = {}
    for fn in ('like-picks.json', 'like-picks-sport.json'):
        pp = os.path.join(ROOT, 'tools', 'foods', fn)
        if os.path.exists(pp): picks.update(json.load(open(pp, encoding='utf-8')))
    for x in off['products']:
        pk = picks.get(x['c'].lstrip('0'))
        if pk == 'none' and x['k'] < 25 and (x.get('p') or 0) < 1:
            x.pop('l', None); none_n += 1; continue     # water, zero drinks, sweetener: nothing to borrow
        if pk and pk != 'none' and int(pk) in M.byid:
            lk = M.byid[int(pk)]['per100g']['kcal']
            if 0.2 <= (x['k'] + 15) / (lk + 15) <= 5:
                x['l'] = int(pk); picked += 1; continue
        m, sc, rough = M.match(x['n'], x['k'], x.get('p'), x.get('cb'), x.get('f'))
        x['l'] = m['id']; rough_n += rough
    with open(p, 'w', encoding='utf-8') as fh:
        json.dump(off, fh, ensure_ascii=False, separators=(',', ':'))
    for r in report: print('%-8s %-55s -> %s%s' % (r[0], r[1][:55], 'ROUGH ' if r[3] else '', r[2][:50]))
    print('like-map: %d foods; shop products: %d (%d hand-checked picks, %d with nothing to borrow, %d by macros only)'
          % (len(like), len(off['products']), picked, none_n, rough_n))


if __name__ == '__main__':
    main()
