"""McDonald's Denmark + Burger King items with FULL numbers per portion (0.21.0, owner: "find the McDonald's menu and add
the calories and many of the Danish things that you can buy there ... it only added the kcals, no vitamins, no proteins").

Input : tools/foods/chains-dk-research.json (web research, every number with the text it was copied from):
  "menus"    {slug: {title, url, drink, kj, kcal, fat, satFat, carbs, sugar, fibre, protein, salt, evidence}}
             = McDonald's Denmark meal pages (mcdonalds.com/dk/da-dk/meal/...). Their numbers are for the WHOLE menu:
             the burger + medium fries + a medium sugar-free drink (Coca-Cola Zero; McChicken / McCrispy: Sprite Zero).
  "products" {id: {chain, title, size, kcal, kj, protein, carbs, sugar, fat, satFat, fibre, salt, portion_g, level, country,
             sources: [url], evidence, notes}} = single items; level "dk" (McDonald's / Burger King Denmark's own
             numbers), "official" (the chain's own numbers from another country, `country`), "estimate" (nutrition sites).
Output: tools/foods/chains-dk.json {items: [...]} in the format takeaway.py reads (it adds vitamins and minerals from the
`like` Frida foods, fills a missing sugar / saturated fat / fibre / salt the same way, and writes data/foods/takeaway.json).

How an item gets its numbers (`how`, shown in the item's "Where these numbers come from" sheet):
  dk-meal : a whole Danish menu as one item (the page's own numbers).
  dk-menu : a burger = its Danish menu minus medium fries and the sugar-free drink. The medium fries are McDonald's Sweden's
            (no Danish fries table could be read; same Nordic product: every Danish Coca-Cola Zero menu is exactly 327 kcal more
            than its burger's Danish product card, and Sweden's medium fries are 327 kcal).
  dk      : the Danish page of the item itself.
  dk-size : worked out from the Danish numbers of the other sizes of the same item.
  official: the chain's own numbers from another country for the same product.
  estimate: nutrition sites / similar products.
Run: python3 tools/foods/chains_dk.py && python3 tools/foods/takeaway.py && python3 tools/foods/everyday.py
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
R = json.load(open(os.path.join(ROOT, 'tools', 'foods', 'chains-dk-research.json'), encoding='utf-8'))
MENUS, PRODUCTS = R['menus'], R['products']
KEYS = ['kcal', 'protein', 'carbs', 'sugar', 'fat', 'satFat', 'fibre', 'salt']
MCD, BK = "McDonald's", 'Burger King'
MENU_URL = 'https://www.mcdonalds.com/dk/da-dk/meal/'


def vals(rec):
    return {k: rec.get(k) for k in KEYS}


def minus(a, *bs):
    """a − b − c per nutrient; None when a value is missing on either side (never guessed)."""
    out = {}
    for k in KEYS:
        v = a.get(k)
        for b in bs:
            v = None if v is None or b.get(k) is None else v - b[k]
        out[k] = None if v is None else max(0.0, round(v, 2))
    return out


# The drinks in a menu (per medium cup). Zero drinks: energy from the product pages / labels (about 1 kcal per cup for
# Coca-Cola Zero, a few kcal for Sprite Zero); no fat, protein or fibre; a trace of salt.
DRINK = {k: vals(PRODUCTS[v]) for k, v in (('coke-zero', 'mcd-coca-cola-zero-medium'), ('sprite-zero', 'mcd-sprite-zero-medium'))}
FRIES_M = vals(PRODUCTS['mcd-fries-medium'])


def burger_from_menu(slug):
    m = MENUS[slug]
    return minus(vals(m), FRIES_M, DRINK[m['drink']])


def src_of(rec):
    return [s for s in ([rec.get('url')] if rec.get('url') else []) + (rec.get('sources') or []) if s]


from chains_dk_items import ITEMS  # the item list: names, sections, icons, `like` foods (tools/foods/chains_dk_items.py)
out, problems = [], []
for it in ITEMS:
    kind, ref = it['from']
    if kind == 'menu':  # a whole Danish menu
        m = MENUS[ref]; n = vals(m); how, country, sources = 'dk-meal', 'Denmark', src_of(m)
    elif kind == 'burger':  # menu minus medium fries and the zero drink
        m = MENUS[ref]; n = burger_from_menu(ref); how, country = 'dk-menu', 'Denmark'
        sources = src_of(m) + src_of(PRODUCTS['mcd-fries-medium'])
        # the Danish product card's kcal (when known) must agree with the subtraction
        card = it.get('card_kcal')
        if card and abs(card - n['kcal']) > max(6, 0.02 * card): problems.append(f"{it['id']}: menu − fries = {n['kcal']} kcal, product card {card}")
    elif kind == 'product':
        p = PRODUCTS[ref]; n = vals(p)
        how = {'dk': 'dk', 'dk-size': 'dk-size', 'official': 'official', 'estimate': 'estimate'}[p['level']]
        country, sources = p.get('country') or ('Denmark' if how.startswith('dk') else ''), src_of(p)
    else:
        sys.exit(f"{it['id']}: unknown source kind {kind}")
    if n.get('kcal') is None: sys.exit(f"{it['id']}: no kcal")
    for k in ('protein', 'carbs', 'fat'):
        if n.get(k) is None: problems.append(f"{it['id']}: no {k}")
    calc = 4 * (n['protein'] or 0) + 4 * (n['carbs'] or 0) + 9 * (n['fat'] or 0) + 2 * (n['fibre'] or 0)
    if n['kcal'] > 20 and abs(calc - n['kcal']) > max(15, 0.12 * n['kcal']):
        problems.append(f"{it['id']}: {n['kcal']} kcal but the macros give {round(calc)}")
    x = {'id': it['id'], 'brand': it.get('brand', MCD), 'section': it['section'], 'en': it['en'], 'da': it['da'],
         'portion_en': it.get('portion_en', '1 item'), 'portion_da': it.get('portion_da', '1 stk.'),
         'n': {k: v for k, v in n.items() if v is not None}, 'weight': it.get('weight') or 0, 'how': how,
         'country': country if how in ('official',) else '', 'sources': list(dict.fromkeys(sources)), 'like': it.get('like') or [],
         'kw': it.get('kw', ''), 'icon': it.get('icon', '')}
    if it.get('old'): x['old'] = True
    if it.get('oldG'): x['oldG'] = it['oldG']
    out.append(x)
ids = [x['id'] for x in out]
assert len(ids) == len(set(ids)), 'duplicate ids'
if problems: sys.exit('Check these:\n  ' + '\n  '.join(problems))
json.dump({'items': out}, open(os.path.join(ROOT, 'tools', 'foods', 'chains-dk.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(out), 'chain items:', ', '.join(f"{h} {sum(x['how'] == h for x in out)}" for h in ('dk-meal', 'dk-menu', 'dk', 'dk-size', 'official', 'estimate')))
