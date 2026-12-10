"""The McDonald's Denmark + Burger King items of chains_dk.py (0.21.0): names, sections, portion labels, pixel icon and the
`like` Frida foods [[frida id, share of the energy], ...] that vitamins and minerals are estimated from.

from: ('burger', menu slug)  = the Danish menu minus medium fries and the sugar-free drink (card_kcal = the Danish product
                                card's kcal, a check);
      ('menu', menu slug)    = the whole Danish menu as one item;
      ('product', id)        = a product of chains-dk-research.json.
Ids that already existed before 0.21.0 are kept exactly (old diary rows and saved meals point at them); `oldG` = the grams
of ONE portion for items that used to be counted per 100 g (their old diary rows are turned into portions once).
`old` = not on the menu now / limited: kept out of the short everyday list but still found under "All foods".
Portion labels must be listed in tools/i18n/portion-keys.json (Persian shows t(portion_en)).
"""
MCD, BK = "McDonald's", 'Burger King'
# Frida foods used for vitamins & minerals (all have the full set of micros)
HAMB, CHEESEB, BACONB, CHICKB, CHICKBAC = 1616, 1619, 1620, 1621, 1623
FISH, ROLL, MAYO, NUGG, FRIES, FALAFEL = 1465, 838, 1964, 1645, 1209, 1636
VAN_ICE, CHOC_ICE, STRAW_ICE, CARAM_ICE, MILKSHAKE = 1929, 1921, 1924, 1925, 1683
MILK_CHOC, TOFFEE, CHOC_CAKE, COOKIE, PASTRY, BISCUIT = 675, 1008, 276, 1574, 280, 1587
SODA, KETCHUP, FRIED_ONION, TOFU = 1889, 1262, 114, 272

