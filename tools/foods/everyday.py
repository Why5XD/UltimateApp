"""Everyday foods: the short list the app searches by default.

Each row: (Frida food ID, Danish name, English name, category, portion or None, extra search words)
portion = (Danish label, English label, grams) -- used to prefill the amount; the user can change it.

Chosen from:
- DTU "Danskernes kostvaner 2021-2024" reports (dairy and meat analyses list the foods Danes recorded
  in the national dietary survey, with Frida IDs), and the sweets/snacks report's food groups.
- Aarhus University International Staff "Quick Grocery Dictionary" (typical supermarket goods).
- Forbrugerrådet Tænk's basic pantry list (pasta, rice, flour, oats, lentils, oil, vinegar, mustard,
  ketchup, beans, chickpeas, peeled tomatoes, frozen peas/beans/spinach/corn).
One entry per everyday product: organic/conventional duplicates, powders, rare cuts etc. stay in the
full database ("All foods").

Run:  python3 tools/foods/everyday.py   -> writes data/foods/everyday.json
"""
import json, os, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')

CATS = [
    ('dairy', 'Mejeri & æg', 'Dairy & eggs'),
    ('bread', 'Brød & morgenmad', 'Bread & breakfast'),
    ('spread', 'Pålæg & smørepålæg', 'Cold cuts & spreads'),
    ('meat', 'Kød & kylling', 'Meat & chicken'),
    ('fish', 'Fisk & skaldyr', 'Fish & seafood'),
    ('carbs', 'Kartofler, ris & pasta', 'Potatoes, rice & pasta'),
    ('veg', 'Grøntsager & bælgfrugter', 'Vegetables & legumes'),
    ('fruit', 'Frugt & bær', 'Fruit & berries'),
    ('fat', 'Fedt, olie & saucer', 'Fats, oils & sauces'),
    ('snack', 'Snacks & søde sager', 'Snacks & sweets'),
    ('drink', 'Drikkevarer', 'Drinks'),
    ('meal', 'Fastfood & færdigretter', 'Takeaway & ready meals'),
]

P = lambda da, en, g: (da, en, g)
SLICE = lambda g: P('1 skive', '1 slice', g)
GLASS = lambda g: P('1 glas', '1 glass', g)
PIECE = lambda g: P('1 stk', '1 piece', g)
PORTION = lambda g: P('1 portion', '1 portion', g)
HANDFUL = P('1 håndfuld', '1 handful', 25)
TBSP_OIL = P('1 spsk', '1 tbsp', 13)
TBSP = P('1 spsk', '1 tbsp', 15)

