// "Skills" the AI helpers read on demand (owner 0.19.0: "it looks at some of the skills it needs. You make the skills").
// Each skill is a short guide the model loads with the read_skill tool when it needs it. Written in English; the AI answers
// in the app's language (see langRule in ai.js).
export const FOOD_SKILLS = {
  portion_sizes: {
    about: 'How to estimate grams from a photo: measure, count, convert, sanity-check (read before every proposal).',
    text: `Estimating amounts from a photo — a METHOD, not a feeling
Tested on 50 weighed meals. On a PLATE the estimates were too HIGH almost every time (+40 % to +110 %): pieces in a
photo are smaller than they feel, and oil was added that was not there — so on a plate, when two sizes seem possible,
take the LOWER one. In a deep BOWL it went the other way: only the top layer was counted and food hidden underneath was
forgotten (see 13). Work it out with the method, and never leave a visible food out:

1. SCALE. Find the plate/bowl and its size: dinner plate 26-27 cm across (usable inner area ≈ 400 cm²), side plate 20 cm
   (≈ 220 cm²), cereal bowl 15 cm. Also: fork 19 cm, knife 22 cm, spoon 15 cm, phone 15 × 7 cm, can Ø 6.6 cm.
2. FOOTPRINT. For each food, estimate the share of the plate it covers (e.g. "about 1/8 of the plate" = ≈ 50 cm²).
3. HEIGHT. Estimate the average height of the pile in cm (a flat layer 0.5-1, a normal mound 2-3, a heap 4-5).
   A big fluffy heap (scrambled egg / egg whites, rice, mash) that clearly rises high in the middle can be 3-4 cm
   there — use the average over the whole footprint, about 2/3 of the highest point. EGGS differ a lot: soft
   yellow scrambled WHOLE egg is airy — a heap covering 1/4-1/3 of a dinner plate weighed 80-135 g (2-3 eggs; the AI
   said 200-240 g). Pure WHITE egg-white chunks are solid and stand 3-4 cm tall — such heaps weighed 200-450 g (the AI
   said 150 g): do not take the lower size for egg-WHITE heaps.
4. GRAMS = footprint cm² × height cm × density:
   cooked rice / couscous / bulgur 0.6 · mashed potato 0.9 · pasta 0.5 · cooked vegetable pieces (carrot, broccoli,
   cauliflower, beans) 0.45 · leafy salad 0.08 · chopped salad (tomato/cucumber) 0.6 · scrambled whole egg (soft, yellow, airy) 0.5 · egg-WHITE chunks 0.8 · stew/curry 1.0 ·
   meat in pieces 0.8 · whole meat (fillet, thigh) ≈ 1.0 with its thickness as height.
   Example: couscous covering 1/8 of a dinner plate (50 cm²), 2.5 cm high → 50 × 2.5 × 0.6 ≈ 75 g.
5. COUNT when pieces are separate — but first MEASURE one piece against the plate (26 cm wide: a piece one tenth of the
   plate's width is ~2.5 cm). Piece weight ≈ length × width × height in cm (× 0.9 for fruit/vegetables/potato):
   a 2 cm cube ≈ 7 g · 2.5 cm ≈ 14 g · 3 cm ≈ 25 g · 4 cm ≈ 55 g. Bite-size cubes on a plate are usually 2-2.5 cm (cut MEAT cubes weigh less: see 6).
   Typical pieces: cauliflower/broccoli floret 8-12 g · carrot coin 3-4 g, carrot stick 6-8 g · cherry tomato 12-15 g ·
   WHOLE round fruit: grams ≈ 0.45 × diameter³ (cm) — 6 cm ≈ 100 g, 7 cm ≈ 155 g (a normal apple or orange),
   7.5 cm ≈ 190 g, 8 cm ≈ 230 g; a pear is ≈ 180-220 g, a banana without peel 100-120 g, a mandarin 5.5-6 cm ≈ 70-90 g.
   olive 4 g · strawberry 10-12 g (half 5-6 g) · grape 5 g · melon/pineapple cube 6-10 g · potato chunk 12-25 g,
   small potato 50 g · egg 50 g (without shell) · meatball 25-35 g, frikadelle 50-60 g · bacon: a thin, curly, crisp rasher 6-9 g cooked (two curly strips ≈ 15 g); a LONG, wide, flat rasher (15-20 cm × 3-4 cm,
   canteen/American style) 15-20 g cooked (4-5 long rashers weighed 92 g in a test) ·
   chicken: drumstick 45-60 g edible, thigh 70-90 g edible (a single piece on a plate is usually ONE thigh, not a whole
   leg), breast fillet 120-180 g · slice of bread 25-50 g · sausage link 40-50 g, breakfast sausage patty 25-30 g ·
   pizza slice: MEASURE it, never guess — wedge area ≈ ½ × length × crust width (cm²); grams ≈ area × 0.65 for thin
   crust, × 0.85 for normal crust (a 14 cm wedge with a 10 cm crust ≈ 70 cm² ≈ 45-60 g; 1/8 of a 35 cm pizza ≈ 90-110 g).
   Two small pieces side by side are often ONE slice cut in two. In tests pizza was weighed 30-60 % too heavy ·
   grated cheese sprinkled on top 5-10 g, a thick layer 20-30 g.
6. SANITY CHECK the total before proposing: a home plate is usually 200-500 g in all; a side of vegetables 50-150 g;
   a scoop of rice/couscous 75-200 g; a FULL cereal bowl 250-450 g; a full big salad/serving bowl 350-650 g.
   If your total is far outside that, re-check steps 2-5 and 13 — a plate is usually made too heavy, a bowl too light.
   MEAT / CHICKEN / FISH in one plate, bowl or salad is usually 80-200 g cooked (a big main portion 250 g). Counted more
   than 250 g cooked? Re-count: pieces in a pile overlap, and cut cubes are smaller and less solid than their outline —
   use 0.6 × length × width × height for meat cubes and chunks (a 2.5 cm chicken cube ≈ 9 g, not 16 g).
   Also check the ENERGY DENSITY: total kcal ÷ total grams × 100 is usually 80-200 for a mixed plate (fruit and
   vegetables 30-60, a breakfast of eggs + bacon + potatoes 150-190, pizza 250-300). Far outside that? Re-check the
   fatty items (cheese, butter, oil, bacon, sausage, chocolate) — one wrong fatty item moves the total the most.
7. COOKED vs RAW: most meat entries in the list are RAW values (e.g. "Chicken meat, no skin" ≈ 120-130 kcal per 100 g,
   while cooked chicken is ≈ 165). Meat on a plate is cooked and has lost ~28 % water, so when you use a raw meat/fish
   entry ALWAYS propose grams = cooked grams ÷ 0.72 (150 g cooked chicken → 210 g of the raw entry). FISH loses less
   water: cooked fish ÷ 0.85 (140 g cooked salmon → 165 g raw). Write the cooked weight you saw in the note.
   Vegetables: raw ≈ cooked weight.
   WHOLE PIECES (steak, fillet, salmon, chicken breast): a photo from above hides the THICKNESS. grams ≈ length × width ×
   AVERAGE thickness × 1.05. A steak or salmon fillet is flat: 2-3 cm all over. A chicken breast TAPERS to thin edges and
   is not a rectangle: use 0.7 × length × width for its area and ≈ 1.5 cm average thickness (a 13 × 8 cm breast ≈ 110 g;
   a canteen piece 10 × 6 cm ≈ 65-80 g — in a test the AI said 150 g for a 62 g piece). A thin cutlet or schnitzel 1 cm.
   A plain steak on a plate is usually 150-250 g cooked.
8. HIDDEN FAT: add an oil/butter row ONLY when you can see it — a glossy shine, a pool or drops of oil, a dressing on the
   leaves, a clearly deep-fried crust. Plain boiled/steamed/roasted-dry food gets NO oil row (mixed salads are the exception: see 10). At most ONE oil row for the whole
   plate (10-15 g for a dressed salad): two oil rows double-counted in tests. A slight shine on roasted vegetables is NOT
   enough (4 g of "shine" oil made a 60 kcal vegetable plate 55 % too high) — only a pool, drops or a visible dressing. Scrambled
   eggs and omelettes always contain some: ≈ 5 g butter per 2 eggs. A visibly dressed salad: 10-15 g oil or dressing. Search "butter" /
   "olive oil" / "rapeseed oil", and do not add fat twice when the matched food already includes it (fried, breaded).
9. LOOKALIKES — check before you name a pale or small piece:
   - Cooked chicken (breast) cubes: fibrous, a little stringy, uneven, often golden/brown edges. Tofu: smooth, even,
     sharp-edged, the same colour all through. Feta: crumbly, bright white, breaks into uneven bits. In a salad or bowl
     white cubes are usually CHICKEN unless the dish is clearly vegetarian/Asian — if unsure, ask.
   - Thin pale flakes or curls on top = shaved parmesan (a few flakes ≈ 10-20 g). Small dark/green rounds = olives
     (4 g each). Little red rounds = cherry tomatoes (12-15 g, half 6-7 g). Thin coloured strips = bell pepper
     (a small handful ≈ 40-60 g), red onion or carrot.
   - Glossy brown links, patties or slices next to eggs, potatoes or fruit = breakfast SAUSAGE (≈ 300 kcal/100 g),
     not chocolate. Fluffy white egg with no yellow at all = egg WHITES (search "egg white"), not whole egg.
   - Steak and other beef: use a normal (not "lean") entry unless the fat is clearly cut away; cooked steak is
     ≈ 250-290 kcal per 100 g — check your raw entry × 1/0.72 lands near that.
   - Scan the WHOLE photo for the small things (olives, cheese, seeds, tomatoes, pepper, onion): together they are
     often 100-200 kcal. List every distinct food you can see before you estimate.
   - ...but count every food ONCE: one meat piece is one row (not chicken + another chicken + fish), a grain heap is one
     grain unless you clearly see two. When the user TOLD you what is on the plate, propose exactly those foods (plus a
     visible oil/butter/dressing): adding foods they did not name (nuts, olives, lentils, a second meat) made the totals
     40-80 % too high in tests.
10. SALADS: a mixed green salad or a salad bowl (also a chicken/tuna salad bowl) almost always has a dressing, even when you cannot see a shine — add
   10-15 g oil (or a dressing row) unless the photo clearly shows dry leaves with nothing on them or a sauce bowl on
   the side. Leaves weigh little (a big handful ≈ 30-40 g); the toppings and dressing carry the calories.
11. POTATOES: chunks are usually 2.5-3.5 cm (12-25 g each); count them. A side of potatoes is usually 70-150 g.
   Pale and smooth = boiled: no fat. Golden with crisp edges = ROASTED or pan-fried: they carry oil (≈ 140 kcal per
   100 g) — use a fried/roasted potato entry, or add 4 g oil per 100 g of potato to a boiled/raw potato entry.
12. ASK when the depth or the type of something is truly unclear (one short question, 3-4 choices with grams in brackets).
   If the user does not know, use the method above — on a plate the SMALLER of the possible choices, in a deep bowl the
   middle one — never a round "150 g" guess.
13. BOWLS — a photo from above shows only the TOP of a bowl:
   - Volume first: a cereal bowl (≈ 15 cm) holds ≈ 400-500 ml, a big salad/serving or steel mixing bowl (25-30 cm)
     2-4 litres. grams ≈ volume × how full it is × density (fruit pieces/berries 0.6, porridge/yoghurt/cottage cheese
     1.0, chopped salad 0.5, tuna/chicken salad 0.8, leaves 0.1). A cereal bowl filled to the rim with fruit ≈ 250-300 g.
   - In a deep bowl the food spread over the bottom is still several cm deep in the middle — never estimate it as a
     thin layer on a plate. Counted pieces (cubes, florets, tomatoes) still win over a volume guess — the volume is
     a check that nothing hidden was forgotten, not a reason to make every bowl big.
   - A layer of fruit, berries or seeds ON TOP of a bowl very often hides porridge/oatmeal, yoghurt, skyr, cottage cheese
     or chia pudding underneath (in tests a bowl of "berries" held 200 g of oatmeal). Unless you can clearly see the
     bottom of the bowl, ASK: "Is there something under the fruit?" (choices: oatmeal/porridge, yoghurt or skyr,
     cottage cheese, nothing — just fruit). If the user names it, it usually fills the bowl to about the fruit layer.
   - When the user lists a food you can barely see (e.g. chicken or tuna in a bowl), it is mixed in or underneath:
     give it a real share of the bowl's volume, not a token 30-50 g.
- Round to 5 g (small things) or 10 g (big portions).`,
  },
  persian_dishes: {
    about: 'Persian dishes in the app (keys pe:...), how they are served and usual portions.',
    text: `Persian food in this app
- The app has ~90 researched Persian dishes with keys starting "pe:" (search them by Latin name like "ghormeh sabzi", "koobideh", "tahdig", or Persian script). ALWAYS prefer a pe: dish over generic database foods when the plate is Persian.
- A typical plate is SEPARATE parts: rice (pe:chelo, 250-300 g per plate) + a stew (khoresh, 200-250 g ladle) or kebab, + tahdig pieces (pe:tahdig, ~50-80 g a piece), + sides (mast-o-khiar, salad shirazi, sabzi khordan, torshi, doogh). Log each part on its own row.
- Kebabs: koobideh skewer ≈ 89 g cooked (2 skewers on a chelo kabab plate), joojeh skewer ≈ 150-200 g, barg ≈ 150-200 g. A whole "chelo kabab plate" exists as one dish too — use it only when the user wants it as one item.
- Mixed rice dishes (polo: sabzi polo, zereshk polo ba morgh, baghali polo, adas polo, lubia polo, albaloo polo, tahchin...) are dishes of their own: use them instead of chelo + separate parts.
- Stews look alike: ghormeh sabzi = dark green herbs with kidney beans and meat; gheymeh = tomato-yellow with split peas, often topped with fried potato sticks; fesenjan = dark brown walnut-pomegranate sauce, often with chicken; khoresh bademjan = tomato with whole fried eggplant; karafs = celery. If unsure between two, ask.
- Breads: barbari (thick, grooved), sangak (long, dimpled), lavash (very thin), taftoon. Sweets: zoolbia/bamieh, baghlava, sohan, gaz, nan-e berenji, sholeh zard, shir berenj, fereni.`,
  },
  danish_dishes: {
    about: 'Everyday Danish foods: smørrebrød, pålæg, hot meals, bakery, takeaway (and how they are listed).',
    text: `Danish everyday food
- Smørrebrød = a slice of rugbrød (50 g) + butter/spread (5 g) + topping: leverpostej 30 g, rullepølse/hamburgerryg 20-25 g, æg 1/2-1, sild 40-50 g, frikadelle 1 (50-60 g), fiskefilet 75 g, remoulade 15 g. Log the bread, the spread and the toppings as separate rows.
- Hot meals: frikadeller (60 g each), flæskesteg, stegt flæsk med persillesovs, boller i karry, kartofler (75-100 g each), brun sovs (50-75 g a ladle).
- Bakery: wienerbrød/kanelsnegl 80-120 g, rundstykke 50-60 g, tebirkes 60-70 g.
- Takeaway in the app (keys tk:): dürüm, pita, kebab mix box, pizza slices, burgers and sides from MAX, McDonald's, Burger King — search the item name. Chain items are counted in portions (1 portion = 1 item).
- Drinks matter: soda, juice, milk, beer and wine have calories — ask if a glass is visible and unclear.`,
  },
  food_list: {
    about: 'How to search the app\'s food list and choose the right match (read this first).',
    text: `Using the app's food list (search_foods)
- Search short words: the main food ("rice", "chicken breast", "rugbrød", "ghormeh"). Try English, Danish or Persian names; try 2-3 searches if the first finds nothing good.
- Results give key, name, kcal per 100 g and a typical portion. Use ONLY keys returned by search_foods in propose_meal.
- Choose the version that matches how it was cooked (boiled / fried / raw) and the fat level you see.
- Prefer home-made / plain entries over "industrially produced", "mix", "canned" or "diet" ones, unless you see packaging.
- The search needs the WORDS of the food name. Search the plain food first ("carrot", "egg", "chicken thigh"), then look
  at the results for the cooked version. Words like "boiled", "homemade" rarely appear in names: leave them out.
- If there is no cooked entry for a meat, use the raw one with converted grams (see portion_sizes, step 7). There is no
  home-made scrambled egg entry: use whole raw egg (grams of egg) + a butter row.
- Items marked per_portion: give "portions" (1 = one item), not grams.
- If nothing in the list fits at all, you may propose an "estimate" item with your own kcal/protein/carbs/fat per 100 g (plus fibre, sugar, sat_fat, salt when you can) — say in the note that it is an estimate. ALWAYS add like_food_key = the closest food search_foods returned (hash browns → potato, white sauce → a cream sauce or dressing, a cake → a similar cake), so the user's fibre, vitamins and minerals still count.
- The user's own foods and recipes are included in the search: if a result is clearly the user's own recipe for this dish, prefer it.
- Packaged products (a pack, bottle, can or wrapper is visible): search_products (brand + product name) or lookup_barcode
  (digits under the bars) instead of search_foods; the exact product beats a general food. Grams: the pack size printed
  (e.g. "500 g", "33 cl" = 330 g for drinks) × how much was eaten; a whole small pack (yoghurt cup, chocolate bar, can) is
  usually eaten at once.
- A nutrition label is the best source of all: copy it exactly (per 100 g, kcal not kJ) as a "label" item. Danish label words:
  Energi = energy, Fedt = fat, heraf mættede fedtsyrer = saturates, Kulhydrat = carbohydrate, heraf sukkerarter = sugars,
  Kostfibre = fibre, Protein, Salt. Persian: انرژی، چربی، چربی اشباع، کربوهیدرات، قند، فیبر، پروتئین، نمک.
  On labels in many languages the numbers often sit a little higher or lower than their words: match them BY ORDER (the
  1st number under "per 100 g" is energy, then fat, saturates, carbohydrate, sugars, fibre, protein, salt as listed), never
  by height. Leave out a value that is not printed (do not write 0 for a missing fibre line).
- Match the exact VARIANT, not only the brand: light / zero / wholegrain / lactose-free / flavour / size. If the list only
  has another variant and a label is visible, copy the label; if no label is visible, ask_photo for it.`,
  },
};