ITEMS = [
    # ---------------- McDonald's: burgers (beef) ----------------
    dict(id='mcdonald-s-big-mac', section='burger', en="McDonald's Big Mac", da="McDonald's Big Mac", portion_en='1 burger', portion_da='1 burger',
         **{'from': ('burger', 'big-mac-menu')}, card_kcal=549, like=[[HAMB, 1]], icon='burger', kw='bigmac big mac'),
    dict(id='mcdonald-s-quarter-pounder', section='burger', en="McDonald's Quarter Pounder", da="McDonald's Quarter Pounder", portion_en='1 burger', portion_da='1 burger',
         **{'from': ('burger', 'quarter-pounder-menu')}, card_kcal=549, like=[[CHEESEB, 1]], icon='burger', kw='qp quarterpounder quarter pounder cheese'),
    dict(id='mcdonald-s-mcfeast', section='burger', en="McDonald's McFeast", da="McDonald's McFeast", portion_en='1 burger', portion_da='1 burger',
         **{'from': ('burger', 'mcfeast-menu')}, card_kcal=546, like=[[HAMB, 1]], icon='burger', kw='mcfeast mc feast', oldG=254),
    dict(id='mcdonald-s-mcbacon', section='burger', en="McDonald's McBacon", da="McDonald's McBacon", portion_en='1 burger', portion_da='1 burger',
         **{'from': ('burger', 'mcbacon-menu')}, card_kcal=476, like=[[BACONB, 1]], icon='burger', kw='mcbacon mc bacon'),
    dict(id='mcdonald-s-big-tasty-bacon', section='burger', en="McDonald's Big Tasty Bacon", da="McDonald's Big Tasty Bacon", portion_en='1 burger', portion_da='1 burger',
         **{'from': ('burger', 'big-tasty-bacon-menu')}, card_kcal=725, like=[[BACONB, 1]], icon='burger', kw='big tasty bacon bigtasty'),
    dict(id='mcdonald-s-cheeseburger', section='burger', en="McDonald's Cheeseburger", da="McDonald's Cheeseburger", portion_en='1 burger', portion_da='1 burger',
         **{'from': ('burger', '1-cheeseburger-menu')}, card_kcal=305, like=[[CHEESEB, 1]], icon='burger', kw='cheese burger ostburger'),
    dict(id='mcdonald-s-homestyle-hot-chipotle', section='burger', en="McDonald's Homestyle Hot Chipotle", da="McDonald's Homestyle Hot Chipotle", portion_en='1 burger', portion_da='1 burger',
         **{'from': ('burger', 'homestyle-hot-chipotle-menu')}, like=[[BACONB, 1]], icon='burger', kw='homestyle chipotle', old=True),
    # ---------------- McDonald's: chicken, fish & veggie ----------------
    dict(id='mcdonald-s-mcchicken', section='chicken', en="McDonald's McChicken", da="McDonald's McChicken", portion_en='1 burger', portion_da='1 burger',
         **{'from': ('burger', 'mcchicken-menu')}, card_kcal=463, like=[[CHICKB, 1]], icon='chicken', kw='mc chicken kylling'),
    dict(id='mcdonald-s-mccrispy', section='chicken', en="McDonald's McCrispy", da="McDonald's McCrispy", portion_en='1 burger', portion_da='1 burger',
         **{'from': ('burger', 'mccrispy-menu')}, card_kcal=588, like=[[CHICKB, 1]], icon='chicken', kw='mc crispy kylling chicken'),
    # ---------------- McDonald's: menus (whole Danish menu = burger + medium fries + medium sugar-free drink) ----------------
    dict(id='mcdonald-s-big-mac-meal-medium-fries-coke-zero', section='menu', en="McDonald's Big Mac Menu (medium fries, Coca-Cola Zero)",
         da="McDonald's Big Mac Menu (mellem pommes frites, Coca-Cola Zero)", portion_en='1 meal', portion_da='1 menu',
         **{'from': ('menu', 'big-mac-menu')}, like=[[HAMB, 0.63], [FRIES, 0.37]], icon='burger', kw='bigmac meal menu'),
    dict(id='mcdonald-s-quarter-pounder-menu', section='menu', en="McDonald's Quarter Pounder Menu (medium fries, Coca-Cola Zero)",
         da="McDonald's Quarter Pounder Menu (mellem pommes frites, Coca-Cola Zero)", portion_en='1 meal', portion_da='1 menu',
         **{'from': ('menu', 'quarter-pounder-menu')}, like=[[CHEESEB, 0.63], [FRIES, 0.37]], icon='burger', kw='qp quarterpounder meal menu'),
    dict(id='mcdonald-s-mcfeast-menu', section='menu', en="McDonald's McFeast Menu (medium fries, Coca-Cola Zero)",
         da="McDonald's McFeast Menu (mellem pommes frites, Coca-Cola Zero)", portion_en='1 meal', portion_da='1 menu',
         **{'from': ('menu', 'mcfeast-menu')}, like=[[HAMB, 0.63], [FRIES, 0.37]], icon='burger', kw='mcfeast meal menu'),
    dict(id='mcdonald-s-mcbacon-menu', section='menu', en="McDonald's McBacon Menu (medium fries, Coca-Cola Zero)",
         da="McDonald's McBacon Menu (mellem pommes frites, Coca-Cola Zero)", portion_en='1 meal', portion_da='1 menu',
         **{'from': ('menu', 'mcbacon-menu')}, like=[[BACONB, 0.59], [FRIES, 0.41]], icon='burger', kw='mcbacon meal menu'),
    dict(id='mcdonald-s-big-tasty-bacon-menu', section='menu', en="McDonald's Big Tasty Bacon Menu (medium fries, Coca-Cola Zero)",
         da="McDonald's Big Tasty Bacon Menu (mellem pommes frites, Coca-Cola Zero)", portion_en='1 meal', portion_da='1 menu',
         **{'from': ('menu', 'big-tasty-bacon-menu')}, like=[[BACONB, 0.69], [FRIES, 0.31]], icon='burger', kw='big tasty bacon meal menu'),
    dict(id='mcdonald-s-cheeseburger-meal-medium-fries-coke-z', section='menu', en="McDonald's Cheeseburger Menu (medium fries, Coca-Cola Zero)",
         da="McDonald's Cheeseburger Menu (mellem pommes frites, Coca-Cola Zero)", portion_en='1 meal', portion_da='1 menu',
         **{'from': ('menu', '1-cheeseburger-menu')}, like=[[CHEESEB, 0.48], [FRIES, 0.52]], icon='burger', kw='cheeseburger meal menu'),
    dict(id='mcdonald-s-mcchicken-meal-medium-fries-coke-zero', section='menu', en="McDonald's McChicken Menu (medium fries, Sprite Zero)",
         da="McDonald's McChicken Menu (mellem pommes frites, Sprite Zero)", portion_en='1 meal', portion_da='1 menu',
         **{'from': ('menu', 'mcchicken-menu')}, like=[[CHICKB, 0.58], [FRIES, 0.42]], icon='chicken', kw='mcchicken meal menu'),
    dict(id='mcdonald-s-mccrispy-menu', section='menu', en="McDonald's McCrispy Menu (medium fries, Sprite Zero)",
         da="McDonald's McCrispy Menu (mellem pommes frites, Sprite Zero)", portion_en='1 meal', portion_da='1 menu',
         **{'from': ('menu', 'mccrispy-menu')}, like=[[CHICKB, 0.64], [FRIES, 0.36]], icon='chicken', kw='mccrispy meal menu'),
]