FOODS = [
    # ---- dairy & eggs
    (33, 'Letmælk 1,5 %', 'Semi-skimmed milk 1.5%', 'dairy', GLASS(250), 'mælk milk'),
    (1066, 'Minimælk 0,5 %', 'Low-fat milk 0.5%', 'dairy', GLASS(250), 'mælk milk'),
    (1049, 'Skummetmælk', 'Skimmed milk', 'dairy', GLASS(250), 'mælk milk'),
    (6, 'Sødmælk 3,5 %', 'Whole milk 3.5%', 'dairy', GLASS(250), 'mælk milk'),
    (32, 'Kærnemælk', 'Buttermilk', 'dairy', GLASS(250), ''),
    (1205, 'Kakaomælk', 'Chocolate milk', 'dairy', GLASS(250), 'cocio'),
    (1693, 'Skyr', 'Skyr', 'dairy', PORTION(150), 'yoghurt protein'),
    (1597, 'Yoghurt naturel 1,5 %', 'Plain yoghurt 1.5%', 'dairy', PORTION(200), 'yogurt'),
    (1598, 'Yoghurt naturel 0,1 %', 'Plain yoghurt 0.1%', 'dairy', PORTION(200), 'yogurt'),
    (12, 'Yoghurt naturel 3,5 %', 'Plain yoghurt, whole milk', 'dairy', PORTION(200), 'yogurt'),
    (1765, 'Græsk yoghurt 2 %', 'Greek yoghurt 2%', 'dairy', PORTION(150), 'yogurt tyrkisk'),
    (1764, 'Græsk yoghurt 10 %', 'Greek yoghurt 10%', 'dairy', PORTION(150), 'yogurt tyrkisk'),
    (1169, 'Frugtyoghurt 1,5 %', 'Fruit yoghurt 1.5%', 'dairy', PORTION(200), 'yogurt'),
    (170, 'Ymer', 'Ymer (cultured milk)', 'dairy', PORTION(200), ''),
    (1679, 'Hytteost 5 %', 'Cottage cheese, low fat', 'dairy', PORTION(100), 'cottage'),
    (517, 'Hytteost', 'Cottage cheese', 'dairy', PORTION(100), 'cottage'),
    (307, 'Kvark, mager', 'Quark, low fat', 'dairy', PORTION(100), 'quark protein'),
    (300, 'Creme fraiche 9 %', 'Crème fraîche 9%', 'dairy', TBSP, 'fraiche'),
    (671, 'Creme fraiche 18 %', 'Crème fraîche 18%', 'dairy', TBSP, 'fraiche'),
    (1181, 'Creme fraiche 38 %', 'Crème fraîche 38%', 'dairy', TBSP, 'fraiche'),
    (303, 'Kaffefløde 9 %', 'Coffee cream 9%', 'dairy', TBSP, 'fløde cream'),
    (483, 'Madlavningsfløde 13 %', 'Cooking cream 13%', 'dairy', None, 'fløde cream'),
    (1174, 'Piskefløde 38 %', 'Whipping cream 38%', 'dairy', None, 'fløde cream'),
    (1211, 'Skiveost 20+', 'Sliced cheese, light (20+)', 'dairy', SLICE(15), 'ost cheese'),
    (1274, 'Skiveost 30+', 'Sliced cheese (30+)', 'dairy', SLICE(15), 'ost cheese'),
    (148, 'Skiveost 45+', 'Sliced cheese, full fat (45+)', 'dairy', SLICE(15), 'ost cheese danbo'),
    (291, 'Havarti', 'Havarti cheese', 'dairy', SLICE(15), 'ost cheese'),
    (321, 'Cheddar', 'Cheddar', 'dairy', SLICE(15), 'ost cheese'),
    (97, 'Mozzarella', 'Mozzarella', 'dairy', None, 'ost cheese'),
    (1768, 'Revet pizzaost', 'Grated pizza cheese', 'dairy', None, 'ost cheese mozzarella'),
    (721, 'Parmesan, revet', 'Parmesan, grated', 'dairy', TBSP, 'ost cheese'),
    (73, 'Feta', 'Feta', 'dairy', None, 'ost cheese salatost'),
    (139, 'Brie', 'Brie', 'dairy', None, 'ost cheese'),
    (1215, 'Flødeost', 'Cream cheese', 'dairy', TBSP, 'philadelphia ost cheese'),
    (183, 'Danablu', 'Danish blue cheese', 'dairy', None, 'ost cheese blå'),
    (333, 'Rygeost', 'Smoked curd cheese', 'dairy', None, 'ost cheese'),
    (1663, 'Æg', 'Egg', 'dairy', P('1 æg', '1 egg', 60), 'egg æg'),
    (215, 'Æggehvide', 'Egg white', 'dairy', P('1 hvide', '1 white', 33), 'egg'),
    (1701, 'Havredrik', 'Oat drink', 'dairy', GLASS(250), 'havremælk oatly plantedrik'),
    (1702, 'Sojadrik', 'Soy drink', 'dairy', GLASS(250), 'sojamælk plantedrik'),
    (1798, 'Mandeldrik', 'Almond drink', 'dairy', GLASS(250), 'mandelmælk plantedrik'),

    # ---- bread & breakfast
    (1670, 'Rugbrød, mørkt', 'Rye bread, dark', 'bread', SLICE(50), 'rugbrød rye'),
    (1671, 'Rugbrød, fuldkorn', 'Rye bread, wholegrain', 'bread', SLICE(50), 'rugbrød rye'),
    (646, 'Rugbrød med kerner', 'Rye bread with seeds', 'bread', SLICE(50), 'rugbrød rye solsikke'),
    (1420, 'Rugbrød, soft', 'Soft rye bread', 'bread', SLICE(45), 'rugbrød rye'),
    (413, 'Rugbrød, lyst', 'Rye bread, light', 'bread', SLICE(50), 'rugbrød rye'),
    (861, 'Franskbrød', 'White bread', 'bread', SLICE(30), 'brød bread hvedebrød'),
    (786, 'Grovfranskbrød', 'Wholemeal white bread', 'bread', SLICE(30), 'brød bread hvedebrød'),
    (701, 'Toastbrød', 'Toast bread', 'bread', SLICE(25), 'brød bread'),
    (745, 'Toastbrød, groft', 'Wholegrain toast bread', 'bread', SLICE(25), 'brød bread'),
    (1063, 'Rundstykke', 'Bread roll', 'bread', PIECE(60), 'bolle bun'),
    (1014, 'Grovbolle', 'Wholemeal roll', 'bread', PIECE(70), 'bolle bun'),
    (688, 'Flute', 'Baguette', 'bread', None, 'brød bread'),
    (1704, 'Pitabrød', 'Pita bread', 'bread', PIECE(60), 'brød bread'),
    (766, 'Pølsebrød', 'Hot dog bun', 'bread', PIECE(45), 'bolle'),
    (375, 'Knækbrød', 'Crispbread', 'bread', PIECE(13), 'wasa'),
    (1748, 'Riskiks', 'Rice cake', 'bread', PIECE(8), 'riskage'),
    (223, 'Croissant', 'Croissant', 'bread', PIECE(60), ''),
    (230, 'Tebirkes', 'Tebirkes (poppy seed pastry)', 'bread', PIECE(70), 'morgenbrød'),
    (59, 'Havregryn', 'Rolled oats', 'bread', PORTION(40), 'oatmeal havre grød porridge'),
    (396, 'Müsli', 'Muesli', 'bread', PORTION(50), 'musli granola'),
    (461, 'Müsli uden tilsat sukker', 'Muesli, no added sugar', 'bread', PORTION(50), 'musli'),
    (395, 'Cornflakes', 'Cornflakes', 'bread', PORTION(30), 'morgenmad cereal'),
    (1126, 'Havrefras', 'Havrefras (oat cereal)', 'bread', PORTION(30), 'morgenmad cereal'),
    (823, 'Guldkorn', 'Guldkorn (cereal)', 'bread', PORTION(30), 'morgenmad cereal'),
    (1225, 'Grødris', 'Pudding rice', 'bread', None, 'risengrød ris'),

    # ---- cold cuts & spreads
    (1010, 'Leverpostej', 'Liver pâté', 'spread', PORTION(20), 'postej'),
    (583, 'Leverpostej, fedtreduceret', 'Liver pâté, reduced fat', 'spread', PORTION(20), 'postej'),
    (693, 'Skinke i skiver', 'Ham, sliced', 'spread', SLICE(10), 'pålæg'),
    (750, 'Hamburgerryg', 'Smoked pork loin, sliced', 'spread', SLICE(10), 'pålæg'),
    (1158, 'Rullepølse', 'Rullepølse (rolled meat)', 'spread', SLICE(9), 'pålæg'),
    (358, 'Spegepølse', 'Spegepølse (Danish salami)', 'spread', SLICE(4), 'pålæg salami'),
    (489, 'Salami', 'Salami', 'spread', SLICE(7), 'pålæg pepperoni'),
    (828, 'Roastbeef', 'Roast beef, sliced', 'spread', SLICE(10), 'pålæg'),
    (754, 'Kyllingebryst, pålæg', 'Chicken breast, sliced', 'spread', SLICE(10), 'pålæg kylling'),
    (729, 'Kalkunbryst, pålæg', 'Turkey breast, sliced', 'spread', SLICE(10), 'pålæg kalkun'),
    (1101, 'Kødpølse', 'Kødpølse (luncheon meat)', 'spread', SLICE(8), 'pålæg'),
    (1942, 'Hønsesalat', 'Chicken salad (mayo)', 'spread', PORTION(25), 'salat'),
    (1944, 'Skinkesalat', 'Ham salad (mayo)', 'spread', PORTION(25), 'salat'),
    (1945, 'Tunsalat', 'Tuna salad (mayo)', 'spread', PORTION(25), 'salat'),
    (1950, 'Karrysalat', 'Curry salad (mayo)', 'spread', PORTION(20), 'salat'),
    (1162, 'Peanutbutter', 'Peanut butter', 'spread', TBSP, 'jordnøddesmør'),
    (393, 'Nøddepasta med kakao', 'Chocolate hazelnut spread', 'spread', TBSP, 'nutella'),
    (1057, 'Syltetøj', 'Jam', 'spread', TBSP, 'marmelade'),
    (997, 'Jordbærmarmelade', 'Strawberry jam', 'spread', TBSP, 'syltetøj'),
    (1176, 'Honning', 'Honey', 'spread', P('1 tsk', '1 tsp', 10), ''),

    # ---- meat & chicken
    (1611, 'Hakket oksekød 5-10 %', 'Minced beef 5-10%', 'meat', PORTION(125), 'hakkekød oksekød fars mince ground beef'),
    (1739, 'Hakket oksekød 8-12 %', 'Minced beef 8-12%', 'meat', PORTION(125), 'hakkekød oksekød fars mince ground beef'),
    (1067, 'Hakket oksekød 15-20 %', 'Minced beef 15-20%', 'meat', PORTION(125), 'hakkekød oksekød fars mince ground beef'),
    (1612, 'Hakket svinekød 10-15 %', 'Minced pork 10-15%', 'meat', PORTION(125), 'hakkekød grisekød fars mince'),
    (1076, 'Hakket svinekød 15-20 %', 'Minced pork 15-20%', 'meat', PORTION(125), 'hakkekød grisekød fars mince'),
    (1070, 'Hakket kalv & flæsk', 'Minced veal & pork', 'meat', PORTION(125), 'hakkekød fars'),
    (795, 'Kyllingekød uden skind', 'Chicken meat, no skin', 'meat', P('1 bryst', '1 breast', 150), 'kyllingebryst kyllingefilet kylling chicken breast fillet'),
    (907, 'Kyllingebryst med skind', 'Chicken breast with skin', 'meat', P('1 bryst', '1 breast', 170), 'kylling chicken'),
    (886, 'Kyllingelår med skind', 'Chicken thigh with skin', 'meat', None, 'kylling chicken'),
    (959, 'Hel kylling, kød og skind', 'Whole chicken, meat & skin', 'meat', None, 'kylling chicken'),
    (1091, 'Grillkylling', 'Rotisserie chicken', 'meat', None, 'kylling chicken'),
    (732, 'Kalkunkød', 'Turkey meat', 'meat', None, 'kalkun turkey'),
    (871, 'Entrecote (højrebsfilet)', 'Ribeye steak', 'meat', P('1 bøf', '1 steak', 200), 'oksekød bøf steak'),
    (831, 'Oksemørbrad', 'Beef tenderloin', 'meat', P('1 bøf', '1 steak', 150), 'oksekød bøf steak'),
    (805, 'Oksebøf (tykstegsfilet)', 'Beef steak, lean', 'meat', P('1 bøf', '1 steak', 150), 'oksekød steak'),
    (1064, 'Culotte', 'Beef rump cap', 'meat', None, 'oksekød steak'),
    (771, 'Svinemørbrad', 'Pork tenderloin', 'meat', None, 'grisekød'),
    (949, 'Nakkekotelet', 'Pork neck chop', 'meat', PIECE(150), 'grisekød kotelet'),
    (1003, 'Svinekam', 'Pork loin', 'meat', None, 'grisekød flæskesteg'),
    (1249, 'Stegeflæsk / brystflæsk', 'Pork belly with rind', 'meat', None, 'flæsk grisekød'),
    (216, 'Bacon', 'Bacon', 'meat', SLICE(15), ''),
    (982, 'Medisterpølse', 'Medister sausage', 'meat', None, 'pølse'),
    (1143, 'Wienerpølse', 'Hot dog sausage', 'meat', PIECE(50), 'pølse hotdog'),
    (796, 'Lammekølle', 'Leg of lamb', 'meat', None, 'lam'),
    (597, 'Kødboller', 'Meatballs', 'meat', P('1 frikadelle', '1 meatball', 55), 'frikadeller'),  # 0.20.1: one frikadelle 50-60 g
    (1974, 'Kebabkød (shawarma)', 'Kebab meat (shawarma)', 'meat', None, 'kebab'),
    (1786, 'Plantefars (soja)', 'Plant-based mince (soy)', 'meat', PORTION(125), 'vegetar vegansk'),
    (272, 'Tofu', 'Tofu', 'meat', P('1 portion', '1 portion', 125), 'vegetar vegansk'),  # USDA FDC: ½ cup = 126 g

    # ---- fish & seafood
    (1658, 'Laks', 'Salmon', 'fish', P('1 filet', '1 fillet', 125), 'laksefilet'),
    (1552, 'Røget laks (koldrøget)', 'Smoked salmon', 'fish', None, 'laks'),
    (1553, 'Varmrøget laks', 'Hot-smoked salmon', 'fish', None, 'laks'),
    (72, 'Torsk', 'Cod fillet', 'fish', P('1 filet', '1 fillet', 125), 'torskefilet'),
    (548, 'Torsk, paneret', 'Breaded cod', 'fish', None, 'fiskefilet rødspætte'),
    (45, 'Rødspætte', 'Plaice', 'fish', None, 'fisk'),
    (661, 'Sej', 'Saithe (coley)', 'fish', None, 'fisk'),
    (825, 'Tun i vand', 'Tuna in water (canned)', 'fish', None, 'tun dåse'),
    (1088, 'Tun i olie', 'Tuna in oil (canned)', 'fish', None, 'tun dåse'),
    (960, 'Makrel i tomat', 'Mackerel in tomato', 'fish', PORTION(30), 'makrel dåse'),
    (1220, 'Røget makrel', 'Smoked mackerel', 'fish', None, 'makrel'),
    (47, 'Marinerede sild', 'Pickled herring', 'fish', PORTION(40), 'sild'),
    (1078, 'Karrysild', 'Herring in curry sauce', 'fish', PORTION(40), 'sild'),
    (518, 'Rejer', 'Prawns, cooked', 'fish', None, 'reje'),
    (1548, 'Tigerrejer', 'Tiger prawns', 'fish', None, 'reje'),
    (598, 'Fiskefrikadelle', 'Fish cake', 'fish', PIECE(60), 'fiskefrikadeller'),
    (1661, 'Blåmuslinger', 'Mussels, cooked', 'fish', None, 'musling'),
    (589, 'Stenbiderrogn', 'Lumpfish roe', 'fish', TBSP, 'kaviar'),

    # ---- potatoes, rice & pasta
    (4, 'Kartofler, rå', 'Potatoes, raw', 'carbs', P('1 kartoffel', '1 potato', 100), 'kartoffel'),
    (801, 'Kartofler, kogte', 'Potatoes, boiled', 'carbs', P('1 kartoffel', '1 potato', 100), 'kartoffel'),
    (714, 'Søde kartofler', 'Sweet potato', 'carbs', P('1 sød kartoffel', '1 sweet potato', 130), 'batat'),  # USDA FDC: 1 medium = 130 g
    (1209, 'Pommes frites', 'French fries', 'carbs', PORTION(150), 'fritter'),
    (1847, 'Pommes frites, frost (til ovn)', 'Oven fries (frozen)', 'carbs', None, 'fritter'),
    (1252, 'Ris, ukogte', 'Rice, uncooked', 'carbs', PORTION(75), 'ris jasmin basmati'),
    (1973, 'Ris, kogte', 'Rice, cooked', 'carbs', PORTION(200), 'ris'),
    (156, 'Brune ris, ukogte', 'Brown rice, uncooked', 'carbs', PORTION(75), 'ris'),
    (305, 'Pasta, ukogt', 'Pasta, uncooked', 'carbs', PORTION(100), 'spaghetti makaroni'),
    (1296, 'Pasta, kogt', 'Pasta, cooked', 'carbs', PORTION(200), 'spaghetti makaroni'),
    (377, 'Fuldkornspasta, ukogt', 'Wholegrain pasta, uncooked', 'carbs', PORTION(100), 'spaghetti'),
    (283, 'Bulgur', 'Bulgur', 'carbs', PORTION(75), ''),
    (1724, 'Quinoa', 'Quinoa', 'carbs', PORTION(75), ''),
    (1301, 'Hvedemel', 'Wheat flour', 'carbs', None, 'mel flour'),

    # ---- vegetables & legumes
    (24, 'Gulerod', 'Carrot', 'veg', PIECE(70), 'gulerødder'),
    (52, 'Tomat', 'Tomato', 'veg', PIECE(100), 'tomater'),
    (388, 'Agurk', 'Cucumber', 'veg', None, ''),
    (38, 'Peberfrugt, rød', 'Red pepper', 'veg', PIECE(150), 'peber'),
    (37, 'Peberfrugt, grøn', 'Green pepper', 'veg', PIECE(150), 'peber'),
    (716, 'Løg', 'Onion', 'veg', PIECE(100), ''),
    (740, 'Forårsløg', 'Spring onion', 'veg', None, ''),
    (205, 'Hvidløg', 'Garlic', 'veg', P('1 fed', '1 clove', 4), ''),
    (17, 'Broccoli', 'Broccoli', 'veg', None, ''),
    (14, 'Blomkål', 'Cauliflower', 'veg', None, ''),
    (26, 'Hvidkål', 'White cabbage', 'veg', None, 'kål'),
    (1751, 'Spidskål', 'Pointed cabbage', 'veg', None, 'kål'),
    (1391, 'Grønkål', 'Kale', 'veg', None, 'kål'),
    (41, 'Rosenkål', 'Brussels sprouts', 'veg', None, 'kål'),
    (629, 'Rødkål, syltet', 'Red cabbage, pickled', 'veg', PORTION(50), 'kål'),
    (1394, 'Icebergsalat', 'Iceberg lettuce', 'veg', None, 'salat'),
    (1741, 'Babyspinat', 'Baby spinach', 'veg', None, 'spinat salat'),
    (1492, 'Rucola', 'Rocket (arugula)', 'veg', None, 'salat'),
    (56, 'Squash', 'Courgette (zucchini)', 'veg', None, 'zucchini'),
    (69, 'Aubergine', 'Aubergine (eggplant)', 'veg', None, ''),
    (961, 'Champignon', 'Mushrooms', 'veg', None, 'svampe'),
    (824, 'Porre', 'Leek', 'veg', None, 'porrer'),
    (13, 'Bladselleri', 'Celery', 'veg', None, 'selleri'),
    (1390, 'Rødbede', 'Beetroot', 'veg', None, 'rødbeder'),
    (1745, 'Butternut squash', 'Butternut squash', 'veg', None, 'græskar'),
    (1744, 'Hokkaido græskar', 'Hokkaido pumpkin', 'veg', None, 'græskar'),
    (404, 'Syltede agurker', 'Pickled cucumber', 'veg', None, 'agurkesalat'),
    (1164, 'Majs (dåse)', 'Sweetcorn (canned)', 'veg', None, 'majs'),
    (1820, 'Majs, frost', 'Sweetcorn (frozen)', 'veg', None, 'majs'),
    (1821, 'Ærter, frost', 'Peas (frozen)', 'veg', None, 'ærter'),
    (1822, 'Grønne bønner, frost', 'Green beans (frozen)', 'veg', None, 'bønner'),
    (843, 'Spinat, frost', 'Spinach (frozen)', 'veg', None, 'spinat'),
    (596, 'Hakkede/flåede tomater (dåse)', 'Chopped tomatoes (canned)', 'veg', None, 'tomat dåse'),
    (1246, 'Tomatpuré', 'Tomato purée', 'veg', TBSP, 'tomat'),
    (1812, 'Kikærter (dåse)', 'Chickpeas (canned)', 'veg', None, 'kikærter'),
    (1810, 'Kidneybønner (dåse)', 'Kidney beans (canned)', 'veg', None, 'bønner'),
    (1814, 'Sorte bønner (dåse)', 'Black beans (canned)', 'veg', None, 'bønner'),
    (1808, 'Baked beans', 'Baked beans', 'veg', None, 'bønner'),
    (1799, 'Røde linser, tørrede', 'Red lentils, dried', 'veg', PORTION(60), 'linser'),

    # ---- fruit & berries
    (3, 'Banan', 'Banana', 'fruit', P('1 banan', '1 banana', 120), ''),
    (2, 'Æble', 'Apple', 'fruit', P('1 æble', '1 apple', 150), 'æbler'),
    (9, 'Pære', 'Pear', 'fruit', PIECE(160), 'pærer'),
    (70, 'Appelsin', 'Orange', 'fruit', PIECE(150), ''),
    (560, 'Mandarin / klementin', 'Mandarin / clementine', 'fruit', PIECE(60), 'klementin'),
    (1858, 'Kiwi', 'Kiwi', 'fruit', PIECE(75), ''),
    (54, 'Vindruer', 'Grapes', 'fruit', HANDFUL, 'druer'),
    (1, 'Jordbær', 'Strawberries', 'fruit', None, ''),
    (1848, 'Blåbær', 'Blueberries', 'fruit', HANDFUL, ''),
    (1850, 'Hindbær', 'Raspberries', 'fruit', HANDFUL, ''),
    (1817, 'Blåbær, frost', 'Blueberries (frozen)', 'fruit', None, 'bær'),
    (1818, 'Hindbær, frost', 'Raspberries (frozen)', 'fruit', None, 'bær'),
    (1819, 'Jordbær, frost', 'Strawberries (frozen)', 'fruit', None, 'bær'),
    (1855, 'Ananas', 'Pineapple', 'fruit', None, ''),
    (1859, 'Mango', 'Mango', 'fruit', None, ''),
    (36, 'Vandmelon', 'Watermelon', 'fruit', P('1 skive', '1 slice', 280), 'melon'),  # USDA FDC: 1 wedge (1/16 melon) = 286 g
    (447, 'Melon (netmelon)', 'Cantaloupe melon', 'fruit', None, 'melon'),
    (1853, 'Fersken', 'Peach', 'fruit', PIECE(120), ''),
    (1852, 'Blomme', 'Plum', 'fruit', PIECE(60), 'blommer'),
    (1854, 'Kirsebær', 'Cherries', 'fruit', HANDFUL, ''),
    (616, 'Avocado', 'Avocado', 'fruit', None, ''),
    (1856, 'Grapefrugt', 'Grapefruit', 'fruit', None, ''),
    (632, 'Granatæble', 'Pomegranate', 'fruit', None, ''),
    (21, 'Citron', 'Lemon', 'fruit', None, ''),
    (880, 'Rosiner', 'Raisins', 'fruit', PORTION(30), ''),
    (533, 'Dadler, tørrede', 'Dates, dried', 'fruit', PIECE(8), 'dadel'),

    # ---- fats, oils & sauces
    (1052, 'Smør', 'Butter', 'fat', P('på 1 skive', 'for 1 slice', 5), 'lurpak'),
    (1684, 'Smørbart 75 %', 'Spreadable butter 75%', 'fat', P('på 1 skive', 'for 1 slice', 5), 'kærgården bakkedal'),
    (1685, 'Smørbart, let', 'Spreadable butter, light', 'fat', P('på 1 skive', 'for 1 slice', 5), 'kærgården let'),
    (1018, 'Plantemargarine (stegning)', 'Plant margarine (cooking)', 'fat', TBSP, 'margarine becel'),
    (1467, 'Olivenolie', 'Olive oil', 'fat', TBSP_OIL, 'olie oil'),
    (1483, 'Rapsolie', 'Rapeseed oil', 'fat', TBSP_OIL, 'olie oil'),
    (1440, 'Kokosolie', 'Coconut oil', 'fat', TBSP_OIL, 'olie oil'),
    (1964, 'Mayonnaise', 'Mayonnaise', 'fat', TBSP, 'mayo'),
    (1968, 'Remoulade', 'Remoulade', 'fat', TBSP, ''),
    (1262, 'Ketchup', 'Ketchup', 'fat', TBSP, ''),
    (204, 'Sennep', 'Mustard', 'fat', P('1 tsk', '1 tsp', 5), ''),
    (1953, 'Creme fraiche dressing', 'Crème fraîche dressing', 'fat', TBSP, 'dressing'),
    (1962, 'Salatdressing (italiensk)', 'Salad dressing (Italian)', 'fat', TBSP, 'dressing'),
    (1958, 'Pesto', 'Pesto', 'fat', TBSP, ''),
    (459, 'BBQ-sauce', 'BBQ sauce', 'fat', TBSP, 'barbecue'),
    (92, 'Sojasauce', 'Soy sauce', 'fat', TBSP, 'soja'),
    (77, 'Sukker', 'Sugar', 'fat', P('1 tsk', '1 tsp', 4), ''),

    # ---- snacks & sweets
    (839, 'Chips', 'Potato chips', 'snack', HANDFUL, 'kartoffelchips crisps'),
    (352, 'Popcorn', 'Popcorn', 'snack', HANDFUL, ''),
    (864, 'Peanuts, saltede', 'Salted peanuts', 'snack', HANDFUL, 'jordnødder nødder'),
    (35, 'Mandler', 'Almonds', 'snack', HANDFUL, 'nødder'),
    (815, 'Cashewnødder', 'Cashews', 'snack', HANDFUL, 'nødder'),
    (647, 'Valnødder', 'Walnuts', 'snack', HANDFUL, 'nødder'),
    (675, 'Mælkechokolade', 'Milk chocolate', 'snack', PORTION(25), 'chokolade'),
    (1022, 'Mørk chokolade', 'Dark chocolate', 'snack', PORTION(25), 'chokolade'),
    (1118, 'Vingummi', 'Wine gums / gummy sweets', 'snack', HANDFUL, 'slik candy'),
    (1065, 'Lakrids', 'Liquorice', 'snack', HANDFUL, 'slik candy'),
    (330, 'Flødebolle', 'Flødebolle (chocolate marshmallow)', 'snack', PIECE(25), 'slik'),
    (1591, 'Müslibar', 'Muesli bar', 'snack', PIECE(25), 'bar'),
    (1574, 'Cookie', 'Cookie', 'snack', PIECE(15), 'småkage'),
    (967, 'Mariekiks', 'Marie biscuits', 'snack', PIECE(7), 'kiks'),
    (280, 'Wienerbrød', 'Danish pastry', 'snack', PIECE(80), 'kage'),
    (279, 'Kanelsnegl', 'Cinnamon roll', 'snack', PIECE(80), 'kage'),
    (276, 'Chokoladekage', 'Chocolate cake', 'snack', None, 'kage'),
    (1930, 'Vaniljeis', 'Vanilla ice cream', 'snack', P('1 kugle', '1 scoop', 50), 'is'),
    (1921, 'Chokoladeis', 'Chocolate ice cream', 'snack', P('1 kugle', '1 scoop', 50), 'is'),
    (1935, 'Pindeis med chokolade', 'Chocolate-coated ice lolly', 'snack', None, 'is magnum'),

    # ---- drinks (1 ml ≈ 1 g)
    (81, 'Vand / danskvand', 'Water / sparkling water', 'drink', GLASS(330), 'vand water'),
    (142, 'Kaffe', 'Coffee', 'drink', P('1 kop', '1 cup', 200), ''),
    (115, 'Te', 'Tea', 'drink', P('1 kop', '1 cup', 250), ''),
    (1889, 'Sodavand / cola, med sukker', 'Soft drink / cola, with sugar', 'drink', P('1 dåse', '1 can', 330), 'cola coke coca pepsi fanta sprite'),
    (1890, 'Sodavand / cola, light / zero', 'Soft drink / cola, light / zero', 'drink', P('1 dåse', '1 can', 330), 'cola coke coca zero max pepsi'),
    (1863, 'Appelsinjuice', 'Orange juice', 'drink', GLASS(200), 'juice'),
    (1866, 'Æblejuice', 'Apple juice', 'drink', GLASS(200), 'juice'),
    (1872, 'Smoothie', 'Smoothie', 'drink', GLASS(250), ''),
    (1683, 'Milkshake', 'Milkshake', 'drink', GLASS(300), 'shake milkshake'),  # 0.23.0: "milkshake" listed only chain shakes
    (1893, 'Saftevand', 'Squash / cordial (diluted)', 'drink', GLASS(250), 'saft læskedrik'),
    (1884, 'Iste', 'Iced tea', 'drink', P('1 flaske', '1 bottle', 500), ''),
    (2384, 'Energidrik', 'Energy drink', 'drink', P('1 dåse', '1 can', 250), 'red bull monster'),
    (2385, 'Energidrik, sukkerfri', 'Energy drink, sugar-free', 'drink', P('1 dåse', '1 can', 250), 'red bull monster'),
    (1905, 'Øl (pilsner)', 'Beer (lager)', 'drink', P('1 flaske', '1 bottle', 330), 'pils carlsberg tuborg'),
    (1910, 'Alkoholfri øl', 'Alcohol-free beer', 'drink', P('1 flaske', '1 bottle', 330), 'pils'),
    (213, 'Rødvin', 'Red wine', 'drink', GLASS(125), 'vin wine'),
    (164, 'Hvidvin', 'White wine', 'drink', GLASS(125), 'vin wine'),
    (206, 'Rosévin', 'Rosé wine', 'drink', GLASS(125), 'vin wine'),
    (246, 'Champagne / mousserende', 'Sparkling wine', 'drink', GLASS(125), 'vin cava prosecco'),
    (1882, 'Cider, alkoholfri', 'Cider, alcohol-free', 'drink', P('1 flaske', '1 bottle', 330), ''),
    (258, 'Vodka', 'Vodka', 'drink', P('1 shot (4 cl)', '1 shot (4 cl)', 40), 'spiritus'),

    # ---- takeaway & ready meals
    (1641, 'Hotdog', 'Hot dog', 'meal', PIECE(150), 'pølse'),
    (1640, 'Fransk hotdog', 'French hot dog', 'meal', PIECE(150), 'pølse'),
    (1616, 'Burger', 'Burger', 'meal', None, 'hamburger'),
    (1619, 'Cheeseburger', 'Cheeseburger', 'meal', None, 'burger'),
    (1621, 'Kyllingeburger', 'Chicken burger', 'meal', None, 'burger'),
    (1646, 'Pizza margherita', 'Pizza margherita', 'meal', None, 'pizza'),
    (1648, 'Pizza med pepperoni/salami', 'Pepperoni pizza', 'meal', None, 'pizza'),
    (1970, 'Pizza hawaii', 'Hawaiian pizza', 'meal', None, 'pizza'),
    (631, 'Frostpizza', 'Frozen pizza', 'meal', None, 'pizza'),
    (1638, 'Durum kebab', 'Kebab wrap (dürüm)', 'meal', None, 'kebab'),
    (1633, 'Pita kebab', 'Kebab pita', 'meal', None, 'kebab'),
    (1643, 'Kebabmix', 'Kebab and fries', 'meal', None, 'kebab'),
    (1975, 'Sushi', 'Sushi', 'meal', None, ''),
    (1977, 'Butter chicken', 'Butter chicken', 'meal', None, 'kylling karry'),
    (1980, 'Kylling i rød karry', 'Red curry with chicken', 'meal', None, 'karry thai'),
    (1979, 'Pad thai med rejer', 'Pad thai with prawns', 'meal', None, 'nudler thai'),
    (1978, 'Salat med kylling', 'Chicken salad (takeaway)', 'meal', None, 'salat'),
    (1624, 'Sandwich, skinke & ost', 'Ham & cheese sandwich', 'meal', None, 'sandwich'),
    (1622, 'Sandwich, kylling', 'Chicken sandwich', 'meal', None, 'sandwich'),
    (419, 'Forårsruller', 'Spring rolls', 'meal', None, ''),
    (2391, 'Tomatsuppe', 'Tomato soup', 'meal', PORTION(300), 'suppe'),
]