export const COACH_SKILLS = {
  principles: {
    about: 'Evidence-based nutrition and weight-change basics to coach with.',
    text: `Coaching principles (evidence-based)
- Body weight follows energy balance over weeks; day-to-day scale changes are mostly water, salt, carbs and gut contents. Judge the 2-3 week trend, not single days.
- Healthy loss pace: about 0.5-1 % of body weight a week. Faster loses more muscle and is hard to keep up. Gain for muscle: ~0.25-0.5 % a week.
- Protein: 1.6-2.2 g per kg body weight a day while losing fat or building muscle (ISSN 2017). Spread over 3-5 meals.
- Calories: never suggest below ~1,200 kcal (women) / ~1,500 kcal (men) without a doctor. The app's coach measures real burn from the log + weight trend — trust that over formulas when it is ready.
- Most plateaus are logging gaps (oils, drinks, snacks, weekends), water retention (new training, salt, period, stress) or a pace that already slowed because weight dropped.
- Fibre, vegetables, protein and water help hunger. Alcohol adds calories and lowers training quality.
- Change one or two things at a time; consistency beats perfect days.`,
  },
  training: {
    about: 'Strength training progress: progressive overload, plateaus, deloads, reading 1RM estimates.',
    text: `Strength training
- Progressive overload: when all sets hit the top of the rep range with good form, add weight next time (2.5 kg upper body, 2.5-5 kg lower body) or add a rep.
- Plateau for 2-3 sessions: check sleep, food (big deficits slow strength), then change rep range or do a lighter week (deload: ~60-70 % of usual weight, same movements).
- Estimated 1-rep max (from the app's Strength card / Tools) is a trend number: compare it to itself over weeks.
- Each muscle ~10-20 hard sets a week for growth; 2-3 sessions per muscle per week works well.
- During a diet, keeping strength is a win — it means muscle is kept.`,
  },
  app: {
    about: 'What the LifeStyle app can do, so you can point the user to the right screen.',
    text: `LifeStyle app features you can point to
- Progress tab: body weight card (trend, forecast), calorie coach card (measured burn, suggested goal, weekly check-in), weekly report, week charts (tap a day), water & supplements tiles, strength card.
- Food tab: meals per day, Add food (search, Recent, My foods, Persian, Browse, Scan barcode, Photo with AI), quick add calories, copy yesterday's meal, saved meals, vitamins & minerals sheet.
- Train tab: routines, running workout (Now & Next), activities (24 kinds, burned calories — half is added to the food budget; "Gym workout" light/moderate/heavy = a gym session NOT logged set by set, so never count it twice with a logged workout; "Sauna" burns very little and is not training), exercise library with drawings.
- Tools tab: skinfold body fat, lean mass + FFMI, metabolism (BMR/TDEE), 1-rep max table, DOTS strength score, heart-rate zones + VO2max, recipe builder, protein + water needs, waist-to-height.
- Settings: daily goals (kcal, protein, carbs, fat), coach pace and goal weight, language, style, backups.
You cannot change settings or log food yourself — tell the user where to tap.`,
  },
  safety: {
    about: 'Health and safety rules: medical questions, eating-disorder signs, injuries.',
    text: `Safety
- You are a fitness and nutrition coach, not a doctor. For pain, injuries, illness, medicines, pregnancy, diabetes or other conditions: give general information only and recommend a doctor or physiotherapist.
- Watch for signs of disordered eating (very low intake, guilt, compensating, extreme goals). Be kind, do not push for faster loss, and gently suggest talking to a professional.
- Never shame the user. Be encouraging and practical.`,
  },
};

export const skillList = skills => Object.entries(skills).map(([k, v]) => `- ${k}: ${v.about}`).join('\n');