def P(id, section, en, da, ref, like, icon, kw='', portion=('1 item', '1 stk.'), brand=MCD, **extra):
    """An item from a product of chains-dk-research.json."""
    return dict(id=id, brand=brand, section=section, en=en, da=da, portion_en=portion[0], portion_da=portion[1], like=like, icon=icon, kw=kw,
                **{'from': ('product', ref)}, **extra)


SMALL, MEDIUM, LARGE = ('1 small portion', '1 lille portion'), ('1 medium portion', '1 mellem portion'), ('1 large portion', '1 stor portion')
PCS = lambda n: (f'{n} pieces', f'{n} stk.')
CUP = {'small': ('1 small cup', '1 lille'), 'medium': ('1 medium cup', '1 mellem'), 'large': ('1 large cup', '1 stor')}
BURGER = ('1 burger', '1 burger')
ITEMS += [
    # ---------------- McDonald's: more burgers, fish, wrap (McDonald's Sweden: the same Nordic menu) ----------------
    P('mcdonald-s-hamburger', 'burger', "McDonald's Hamburger", "McDonald's Hamburger", 'mcd-hamburger', [[HAMB, 1]], 'burger', 'burger', BURGER),
    P('mcdonald-s-filet-o-fish', 'chicken', "McDonald's Filet-O-Fish", "McDonald's Filet-O-Fish", 'mcd-filet-o-fish', [[FISH, 0.55], [ROLL, 0.3], [MAYO, 0.15]], 'fish',
      'fish fisk fiskeburger filet o fish', BURGER),
    P('mcdonald-s-mcwrap-classic-chicken', 'chicken', "McDonald's McWrap Classic Chicken", "McDonald's McWrap Classic Chicken", 'mcd-mcwrap-classic-chicken',
      [[CHICKB, 1]], 'chicken', 'wrap mcwrap kylling chicken'),
    # ---------------- McDonald's: fries, nuggets, dips ----------------
    P('mcdonald-s-french-fries-small', 'sides', "McDonald's French fries, small", "McDonald's Pommes Frites, lille", 'mcd-fries-small', [[FRIES, 1]], 'fries',
      'pomfritter fritter chips', SMALL, oldG=80),
    P('mcdonald-s-french-fries-medium', 'sides', "McDonald's French fries, medium", "McDonald's Pommes Frites, mellem", 'mcd-fries-medium', [[FRIES, 1]], 'fries',
      'pomfritter fritter chips', MEDIUM),
    P('mcdonald-s-french-fries-large', 'sides', "McDonald's French fries, large", "McDonald's Pommes Frites, stor", 'mcd-fries-large', [[FRIES, 1]], 'fries',
      'pomfritter fritter chips', LARGE, oldG=150),
    P('mcdonald-s-chicken-mcnuggets-4-pieces', 'sides', "McDonald's Chicken McNuggets, 4 pieces", "McDonald's Chicken McNuggets, 4 stk", 'mcd-nuggets-4', [[NUGG, 1]],
      'nuggets', 'nuggets mcnuggets kylling', PCS(4)),
    P('mcdonald-s-chicken-mcnuggets-6-pieces', 'sides', "McDonald's Chicken McNuggets, 6 pieces", "McDonald's Chicken McNuggets, 6 stk", 'mcd-nuggets-6', [[NUGG, 1]],
      'nuggets', 'nuggets mcnuggets kylling', PCS(6)),
    P('mcdonald-s-chicken-mcnuggets-9-pieces', 'sides', "McDonald's Chicken McNuggets, 9 pieces", "McDonald's Chicken McNuggets, 9 stk", 'mcd-nuggets-9', [[NUGG, 1]],
      'nuggets', 'nuggets mcnuggets kylling', PCS(9)),
    P('mcdonald-s-chicken-mcnuggets-20-pieces', 'sides', "McDonald's Chicken McNuggets, 20 pieces", "McDonald's Chicken McNuggets, 20 stk", 'mcd-nuggets-20', [[NUGG, 1]],
      'nuggets', 'nuggets mcnuggets kylling sharebox', PCS(20)),
    P('mcdonald-s-dip-bbq', 'sides', "McDonald's BBQ dip", "McDonald's BBQ dip", 'mcd-dip-bbq', [[KETCHUP, 1]], 'ketchup', 'dip sauce barbecue barbeque', ('1 dip', '1 dip')),
    P('mcdonald-s-dip-curry', 'sides', "McDonald's curry dip", "McDonald's karry dip", 'mcd-dip-curry', [[KETCHUP, 1]], 'curry', 'dip sauce karry curry', ('1 dip', '1 dip')),
    P('mcdonald-s-dip-sweet-sour', 'sides', "McDonald's sweet & sour dip", "McDonald's sur/sød dip", 'mcd-dip-sweet-sour', [[KETCHUP, 1]], 'ketchup', 'dip sauce sursød sweet sour',
      ('1 dip', '1 dip')),
    P('mcdonald-s-dip-garlic', 'sides', "McDonald's garlic dip", "McDonald's hvidløgsdip", 'mcd-dip-garlic', [[MAYO, 1]], 'mayo', 'dip sauce hvidløg garlic', ('1 dip', '1 dip')),
    P('mcdonald-s-ketchup', 'sides', "McDonald's ketchup (1 sachet)", "McDonald's ketchup (1 brev)", 'mcd-ketchup', [[KETCHUP, 1]], 'ketchup', 'ketchup', ('1 item', '1 stk.')),
    # ---------------- McDonald's: desserts & shakes ----------------
    P('mcdonald-s-mcflurry-e-g-daim', 'sweet', "McDonald's McFlurry Daim", "McDonald's McFlurry Daim", 'mcd-mcflurry-daim', [[VAN_ICE, 0.75], [TOFFEE, 0.25]], 'icecream',
      'mcflurry is ice cream daim', oldG=185),
    P('mcdonald-s-mcflurry-biscoff', 'sweet', "McDonald's McFlurry Biscoff", "McDonald's McFlurry Biscoff", 'mcd-mcflurry-biscoff', [[VAN_ICE, 0.7], [BISCUIT, 0.3]], 'icecream',
      'mcflurry is ice cream biscoff lotus'),
    P('mcdonald-s-sundae', 'sweet', "McDonald's Sundae (plain soft ice)", "McDonald's Sundae (softice)", 'mcd-sundae', [[VAN_ICE, 1]], 'icecream', 'sundae softice is ice cream'),
    P('mcdonald-s-sundae-chocolate', 'sweet', "McDonald's Sundae with chocolate sauce", "McDonald's Sundae med chokoladesauce", 'mcd-sundae-chocolate', [[CHOC_ICE, 1]],
      'icecream', 'sundae softice is ice cream chokolade'),
    P('mcdonald-s-sundae-caramel', 'sweet', "McDonald's Sundae with caramel sauce", "McDonald's Sundae med karamelsauce", 'mcd-sundae-caramel', [[CARAM_ICE, 1]],
      'icecream', 'sundae softice is ice cream karamel'),
] + [
    P(f'mcdonald-s-milkshake-{fl}-{sz}', 'sweet', f"McDonald's {en_fl} milkshake, {sz}", f"McDonald's milkshake {da_fl}, {da_sz}", f'mcd-shake-{fl}-{sz}',
      [[MILKSHAKE, 1]], 'milk', 'milkshake shake', CUP[sz])
    for fl, en_fl, da_fl in (('strawberry', 'strawberry', 'jordbær'), ('vanilla', 'vanilla', 'vanilje'), ('chocolate', 'chocolate', 'chokolade'))
    for sz, da_sz in (('small', 'lille'), ('medium', 'mellem'), ('large', 'stor'))
] + [
    P('mcdonald-s-chocolate-muffin', 'sweet', "McDonald's chocolate muffin (McCafé)", "McDonald's chokolademuffin (McCafé)", 'mcd-muffin-chocolate', [[CHOC_CAKE, 1]], 'cake',
      'muffin mccafe kage'),
    P('mcdonald-s-chocolate-cookie', 'sweet', "McDonald's chocolate cookie (McCafé)", "McDonald's chokoladecookie (McCafé)", 'mcd-cookie-chocolate', [[COOKIE, 1]], 'cookie',
      'cookie småkage mccafe'),
    P('mcdonald-s-chocolate-donut', 'sweet', "McDonald's chocolate donut (McCafé)", "McDonald's chokoladedonut (McCafé)", 'mcd-donut-chocolate', [[PASTRY, 1]], 'cake',
      'donut doughnut mccafe'),
    P('mcdonald-s-sugar-donut', 'sweet', "McDonald's sugar donut (McCafé)", "McDonald's sukkerdonut (McCafé)", 'mcd-donut-sugar', [[PASTRY, 1]], 'cake', 'donut doughnut mccafe'),
    # ---------------- McDonald's: drinks ----------------
    P('mcdonald-s-coca-cola-medium', 'drink', "McDonald's Coca-Cola, medium", "McDonald's Coca-Cola, mellem", 'mcd-coca-cola-medium', [[SODA, 1]], 'soda', 'cola sodavand coke',
      CUP['medium']),
    P('mcdonald-s-coca-cola-zero-medium', 'drink', "McDonald's Coca-Cola Zero, medium", "McDonald's Coca-Cola Zero, mellem", 'mcd-coca-cola-zero-medium', [], 'soda',
      'cola zero sodavand coke light', CUP['medium']),
    # ---------------- Burger King (Burger King Norway's guide: the same Nordic menu) ----------------
    P('burger-king-whopper', 'burger', 'Burger King Whopper', 'Burger King Whopper', 'bk-whopper', [[HAMB, 1]], 'burger', 'whopper bk', BURGER, brand=BK),
    P('burger-king-whopper-with-cheese', 'burger', 'Burger King Whopper Cheese', 'Burger King Whopper Cheese', 'bk-whopper-cheese', [[CHEESEB, 1]], 'burger', 'whopper bk ost',
      BURGER, brand=BK),
    P('burger-king-double-whopper', 'burger', 'Burger King Double Whopper', 'Burger King Double Whopper', 'bk-double-whopper', [[HAMB, 1]], 'burger', 'whopper bk dobbelt',
      BURGER, brand=BK),
    P('burger-king-double-whopper-cheese', 'burger', 'Burger King Double Whopper Cheese', 'Burger King Double Whopper Cheese', 'bk-double-whopper-cheese', [[CHEESEB, 1]],
      'burger', 'whopper bk dobbelt ost', BURGER, brand=BK),
    P('burger-king-bacon-whopper-cheese', 'burger', 'Burger King Bacon Whopper Cheese', 'Burger King Bacon Whopper Cheese', 'bk-bacon-whopper-cheese', [[BACONB, 1]],
      'burger', 'whopper bk bacon', BURGER, brand=BK),
    P('burger-king-whopper-jr', 'burger', 'Burger King Whopper Jr', 'Burger King Whopper Jr', 'bk-whopper-jr', [[HAMB, 1]], 'burger', 'whopper junior bk', BURGER, brand=BK),
    P('burger-king-whopper-jr-cheese', 'burger', 'Burger King Whopper Jr Cheese', 'Burger King Whopper Jr Cheese', 'bk-whopper-jr-cheese', [[CHEESEB, 1]], 'burger',
      'whopper junior bk ost', BURGER, brand=BK),
    P('burger-king-plantbased-whopper', 'burger', 'Burger King Plant-based Whopper', 'Burger King Plantbased Whopper', 'bk-plantbased-whopper', [[TOFU, 0.35], [ROLL, 0.45], [MAYO, 0.2]],
      'burger', 'whopper bk vegansk vegetar plant', BURGER, brand=BK),
    P('burger-king-bacon-king', 'burger', 'Burger King Bacon King', 'Burger King Bacon King', 'bk-bacon-king', [[BACONB, 1]], 'burger', 'bacon king bk', BURGER, brand=BK),
    P('burger-king-hamburger', 'burger', 'Burger King Hamburger', 'Burger King Hamburger', 'bk-hamburger', [[HAMB, 1]], 'burger', 'bk', BURGER, brand=BK),
    P('burger-king-cheeseburger', 'burger', 'Burger King Cheeseburger', 'Burger King Cheeseburger', 'bk-cheeseburger', [[CHEESEB, 1]], 'burger', 'bk ost', BURGER, brand=BK),
    P('burger-king-double-cheeseburger', 'burger', 'Burger King Double Cheeseburger', 'Burger King Dobbelt Cheeseburger', 'bk-double-cheeseburger', [[CHEESEB, 1]], 'burger',
      'bk dobbelt ost', BURGER, brand=BK),
    P('burger-king-long-chicken', 'chicken', 'Burger King Long Chicken', 'Burger King Long Chicken', 'bk-long-chicken', [[CHICKB, 1]], 'chicken', 'long chicken kylling bk',
      BURGER, brand=BK),
    P('burger-king-crispy-chicken', 'chicken', 'Burger King Crispy Chicken', 'Burger King Crispy Chicken', 'bk-crispy-chicken', [[CHICKB, 1]], 'chicken', 'crispy kylling bk',
      BURGER, brand=BK),
    P('burger-king-king-fish', 'chicken', 'Burger King King Fish', 'Burger King King Fisk', 'bk-king-fisk', [[FISH, 0.55], [ROLL, 0.3], [MAYO, 0.15]], 'fish',
      'fisk fish fiskeburger bk', BURGER, brand=BK),
    P('burger-king-chicken-nuggets-4-pieces', 'sides', 'Burger King Chicken Nuggets, 4 pieces', 'Burger King Chicken Nuggets, 4 stk', 'bk-nuggets-4', [[NUGG, 1]], 'nuggets',
      'nuggets kylling bk', PCS(4), brand=BK),
    P('burger-king-chicken-nuggets-6-pieces', 'sides', 'Burger King Chicken Nuggets, 6 pieces', 'Burger King Chicken Nuggets, 6 stk', 'bk-nuggets-6', [[NUGG, 1]], 'nuggets',
      'nuggets kylling bk', PCS(6), brand=BK),
    P('burger-king-chicken-nuggets-9-pieces', 'sides', 'Burger King Chicken Nuggets, 9 pieces', 'Burger King Chicken Nuggets, 9 stk', 'bk-nuggets-9', [[NUGG, 1]], 'nuggets',
      'nuggets kylling bk', PCS(9), brand=BK),
    P('burger-king-king-fries-small', 'sides', 'Burger King King Fries, small', 'Burger King King Fries, lille', 'bk-king-fries-s', [[FRIES, 1]], 'fries',
      'pomfritter fritter bk', SMALL, brand=BK),
    P('burger-king-king-fries-medium', 'sides', 'Burger King King Fries, medium', 'Burger King King Fries, mellem', 'bk-king-fries-m', [[FRIES, 1]], 'fries',
      'pomfritter fritter bk', MEDIUM, brand=BK),
    P('burger-king-king-fries-large', 'sides', 'Burger King King Fries, large', 'Burger King King Fries, stor', 'bk-king-fries-l', [[FRIES, 1]], 'fries',
      'pomfritter fritter bk', LARGE, brand=BK),
    P('burger-king-onion-rings-medium', 'sides', 'Burger King Onion Rings, medium (12)', 'Burger King Onion Rings, mellem (12)', 'bk-onion-rings-m', [[FRIED_ONION, 1]],
      'onion', 'løgringe onion rings bk', MEDIUM, brand=BK),
    P('burger-king-chili-cheese-4', 'sides', 'Burger King Chili Cheese bites, 4 pieces', 'Burger King Chili Cheese, 4 stk', 'bk-chili-cheese-4', [[NUGG, 1]], 'nuggets',
      'chili cheese bites bk', PCS(4), brand=BK),
    P('burger-king-soft-ice', 'sweet', 'Burger King soft ice', 'Burger King softice', 'bk-soft-ice', [[VAN_ICE, 1]], 'icecream', 'softice is ice cream bk', brand=BK),
]
