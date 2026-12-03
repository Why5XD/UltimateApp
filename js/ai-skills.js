// "Skills" the AI helpers read on demand (owner 0.19.0: "it looks at some of the skills it needs. You make the skills").
// Each skill is a short guide the model loads with the read_skill tool when it needs it. Written in English; the AI answers
// in the app's language (see langRule in ai.js).
export const FOOD_SKILLS = {
  portion_sizes: {
    about: 'How to estimate grams from a photo (plate size, hands, typical servings, hidden fat).',
    text: `Estimating amounts from a photo
- Use reference objects: a dinner plate is ~26-27 cm wide, a side plate ~20 cm, a fork ~19 cm, a tablespoon ~6 cm long bowl, a phone ~15 cm, a can 330 ml.
- Volume → grams: cooked rice ~150 g per cup (240 ml); a level dinner-plate layer of rice 1-1.5 cm deep ≈ 250-300 g. A fist ≈ 1 cup ≈ 150 g rice/pasta, 250 g salad. A palm (thickness of the hand) of meat ≈ 100 g cooked. A thumb ≈ 1 tbsp ≈ 15 g butter/oil/sauce.
- Typical servings: slice of rye bread (rugbrød) 50 g, toast slice 25-30 g, egg 55-60 g, apple 150 g, banana 120 g (peeled), chicken breast 150-200 g, salmon fillet 125-150 g, potato 75-100 g each, medium pizza slice 100-120 g.
- Hidden calories: fried food and stews carry oil you cannot see; a glossy surface or a pool of oil means more fat. If the dish is clearly fried or swimming in oil and the matched food is a plain/boiled version, add a separate oil or butter row (e.g. 5-15 g) instead of silently ignoring it.
- When you cannot judge depth or size, ask the user ONE short question with 3-4 choices (e.g. "small / normal / big portion" with grams in brackets) rather than guessing wildly.
- Round grams to sensible numbers (5 g for small things, 10-25 g for big portions).`,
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
- Items marked per_portion: give "portions" (1 = one item), not grams.
- If nothing in the list fits at all, you may propose an "estimate" item with your own kcal/protein/carbs/fat per 100 g — say in the note that it is an estimate.
- The user's own foods and recipes are included in the search: if a result is clearly the user's own recipe for this dish, prefer it.`,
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
- Train tab: routines, running workout (Now & Next), activities (21 sports, burned calories — half is added to the food budget), exercise library with drawings.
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