# extra search words added after the DTU entries are merged (ids from either list)
EXTRA_KW = {59: 'havregrød grød porridge', 1863: 'آبمیوه', 1866: 'آبمیوه', 194: 'آبمیوه', 1867: 'آبمیوه juice', 1862: 'آبمیوه juice',
            838: 'bagel'}


def main():
    frida = {f['id']: f for f in json.load(open(os.path.join(ROOT, 'data/foods/foods.json')))['foods']}
    cats = {c[0] for c in CATS}
    seen, out, errors = set(), [], []
    for row in FOODS:
        fid, da, en, cat, portion, kw = row
        if fid not in frida: errors.append(f'unknown Frida id {fid} ({da})')
        if fid in seen: errors.append(f'duplicate id {fid} ({da})')
        if cat not in cats: errors.append(f'unknown category {cat} ({da})')
        if 'kcal' not in frida.get(fid, {}).get('per100g', {}): errors.append(f'no kcal for {fid} ({da})')
        seen.add(fid)
        item = {'id': fid, 'da': da, 'en': en, 'cat': cat}
        if portion: item['portion'] = {'da': portion[0], 'en': portion[1], 'g': portion[2]}
        if kw: item['kw'] = kw
        out.append(item)
    # DTU portions (owner 0.11.0: "be more accurate"): fill missing portions, correct wrong ones, add local
    # snacks / bakery / takeaway / drinks. Data and sources: tools/foods/everyday-dtu.json.
    dtu = json.load(open(os.path.join(ROOT, 'tools/foods/everyday-dtu.json')))
    miss = {m['id']: m['portion'] for m in dtu['missing_portions']}
    for item in out:
        fx = dtu['portion_fixes'].get(str(item['id']))
        if fx and 'portion' in item:
            if fx['label']: item['portion']['da'], item['portion']['en'] = fx['label']
            item['portion']['g'] = fx['g']
        elif 'portion' not in item and item['id'] in miss:
            item['portion'] = miss[item['id']]
    # measured takeaway items (tools/foods/takeaway.py) replace the rough everyday entries for the same dish
    gone = set(json.load(open(os.path.join(ROOT, 'data/foods/takeaway.json')))['replaces'])
    out = [x for x in out if x['id'] not in gone]
    for e in dtu['new_entries']:
        if e['id'] in gone: continue
        fid = e['id']
        if fid not in frida: errors.append(f'unknown Frida id {fid} ({e["da"]})'); continue
        if fid in seen: continue
        if e['cat'] not in cats: errors.append(f'unknown category {e["cat"]} ({e["da"]})'); continue
        seen.add(fid)
        item = {'id': fid, 'da': e['da'], 'en': e['en'], 'cat': e['cat']}
        if e.get('portion'): item['portion'] = e['portion']
        if e.get('kw'): item['kw'] = e['kw']
        out.append(item)
    # 0.23.0 (bug hunt): words people type that found nothing ("havregrød" = porridge made from oats, Persian «آبمیوه» = juice)
    for item in out:
        extra = EXTRA_KW.get(item['id'])
        if extra: item['kw'] = (item.get('kw', '') + ' ' + extra).strip()
    if errors:
        print('\n'.join(errors)); sys.exit(1)
    doc = {
        'note': 'Everyday foods shown by default. Values come from Frida (foods.json) by id.',
        'categories': [{'key': k, 'da': da, 'en': en} for k, da, en in CATS],
        'foods': out,
    }
    json.dump(doc, open(os.path.join(ROOT, 'data/foods/everyday.json'), 'w'), ensure_ascii=False, indent=0)
    print(f'{len(out)} everyday foods written')


if __name__ == '__main__':
    main()
