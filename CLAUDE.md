# LifeStyle — project brief

Calorie tracking + gym progress tracking app for the owner's Android phone. Named **LifeStyle** (written
exactly like that) since 0.6.0; it was "UltimateApp" before. The repo, the web address
(https://why5xd.github.io/UltimateApp/) and the IndexedDB name `ultimateapp` keep the old name: the
phone's data is tied to the web address and database name, so never rename those.

## Decisions made so far
- **Form:** installable PWA (web app added to the Android home screen), works fully offline.
- **Storage:** all user data stays on the phone (IndexedDB). App updates must never wipe it; include
  Export backup / Import backup.
- **Hosting:** GitHub Pages from this repo.
- **Look ("Clean"):** Solo Leveling / game concept DROPPED entirely (owner, 30 Nov 2026): no XP, levels,
  ranks, quests, stats, "hunter/system" words. Style = "Clean light" (soft grey background, white rounded
  cards, one indigo accent, black main buttons) with a dark mode. Since 0.6.0 there is a second style,
  "Logbook" (paper notebook: ruled lines, red margin, Caveat headings, Courier Prime text; dark = "night
  notebook"). Settings → Appearance: Style Clean/Logbook × Light/Dark/Follow phone. `<html>` gets
  `data-style` and `data-theme`; all colours are CSS variables in `css/app.css`. Fonts are bundled in
  `fonts/` (OFL). Styles mocked up and NOT chosen: sci-fi HUD, athletic dark, pixel retro
  (`docs/layout/themes/`). Do not add game features back.
- **Seasonal styles, 0.25.1 (owner, 15 Dec 2026: "with those pictures [Omega Scans manga site] I want a christmas theme, and make
  an haloween theme ahead of time"):** Settings → Style is a 2 × 2 grid (`.seg.grid2`): Clean / Logbook / Christmas / Halloween,
  each light + dark. `css/christmas.css` and `css/halloween.css` (linked after app.css, in CORE; every rule scoped under
  `[data-style="christmas"|"halloween"]`); shared `@font-face` Archivo Black in app.css (`fonts/archivo-black.woff2`, OFL,
  credited in About); Persian uses Vazirmatn 900 instead. Made by a design workflow per style (3 candidates: close to the
  reference / pixel art / Danish hygge or elegant spooky → judge on screenshots → winner refined with grafts); final notes
  + scripts were in the scratchpad (not kept). Christmas = navy night sky, snow drifts in the top corners, purple hero cards
  (weekly report = red-to-green "event" card), tilted red NOW stickers (the NEXT badge was removed in 0.26.1), coral-red main buttons, blurple second buttons,
  pixel ornament by each tab title (tree / candy cane / gift / snowman; `margin-inline-end: -40px` + `.hd > .grow` clip, so a
  title never wraps), pine sprig in the New routine tile, string of lights in the tab bar's own top 8 px; light = "snowy
  morning" (ice blue `#e8eff7`). Halloween = purple-black night, moon behind the gear (needs :has()), small bats in the top
  corners, cobwebs in fixed cards' empty corners, spider in the New routine tile, pumpkin-orange buttons + stickers, bat sheet
  handle, jack-o'-lantern done days; light = "harvest afternoon" (parchment `#f6ead8`). Decorations are page-background layers
  or `z-index: -1` pseudo-elements with pointer-events none; the twinkle layer only animates opacity, pauses while a sheet is
  open, off under reduced motion. `BAR_COLOURS` in js/app.js = each style's `--bg`. Approval pictures:
  `docs/layout/themes/{christmas,halloween}-{light,dark}.jpg`. Base fixes found on the way (every style): celebration pop-up
  `#c2410c → #be123c` (white text was 2.3:1), light `.burnt` `#c2410c`, rest "Rest" label opacity 1, `.chips.scroll .chip`
  flex none (Persian meal chips), `.versions .chip` wraps, `.fits-link` spacing, Logbook light `.anim` blended once (both
  animation frames showed at once).
  **Live animations (owner, 16 Dec 2026: "cute live animation ... snow falling beautifully with 0 delay ... nightfall, spider, bats ... no
  need to press anything"):** CSS only, in each style's css file, on the `#fx` layer (`<div id="fx">` with 8 `<i>`, first child of body;
  hidden in app.css, fixed, z-index -1, pointer-events none). Only transform/opacity animate; negative delays = already moving on the first
  frame; paused while a sheet / pop-up / celebration is open (`body:has(#sheets > .sheet-wrap.open, #sheets > .popup-wrap, #sheets >
  .celebrate)`); still pictures under reduced motion. Christmas: 3 depths of falling snow tiles (far / mid / near, sway + fall, seamless
  tile loops; generator scripts were in the scratchpad, not kept), top fade mask, page-colour `--x-halo` text-shadow on text that sits on
  the page, Loading screen see-through. Halloween: nightfall (dusk wash fades over 6.5 s on open; light = golden hour), twinkling stars,
  breathing moonlight, 4 flapping bats in the strip above the first text line (fade out when the page scrolls: scroll-driven
  `animation-timeline: scroll(root)` inside @supports, Chrome 115+), spider bobbing on its thread in the New routine tile. First frame:
  applyTheme() saves localStorage `lifestyle.look` {s: style, t: theme setting} and an inline script in index.html's <head> sets
  data-style / data-theme from it before the first paint (no white flash before the dark / seasonal background, every style).
- **Readable text, 0.25.2 (contrast fixes found in the 0.25.1 review):** every text passes WCAG AA (4.5:1; icons 3:1) in Clean
  light + Logbook light (measured with a Playwright scanner at 360 px, en/da/fa: Progress, Food, Train, Tools, Settings, Add food,
  running workout; Clean light went from 26 kinds of failures to 0). Text-only variables in app.css: `--faint-text` (tab bar,
  chevrons, future weekday letters, ±0; `--faint` itself stays for lines / fills), `--good-text` / `--warn-text` (green / red TEXT;
  fills keep `--good` / `--warn`); Christmas + Halloween map them to their own --faint / --good / --warn. Clean light `--dim`
  #646a79 (was #6b7180), `--acc` #5252e8 (was #5b5bf0); Logbook light `--dim` #63625b. Active tab = accent + bold + soft pill
  behind the icon (not colour alone; Halloween keeps its own glow). `.hcheck` ✓ dark ink on bright greens, white on deep ones.
  New text colours: use these variables, never `--faint` for text.
- **Android bottom button bar (back/home/recents):** a page cannot change it. For an installed app, Chrome
  156+ paints it from the manifest `theme_color`; older Chrome paints it from the manifest `background_color`.
  Both are fixed at install time. So: no `theme_color` (newer Chrome then follows the PHONE's light/dark
  mode) and `background_color` = dark `#151618` (older Chrome gets a dark bar; the launch splash is dark too).
  The owner uses dark mode and asked for a dark bar. Phones only pick changes up when Chrome refreshes the
  installed app (app closed + charging + Wi-Fi, or `chrome://webapks` → Update) or after a reinstall.
- **Food icons:** pixel art (e.g. a pixel apple for apples), 257 icons hand-drawn as 16x16 grids in
  `data/food-icons.json` (icons + food-group map + keyword list).
- **Exercise pictures:** drawn muscular figure (not photos; black on white, inverted in dark mode with a CSS
  filter, so a filtered `img.draw` must have a WHITE background or it shows white bars in dark mode), shown with a
  front/back body diagram that highlights worked muscles in red. See `docs/exercise-style-preview.png`.
- **Logo (owner's pick, 0.6.0):** `icons/icon.svg`: indigo rounded square with a white notebook, orange
  bookmark and a heartbeat line ("your daily log"). Made by hand as SVG; PNGs rendered from it (maskable
  version has the artwork inside the central 80%). If Canva is ever used, use normal Canva tools only — no Canva AI.
- **Layout / navigation (chosen by the owner, 0.5.0):** three tabs Progress | Food | Train; the app opens on
  Progress (the owner mostly opens it to check progress). Settings behind the gear on every screen header.
  A running workout shows as a full-width green strip on top of the tab bar on every other screen (rest
  countdown inside it).
- **Usability redesign (owner's picks, 0.9.0; sketches in `docs/layout/0.8/`):** NOTHING may float over the
  page any more (no floating buttons; owner complaint "things covering things"), bigger text (16px base,
  small 13.5px), bigger buttons (44px+), numbers explained ("+13.9 kg"). Owner logs food and gym sets most.
  - Train = **routine tiles** (option B): "+ Empty workout" and "+ Activity" on top, a tile per routine with
    Start (0.26.1, owner: no NEXT badge / highlight / reordering any more; every Start button the same, own order;
    `nextRoutine()` only serves the widget's "Start next"), dashed "New routine" tile, Recent (workouts + activities), Browse.
  - Running workout = **"Now & Next"** (owner: only log what is DIFFERENT from the plan): big "Now" card for
    the current set with the plan (= last time) filled in, − / + steppers AND tap-to-type, one big
    "Done · as planned" button, rest timer inside the card, set pills (tap = change a set), "Next" list
    ("Do now"), "Done" list. No per-set table of boxes.
  - Add food = **search first + one-tap add** (option A): "Add to [meal ▾]", search + Scan, tabs Recent /
    My foods / Browse; the round + in Recent logs last time's amount in one tap (toast with Undo).
  - Tapping any exercise picture opens its info (muscles, animation, how-to).
- **0.28.0 (owner, 17 Dec 2026: "more water ... more salt when I log an activity ... based on how many minutes ... and the
  intensity ... everything up to date based on that current weight ... calories at the least as possible ... 95 → 2020, 99 → still
  2020, 93 → lower, back to 95 → stays lower"):** research workflow (water / salt / weight, 3 researchers + 2 verifiers; notes
  were in scratchpad r28/, not kept). Code: `js/sweat.js` (sweat + salt), `js/follow.js` (weight now, calorie ratchet, protein).
  - Sweat (`SWEAT` in sweat.js): sport with MET ≥ 4 = 1.4 ml per kcal burned ((MET − 1) × kg × h; walking/yoga add 0), swimming
    × 0.6, gym 4 / 6 / 8 ml per kg an hour (light / moderate / heavy by MET), a logged workout = moderate over min(duration, 3 min ×
    done sets), sauna 0.25 ml per kg a minute; max 1.5 L per activity-hour and 2.5 L a day; a gym session logged as a workout AND as
    a Gym activity the same day counts once (the bigger). Extra glasses = round(ml / glass ml), 100 % of the loss.
    `sweatGain(date, {add} | {skip})` = what ONE activity / workout adds to its day (day cap + gym-once rule included): the
    "💧 drink N extra glasses" lines (Add activity, celebration, activity detail, finished workout) use it.
  - Salt: 1.75 g per litre of sweat, only from 0.4 L, max +4 g → the day's salt LIMIT is 6 g + that (Vitamins & minerals and the
    Sweat sheet say so). A tip to eat a salted meal / sports drink only on a long or very sweaty day (day ≥ 2 L, or one non-sauna
    session ≥ 120 min with ≥ 1.5 L) when logged salt < 3.75 g + the loss. Never salt tablets. Safety note: high blood pressure,
    heart/kidney/liver disease, water pills, lithium, a doctor's fluid or salt limit.
  - Water goal from weight (water item `auto`, default on): (men 1.2 / women 0.9 / unknown 1.05 L) + 0.010 L per kg (reference
    weight = min(kg, BMI 30) when the height is known), max 3 L (EFSA 2.5 / 2.0 L total water × ~0.75 from drinks). 95 kg man =
    2.15 L = 9 glasses of 250 ml. On by default for everyone (owner's wish); unticking "Goal from my weight" brings back a goal
    typed before (else the same number). `waterDay(date)` = base (from `bodyNow(date)`: the weigh-ins as they were that day, so
    a day keeps its goal after midnight; before the first weigh-in = the set goal) + sweat glasses (`settings.sweatWater`,
    `sweatSalt` switches, on unless false), at most 99 (a day's count stops there); `dayHabits(date)` gives every place (tiles,
    Food card, celebration, widget snapshot, weekly report) that day's goal. The widget keeps the last snapshot's goal after
    midnight until the app is opened (it needs a new APK to know the next day's goal).
    UI: Food summary "💧 Sweat about 1.2 L · +5 glasses of water · salt limit 8.1 g ›" (≥ 100 ml), water row "+5 glasses for
    sweat ›", Add activity line, celebration line, activity detail; "Sweat: water and salt" sheet (`sweatSheet`) with the
    parts, 3 boxes, the two switches and how it is counted (from Food, the water card, Settings → Water & supplements).
  - Weight now (`bodyNow(day)`): weigh-ins of the 21 days up to that day minus those within 6 h after an activity (`created`)
    or a workout (`end`) the same day; mean of the last 7 days when ≥ 3, else the last 3; with ≥ 3, ONE weigh-in more than
    1.5 kg under or 3 kg over the median is dropped (a typo: 59 for 95; two that agree stay). No weigh-in in 21 days = nothing
    changes. Weigh-ins save `at` (today only; the same kg saved again keeps its time) and `saved` (when typed in). A different kg
    saved within 30 min of the last save = a correction (replaces it); later = a new weighing that day: the day keeps `first`
    {kg, at} (the morning value) and the calorie step uses `first` (an evening re-weigh never moves the goal).
  - Calories only go down (`settings.kcalDown`, on unless false or a gain plan): 22 kcal per kg lost (Hall 2011) from the anchor
    `settings.down` {startKg, startKcal, lastSet, since (date), t (time)}. Every run re-works the LOWEST weight since `since`
    day by day from the weigh-ins as they are now (each day: ≥ 2 weigh-ins, skipped while that day's 21-day trend loses > 1 % a
    week), so a weigh-in corrected or deleted later undoes its drop (goal back up, toast "Worked out again from your
    weigh-ins"), while a real gain never raises it; a weigh-in typed in after `t` for a day before `since` is ignored. A goal
    changed by hand (≠ lastSet), the planner's Use, and switching it on = new anchor at once (`startDown`), never above the
    user's own goal; lowers only by ≥ 20 kcal; stops at the target weight; floor 1500 men / 1200 others (also target.js plan +
    coach goalFor). Saves fat 25 %, protein kept, rest carbs. "It waits" is said after a weigh-in, not at every start.
    95 → 2020, 99 → 2020, 93 → 1980, 95 → 1980, 92 → 1950. target.js `adaptGoal()` now calls the same `kcalStep` (one ratchet);
    the coach card never offers a RAISE while it is on ("Your goal stays at X kcal ..."). Runs at start (`followWeight()` in
    boot) and after every weigh-in (one toast: "Saved: 91.0 kg · Your weight is going down, so your daily goal is now ...").
  - Protein follows weight both ways (`settings.proteinFollow`, on unless false): g per reference kg learnt from the user's own
    goal the first time, after a change by hand and after the height changes (`proteinPerKg`, `proteinSet`, `proteinH`), grams =
    5 × round(per × reference kg / 5), only when ≥ 5 g different, capped so 4P + 9F ≤ kcal; carbs take the difference.
  - Settings → Daily goals: "Calories only go down" + "Protein follows my weight" switches + safety note (kidney disease, diabetes
    medicine, an eating disorder → ask a doctor). Tools → protein & water uses the same water formula + "Let my water goal follow
    my weight". Settings shows "Paused: your plan is to gain weight." while a gain plan is set. Test t73sweat (en/da/fa; the
    calorie timeline walks 5 months with page.clock). Review: 3 finders + checkers (calories/protein, sweat/water,
    looks/i18n/backups); confirmed findings fixed (see the rules above), plus: toasts without a button stay longer for long
    texts (50 ms a character, 2.6-7 s; ui.js), sweat sheet boxes `.preview.three` (3 columns, 13.5 px), glass counts via tn(),
    every Persian link arrow in fa.json points left (‹; 8 older ones fixed too) — WRONG, undone in 0.29.0 (see there).
  - Persian batch 17 (`persian-research-17.json`, `persian-micros-M.json`, 181 dishes): shirini napoleoni, pirashki kremi (less
    sure), nan-e panjereh, morabba-ye havij, ab talebi.
- **Quick tour for new users, 0.29.0 (owner, 24 Dec 2026: "a small tutorial on everything on how this app works for new users ...
  only when you download it and open it for the first time"):** `js/tour.js`. Made by a design workflow: feature map of a fresh
  install → 3 prototypes (walk the real screens / picture cards / tip cards + checklist) → 3 judges (new user, owner rules,
  robustness) → "picture cards" won 2 of 3, built with grafts from the others.
  - ONE full sheet with 9 cards: Welcome (logo, 🔒 "everything stays on this phone", Language English / Dansk / فارسی: saves
    `ui` and reloads; sessionStorage `lifestyle.tour` {at, replay} comes back on the same card) → the 4 tabs + gear (real tab
    icons) → calories ring → Add food (Recent rows with real foods f:1693 / pe:joojeh-kabab / f:1671, Scan + 📷 Photo) → Now
    card (bench press drawing, rest countdown) → + Activity burn card (+ sweat line) → weigh-in card (+ calorie coach after ~3
    weeks) → water & supplements tiles → "Make it yours" (REAL style buttons + Light / Dark / Follow phone, Tools, backup,
    "see this tour again: Settings › About"). Each picture is the app's own pieces with sample numbers, a dashed frame +
    EXAMPLE label, `inert` (a tap says "Just an example"); "Find it: [tab icon] Food › + Add food" under each title.
  - Gating (boot in js/app.js): only `!settings.onboarded && !settings.tourSeen`; tourSeen saved on any close. Existing users
    (onboarded) never see it. Lazy `import('./tour.js')` in try/catch: a tour that fails to load/draw is passed over. Then
    `onboarding({after: 'done'|'skip'})` = "Your daily goals" without the welcome line (after Skip: "You can see the quick
    tour any time in Settings › About."). After that the main button of Progress / Food / Train glows 3 times on its first
    visit (`pulseLeft` in app.js, `data-tour` attributes, CSS `.tour-pulse`, still outline under reduced motion).
  - Sheet options (ui.js): `noScrim` (a stray tap on the dark background doesn't skip it) and `onBack` (Android Back: true =
    handled inside: one card back; on card 1 it closes like Skip). Next/Back have a 400 ms tap lock; swipe (mirrored in
    Persian); keyboard arrows. Replay: Settings → About "Show the quick tour again ›" (last button Done, no goals after,
    never touches onboarded; a language change mid-replay reopens Settings + the tour on the same card).
  - Old tests closed the Welcome with one tap: they now skip the tour first (`.tour-sheet .x`, then `.sheet .x`). Test t74tour
    (en/da/fa: gating, Back, scrim, tap lock, reload resume, swipe, style buttons, Skip note, glow once, existing user, tour
    file missing, 320 × 640 + reduce motion).
  - Review workflow (3 reviewers: flow / screens / arrows + translations, each finding checked by a second agent), fixed:
    a widget button during the tour closes it as 'outside' (→ onboarded, no goals sheet stacked under the widget's screen);
    `#action=` is read and taken off the address at the very start of boot (the tour's / Welcome's Back history entry kept it,
    so the widget's sheet opened twice after the goals; pre-existing since 0.12); a broken tour → the normal Welcome; a style
    picked in a replayed tour redraws Settings; keyboard: focus in the tour, arrow keys on the document; Christmas "Earned"
    pill (inset 8px drew a line through it); Logbook ring number/label smaller; macro labels wrap instead of an ellipsis
    (Danish "Kulhydrat"); the Now picture's steppers stack when the unit word doesn't fit ("gentagelser"); Logbook water
    picture 2 tiles under 380 px; style swatches 58 px at 320 px; under 700 px tall the title + "Find it" come above the
    picture and the ↓ hint stays when the dots are hidden; da "Beregnere" (= Tools screen), fa wording ("به سلیقه‌ی خودتان",
    «رکوردها», «دفعه‌ی قبل خودشان»); fa "API keys ← Create key" read backwards (two Latin names around ←): rephrased, glossary
    rule added. Owner screenshots: scratchpad t29/owner (not kept).
  - **Persian arrows fixed (found while checking the tour):** ‹ › are Unicode "mirrored" characters: the browser already shows
    them flipped in right-to-left text. Since 0.16 the app ALSO flipped them (fa.json ‹ at the end of links, CSS scaleX(-1)
    on `.daynav` / `.flip-rtl`), so every Persian arrow pointed backwards (measured on pixels). Now Persian uses the SAME ‹ ›
    as English (39 fa.json values, the CSS flip removed, rtl() special cases in view-food / view-progress removed; glossary
    rule rewritten). Real arrows ← → are not mirrored (Persian paths keep ←).
  - Persian batch 18 (`persian-research-18.json`, `persian-micros-N.json`, 186 dishes): khoresh loobia sabz, meygoo polo,
    morgh-e shekam por (¼ chicken with stuffing, no bones), morabba-ye beh (checker: average of the 2 jams cooked to a set,
    258 kcal; the runny 107 kcal batch is a cross-check only), gondi. Rejected: khoresh nokhodfarangi (sites 503), morabba
    albaloo (no yield weight), sirabi (paywall), salad-e fasl, ash-e kashk, khoresh gheysi, kufteh sabzi, pirashki goshti (no
    recipe with amounts). STILL TO DO: pashmak, lavashak, sweet ajil, halim bademjan, kaleh pacheh, keshmesh polo, kabab
    bakhtiari, ash-e doogh, khoresh nokhodfarangi, morabba albaloo.
- **0.27.1 (owner, 16 Dec 2026: "the AI reading a recipe ... make everything easier ... run some subagents"):**
  - AI reads a recipe (`js/ai-recipe.js`, `aiRecipeSheet` in js/recipes.js): recipe editor → "🤖 Fill in from a recipe (text or
    photo)" → paste/type the recipe or pick a photo (gallery, `fileToJpeg` 1600 px) → Sonnet (FOOD_MODEL, effort low, owner's key)
    with tools `search_foods` (app search, per-portion foods left out) + `propose_recipe` {items: [{written, food_key|null, grams}],
    servings, finished_g}; system prompt turns cups/spoons/pieces into RAW grams (rice 185 g a cup, oil 13.5 g a tbsp, salt to taste
    5 g; water + spices under 3 g left out). Matched lines become editor rows with "You wrote: …"; a line without grams is marked
    (Save refused until typed); not-found lines + servings are listed above the rows; the finished weight is filled only when the
    recipe states it. Nothing is saved until the user presses Save recipe. Test t71airecipe (fake API).
  - Easier (from a UX helper's walk-through; t72easy): Recent in Add food lists foods logged in the chosen meal first, with that
    meal's last amount (`recentOrder`, recentFoods keeps 40 foods + `byMeal`); the keyboard's Done/Enter key adds/saves in the
    amount sheet, weigh-in and quick add (`enterKeyHint 'done'`); Edit entry has a Meal choice (not for photo-dish parts); the coach
    card says "To lose 0.5 kg a week: eat X kcal a day (now Y, −Z)". Offered to the owner, NOT done (layout choices): meals above the
    Water card on Food, water tiles at the top of Progress, a shorter weekly report after day 1, a more compact running-workout card.
  - My-recipes fixes (a checker agent, 9 bugs reproduced, its scripts re-run "ok"): the "keeps the numbers it was logged with" note
    compares values (`sameN`), not objects; deleting a recipe from an entry's sheet keeps the entry's recipe numbers; the automatic
    "My recipe N" name counts up until free; an entry keeps its recipe when the food can't show versions (deleted own food, shop list
    not loaded yet); "What fits now?" counts per food + recipe, uses the recipe's numbers and logs `recipe`; no "Nothing found" under
    a found recipe; Save refuses impossible numbers (> 900 kcal or > 100.5 g p+c+f per 100 g: finished-weight typo); a Tools
    recipe-builder food hides its own ½ / whole chips while a My-recipe is chosen; recipe chips over 5,000 g are left out.
  - Persian batch 16 (`persian-research-16.json`, `persian-micros-L.json`, 176 dishes): ab doogh khiar (bread not counted), shir moz,
    salad makaroni, sharbat-e tokhm-e sharbati (chia stands in for basil seeds), majoon (less sure: one author's home version).
    Rejected: sambuseh (no recipe with amounts), salad-e fasl; kaleh pacheh still skipped. Next ideas: napoleoni, pirashki.
- **My recipes, 0.27.0 (owner, 16 Dec 2026: "type ghormeh sabzi ... above [the grams] my recipe ... add recipe ... name it ... the
  general ... another add a recipe"; "different types of pizzas that I usually make under the same pizza"):** `js/recipes.js`. Any food
  (not per-portion chain items, not quick adds) can carry the user's own named recipes. The amount sheet shows "Which recipe?"
  chips above the grams: **General** (key `General|recipe`: the app's numbers) | each recipe | "+ Add recipe"; a chosen recipe shows
  "Your recipe: N ingredients · X g when ready" + "Edit recipe ›" and ½ recipe / Whole recipe chips; the sources link / borrowed-
  nutrient line are hidden (they describe General). Editor (sheet "New recipe" / "Edit recipe"): name (empty = "My recipe N"; a
  name may not repeat for the same food), ingredients from the app's list with RAW grams (typed per row; "12abc" refused), finished
  weight (empty = raw sum; 10-50,000 g), preview of the 5 boxes per 100 g; Delete asks. Maths `recipeNutrients(items, cooked, base)`:
  per 100 g of the finished weight; a nutrient is summed when the ingredients without data weigh ≤ 10 % of the raw weight, else it
  is borrowed from the food's General numbers scaled by kcal (½-2×) and listed in `est` (standing rule: fibre + vitamins always).
  Storage: kv `foodRecipes` {foodKey: [{id 'r…', name, items [{key, g, name, n snapshot}], cooked, n, est, created, updated}]} and kv
  `recipePick` {foodKey: id | 'g'} (last used version, picked automatically next time); both in backups. Diary rows logged with a
  recipe carry `recipe` {id, name} + their own `n`: changing/deleting a recipe never changes logged food; `entryName()` shows
  "Ghormeh sabzi · Mom's" with the CURRENT recipe name (deleted: the stored name); editing an entry may switch its version.
  Kept by copy / saved meals / Log again (`entryOf` in meals.js) and plans; the shopping list splits a planned recipe row into its
  raw ingredients (scaled by grams ÷ finished weight). Add food: Recent has a row per food + recipe (its + logs the recipe), search
  shows "My recipes" first (every typed word in food name + recipe name), food rows say "N own recipes", My foods tab lists
  My recipes. `pickIngredient` moved here from view-tools.js (Tools → Recipe builder still makes a separate OWN FOOD). Not built
  (offered later): AI reading a recipe from a photo / text. Test t70recipes (en/da/fa, 320 px).
  Persian batch 15 (same release, `persian-research-15.json`, `persian-micros-K.json`, 171 dishes): keshmesh polo (less sure: one
  recipe without an oil amount, 3 tbsp from Hekmat 1961), zereshk polo (rice only; dried zante currants stand in for barberries),
  morgh-e zaferani (meat off the bone + sauce; under "Kebabs, meat & fish"), borani laboo, halva ardeh (2 Iranian OFF labels + a
  recipe from a third brand's ingredient list; the flour halva lost its "halva arde" search word), shirini nargili. Rejected again:
  kaleh pacheh (every recipe counts heads and trotters; no grams of what is eaten). Every dish from the old
  "still to do" lists is now in except kaleh pacheh: next batches pick NEW popular dishes.
- **0.26.1 (owner, 16 Dec 2026):** NEXT badge removed from the Train routine tiles (see Layout). New activities (js/activity.js
  SPORTS, optional `extra` {note, min}: a line under the levels + the minutes filled in when picked until the user types):
  **Gym workout** first in the list (id `gym`, reuses the dumbbell icon; for sessions not logged set by set): Light 3.0 (old
  Compendium 02130; 2024 has no light code), Moderate 3.5 (02054, = logged workouts' MET), Heavy lifting 5.0 (02052, not 02050's
  6.0: long rests), 60 min; **Sauna** (id `sauna`, pixel wooden bucket + ladle + steam in tools/sport-icons/build.py): one level
  1.5 MET (2024 has no sauna; 13010 "bathing, sitting" 1.5; Faulkner 2017 calorimetry: 40 °C bath ≈ +0.7 kcal/kg/h; heart-rate
  watch sauna studies 4-6 MET rejected), 15 min, note "the weight you lose is sweat (water)". Fixed: one-level activities
  (golf, sauna) showed "nullnull" in the Add activity sheet. Review (2 helper agents: code + 26 screenshots in 4 styles × light/dark,
  en/fa/da): Import a program's check screen showed "null" when every line was found (0.24.0 bug, fixed with .filter(Boolean));
  a sauna-only day is not a training day (Progress week squares, 7-day widget `trained`, coach report `training` for the "no
  workouts" tip); Danish "Gym workout" = "Fitness" ("Fitnesstræning" overflowed its tile at 320 px); "8⁠–⁠15" has word joiners
  (U+2060) so it never breaks; the coach's app skill explains Gym workout (never count it twice) and sauna. Test t69gym (en/da/fa,
  320 px). Heavy lifting 5.0 kept (Compendium value) although a logged workout earns at most MET 3.5: told the owner.
- **Activities & earned calories (owner, 0.9.0):** Train → "+ Activity": 21 sports with pixel icons (24 since 0.26.1)
  (`data/sport-icons.json`, drawn by `tools/sport-icons/build.py`), how hard, minutes (− / +, chips, typing).
  kcal = (MET − 1) × kg × h, MET from the Compendium of Physical Activities. Gym workouts also earn kcal, with
  a deliberately LOW estimate (owner: weight-loss app, rather too low): lower of time-based (MET 3.5, at most
  3 min per done set) and 0.03 kcal per kg lifted. Only HALF of burned kcal is added to that day's food
  budget (Food "🔥 Earned +X", Calories-left widget too). Fun pop-up: "+414 kcal burned" with confetti.
  No XP/levels (still dropped).
  Research, usability check and sketches behind this: `docs/layout-research.md`, `docs/layout/`.
  Screenshots of 0.5.0: `docs/app-0.5-light.jpg`, `docs/app-0.5-dark.jpg`.
- **Water & supplements (owner, 0.10.0; tea + coffee 0.19.1, see below):** optional tracker (each item switched on/off in Settings → Water &
  supplements, or the "Set up" card on Progress): Water in GLASSES (goal, glass size 250/330/500/typed ml, litres shown),
  Creatine, Vitamins (times a day), plus ANY NUMBER of the user's own items (typed name, times a day, picked pixel icon).
  NO reminders/notifications (owner chose "just tracking"). Small tiles on Progress (tap = +1 glass / tick off), full
  card on Food (− / +, Take/Taken) for the Food day. No toast per glass (nothing may cover the screen); the glass fills.
  Cute 16x16 pixel art with faces: `tools/habit-icons/build.py` → `data/habit-icons.json` (glass has a "fill" char that
  fills with water by level) + widget PNGs `android/res/drawable-nodpi/h_*.png`. Code: `js/habits.js`; counts per day
  in IndexedDB store `habitLog` {date, c:{id:n}} (DB_VERSION 3); definitions in `settings.habits`.
  Android widget "Water & supplements" (app 1.2+, versionCode 3+): water / creatine / vitamins only; a tap logs on the
  phone without opening the app (prefs "taps" {date:{id:change}}; water +1, supplements +1 until the goal, then back
  to 0); the page collects them with `LifeStyleNative.takeHabitTaps()` at start and when the app comes back
  (`syncWidgetTaps`). Snapshot field `habits` [{id,name,n,goal,ml}]. Widget title tap → action `habits` (Food; opens
  the setup sheet when nothing is switched on).
  Bug hunt 0.10.1 (3 checker agents): every count change goes through ONE queue in js/habits.js (`change()`: read,
  decide, save in order; quick taps never use an old count); Progress tiles always use today() at tap time; app 1.3
  (versionCode 4): two-step widget sync `peekHabitTaps()` + `ackHabitTaps(date,id,n)` (acked taps move to "taken",
  still counted until the next snapshot clears it), midnight redraw (AlarmManager, inexact), tap redraws only this
  widget, short labels ("3 / 8", "Tap", "✓ Done"), lighter tiles in dark mode, per-widget fallback layout,
  `onRenderProcessGone` → recreate(). Whole app: backup import checks the file first and is all-or-nothing (a
  damaged file never wipes data); set numbers 0-500 kg and 1-100 whole reps; one toast at a time; Food follows to
  the new day after midnight even when the app stays open; Strength shows the latest lift with a +/− change;
  offline drawings fall back instead of a broken box; 320 px running workout fits.
- **Progress week charts (0.9.2):** Calories + Training show THIS week Monday→Sunday (owner: Monday on the left); every
  day is a button (Calories → Food on that day, Training → that day's workouts/activities). Food has ‹ Today › centred on top.
- **Food data, 0.11.0 (owner: more Danish shop food + "be more accurate with fast food, e.g. shawarma"):**
  - Shop products: `data/foods/off-dk.json` = 19,528 products sold in Denmark from Open Food Facts (ODbL, credited),
    built by `tools/foods/off_dk.py` (OFF search API is often 503 → use its `--dump` mode on the full export, see the
    docstring). Kept only with barcode + name + kcal/protein/carbs/fat that add up. Shop names (Netto, Føtex, Bilka,
    Rema 1000, Coop, Lidl) and own brands are search words. Loaded lazily (`loadShop()` in js/data.js, ~2.5 MB, 770 KB
    gzip), searched in their own list "From the shops" (so plain everyday foods stay first); keys `o:<barcode>`; the
    scanner finds them offline before asking OFF; "Numbers wrong? Save my own copy" makes a corrected own food.
  - Takeaway: `data/foods/takeaway.json` from `tools/foods/takeaway.py` (+ research file with a source per item):
    DTU's 2024 weighed takeaway (dürüm 451 g = 955 kcal, pita 388 g, kebab mix 403 g, pizza 349 g...) + MAX /
    McDonald's / Burger King official values. Category "Takeaway & fast food" first in Browse; keys `tk:<slug>`.
    Chains without a published weight are PER PORTION (`perPortion`; logged with `unit: 'portion'`, grams =
    portions × 100, shown "1 portion"). Measured items replace the rough Frida everyday entries for the same dish
    (they stay in "All foods"). The Frida per-100 g values were right; the portions were missing.
  - Portions: `tools/foods/everyday-dtu.json` (DTU "Mål, vægt og portionsstørrelser" 2013 + DTU takeaway 2024 +
    Sundhedsstyrelsen "genstand", source per row) merged by everyday.py: 95 missing portions, 56 corrected, 98 new
    everyday foods (bakery, sweets, chips, cold cuts, sausage stand, drinks). Everyday list now 365 + 94 takeaway.
- **Persian food, 0.12.0 (owner: "very important to me"; popular dishes, real calories, good sources):**
  `tools/foods/persian-research.json` (16 dishes: ghormeh sabzi, kabab koobideh/barg, joojeh, chelo, chelo kabab plate,
  mirza ghasemi = the eggplant + egg dish, fesenjan, gheymeh, kuku sabzi, zereshk polo ba morgh, tahdig, ash reshteh,
  mast-o-khiar, salad shirazi, doogh; per dish: sources, notes, spelling variants, Persian script, short plain note)
  → `tools/foods/persian.py` (Atwater check, stops on a mismatch) → `data/foods/persian.json`, keys `pe:<slug>`.
  No lab-measured kcal exist for these dishes: values are calculated from full recipes (The Delicious Crescent) with USDA
  FoodData Central ingredients, cross-checked against Mohammadi-Nasrabadi et al. 2021 (Food Sci Nutr, Tehran restaurant
  plates: fat % + plate weight) and Sadaf can labels. Kabab barg and tahdig are "less sure" (said in their note).
  Kashk-e bademjan and breads are not in yet (no recipe with amounts could be opened). Add food has a 4th tab "Persian"
  (Recent | My foods | Persian | Browse) + Browse category "Persian food"; a dish's amount sheet has "Where these numbers
  come from ›" (note + source links). Pixel icons `skewer` + `joojeh` (tools/food-icons/icons_more.py). Search now
  splits on any non-letter (Unicode), so typing قورمه works.
- **STANDING TO-DO (owner, after 0.12.0): with EVERY next update, also add more Persian foods** ("a whole lot of fun
  Persian foods"), same quality bar: real sources per dish, Atwater check, typical portion, spelling variants + Persian
  script, plain note. First in line: kashk-e bademjan, breads (barbari, sangak, lavash, taftoon), sabzi polo ba mahi,
  baghali polo, adas polo, lubia polo, abgoosht/dizi, halim, kotlet, kashk, olivieh salad, sholeh zard,
  faloodeh, bastani sonnati, zoolbia/bamieh, gaz, sohan, nan-e berenji, chai with nabat, sour cherry rice (albaloo polo),
  khoresh bademjan, khoresh karafs, gheymeh bademjan, kuku sibzamini, dolmeh, tahchin. Add a few each release; tell the owner which.
  DONE in 0.12.1 (batch 2, `tools/foods/persian-research-2.json`, 17 dishes): khoresh bademjan, kashk-e bademjan, barbari,
  sangak, lavash, taftoon (breads = averages of Open Food Facts labels from Iranian bakeries abroad; the Iranian bread
  papers only measure contaminants), tahchin, baghali polo, adas polo, lubia polo, abgoosht/dizi, kotlet, salad olivieh,
  sholeh zard, bastani sonnati, faloodeh, zoolbia & bamieh (single OFF label had 5.5 g fat: rejected; USDA FNDDS 2708035
  fried dough with syrup used).
  DONE in 0.12.2 (owner: "just make the rest"; 3 researchers in parallel, 44 more → 77 dishes):
  3a mains/rice (13): gheymeh bademjan, khoresh karafs, kalam polo, morasa polo, shirin polo, sabzi polo, mahi sorkh kardeh,
  kabab tabei, kufteh tabrizi, dami gojeh, jigar, dolmeh barg, dolmeh felfel. 3b soups/sides/breakfast (16): halim, ash-e jo,
  ash anar, soup-e jo, kuku sibzamini, kuku bademjan, omlet-e gojeh farangi, nimroo, borani esfenaj, borani bademjan, kashk,
  zeytoon parvardeh, sabzi khordan (kcal 41 from macros, not USDA's 29), panir, panir sabzi, torshi. 3c sweets/snacks/
  drinks (15): sohan, nan-e berenji, nan-e nokhodchi, koloocheh, baghlava, halva (flour), fereni, shir berenj, ranginak,
  noghl, ajil, tokhmeh, sharbat sekanjabin, nabat, chai with nabat. Rejected on review: canned khoresh karafs label
  (0.4 g protein), lavashak labels (60 kcal), a koloocheh label typo, two Sadaf kashk labels.
  (The leftovers after 0.12.2 went to batch 4 in 0.13.0, see "Faster food logging" below.)
  Batches: `persian.py` reads every `persian-research*.json` (batch 1 first; a slug may not repeat) and sorts dishes into
  sections (`kind`: kebab, stew, rice, side, bread, sweet) shown as headings in the Persian tab (Kebabs, meat & fish |
  Stews & soups | Rice (polo) | Starters, sides & breakfast | Bread | Sweets, snacks & drinks). The USDA tables used
  for recipe maths were downloaded to the scratchpad (`fdc/`, `fdcl.py`, `calc.py`, `calc2.py`); they are NOT kept
  between sessions: download FDC SR Legacy + FNDDS CSVs again if needed. Search word scoring (`wordsOf`) now splits on
  any non-letter too (Unicode), so short Persian words like کتلت score.
- **Huge update plan (owner picked, 1 Dec 2026):** 0.13 faster food logging → 0.14 smart calorie coach + weekly report →
  0.15 automatic backup (Android app 1.6) → 0.16 whole app in Persian (RTL). Not picked: gym progression, recipes,
  body measurements (offered; may come later). Plus the standing Persian-food to-do with every release.
- **NEXT big update after 0.23.0 (owner, 15 Dec 2026), planned as 0.24.0:** (1) **Import gym programs**: the owner pastes a
  program as text (a day name + colon, e.g. "Push:", then the exercises with sets / reps, e.g. "Bench press 3x8", "2 sets") or
  a photo of one; an AI helper (owner's key; or the coach) and an offline parser turn it into built-in routines that keep the
  planned sets and reps; every match is shown for checking before saving. (2) **More versions of every gym exercise** (owner:
  "flat bar pushdown ... there's also a V-bar pushdown, and so on"): versions by attachment / grip / equipment / angle /
  one arm, shown together ("Other versions") and swappable in a workout; add the common ones that are missing.
  Owner (15 Dec): on the import check screen every matched exercise must be changeable ("Change": other versions first, then
  search all, "+ Create as my own exercise"), and corrections are remembered for the next import. After 0.24.0 (owner said
  yes): ChatGPT grid prompts for drawings of the new versions — first the 28 without any picture, then those whose borrowed
  drawing shows another attachment (EZ bar, V-bar, rope, one arm).
- **Gym programs + exercise versions, 0.24.0 (built as planned above):**
  - Versions: `tools/exercises/versions-research/fam-*.json` (6 researched body areas) + `versions-i18n-da/fa.json` →
    `python3 tools/exercises/versions.py` → `data/exercises/versions.json` ({families: [{key, name, da, fa, members: [{id, v, da,
    fa}]}], dup: {hidden id: kept id}}), `data/exercises/exercises-more.json` (198 added versions, ids `m:<slug>`, steps/tips/
    muscles/equipment + `picFrom` = the closest exercise whose drawing it borrows; 28 have none → muscle picture) and their da/fa
    names in exercises-da/fa.json. 160 families, 890 members, 41 duplicates hidden (`twin`). data.js: `data.versions`,
    `data.famOf`, `versionsOf(id)` → {family, list:[{ex, label, id}]} (visible only), `familyName`, `versionLabel`.
    UI: exercise info "Other versions" chips; routine editor rows "Other versions" + "Sets & reps"; running workout ⋯ →
    "Swap for another version" (done sets stay on the old exercise, the rest move to a new item after it).
  - Routines may carry `plan` aligned with exIds: [{exId, sets, reps (number | 'AMRAP' | '30 s'), top, per [reps per set], kg,
    note}] (`withItems(r, items)` writes exIds + plan; `planAt(r, i)` reads it, ignoring a stale entry whose exId differs).
    Old routines without `plan` work as before (sets from last time). `newItem(exId, plan)`: set count from the plan, kg from
    last time else plan.kg, reps from last time when inside the range else the plan; Now card "Your program: 3 × 8–12 · last
    time 40 kg" + note; Done refuses an empty kg on weighted equipment when a plan exists. `planSheet` edits sets/reps/note.
  - Import (Train → "⤓ Import a program", `js/program-import.js`): text box (example in the app's language) → "Read it" =
    offline `parseProgram` (js/program.js: day headings, 3x8, 3x8-12, "3 sets", pyramids 12/10/8, AMRAP, holds, kg/lbs,
    Persian/Danish words + digits, tables, app exports; 402/412 sample lines) + `matchExercise` (js/program-words.js:
    Danish/Persian/Finglish gym words → English tokens, IDF scoring, family defaults; 409/412 samples, 185/191 holdout; a name
    with more than half unknown words gives no match, half unknown = "not sure") — or "🤖 Read with AI" / "📷 Photo of a program"
    (js/ai-program.js, Sonnet, effort low, tools search_exercises + propose_program; owner's key). Check screen: editable day
    names, per line picture + matched name + "You wrote: …" + plan link + "Change" (versionPicker → "Search all exercises" =
    pickExercise with the written text) + "+ Create as my own exercise" when not found; unsure lines are tinted; Save refuses
    while a line is not found; same routine name → "Replace" (keeps the routine id) or Cancel = keep both. Corrections are
    remembered in kv `programWords` {normName(written): exId} (in backups, max 500) and win at the next import.
    Scratchpad scorers (`prog/match/run.mjs`, `hold.mjs`, `prog/parse/score.mjs`) are NOT kept between sessions.
  - Tests t57prog (offline import, change, remember, replace, plan → workout, swap, 320 px), t58aiprog (fake API), t59versions.
  Persian batch 12 (same release, `persian-research-12.json`, `persian-micros-H.json`, 142 dishes): kuku-ye gol-kalam, shishlik
  (finally a source that opens), ghotab, ash-e mash, balal, sharbat-e beh limoo (less sure: syrup per glass). Rejected: sir torshi
  (labels 5-160 kcal), halim bademjan (no oil amount), khoresh kangar, ash-e shalgham, pirashki, samanu (no usable recipe).
  STILL TO DO: pashmak, lavashak, sweet ajil, halim bademjan, kaleh pacheh, keshmesh polo, kabab bakhtiari, ash-e doogh.
- **0.25.0 (owner picked 6 of the offered ideas, 15 Dec 2026):**
  - Smaller updates: `tools/release/hashes.py` writes `const HASH` (fingerprints of data/fonts/icons/js/lib) into sw.js; install
    copies unchanged files from the old cache (see "Every release"). Test t60swdiff.
  - Faster start-up: `dataReady()` in js/data.js (memoized loadData, sets `data.loaded`); Progress draws BEFORE the big lists load
    (Strength falls back to the workout item's name, `state.needData` redraws once loaded); every other tab, runAction, habitsSheet,
    coffee syncDrink and the coach's tools await dataReady(). 10× slowed CPU, empty phone: English 1.5 s → 0.8 s, Persian 1.8 s → 0.7 s.
  - Rest timer per exercise: kv `restByEx` {exId: s} (− / +15 s in the timer is remembered after 800 ms), routine `plan.rest` (program
    import reads "rest 90 s / 2 min" via `restFromNote`; AI reader `rest_s`), Sets & reps sheet "Rest between sets" (10-900 s, "2:00"
    works); `restFor(it)` = restByEx || plan.rest || settings.rest. Buzz 10 s before the end (only rests > 20 s) and at the end:
    Settings `restWarn` / `restBuzz` (on unless false). localStorage `lifestyle.rest` {end,total,ex}.
  - Progression helper (`progression()` in view-train.js; reps ranges without per-set lists only): all working sets at the top of
    the range last time → new weight prefilled (+2.5 kg barbell/machine, +1 kg dumbbell/cable/kettlebell) with the bottom reps
    ("↑ New weight" line on the Now card, "next time X kg ↑" in the Done toast); bodyweight → "↑ Ready for more"; 2 sessions in a row
    under the range at the same kg → lighter suggestion (−8 %) with a "Use X kg" button (never automatic).
  - Exercise history page (`historySheet`): records (heaviest, most reps in a set, best estimated 1RM, most kg in one workout),
    chart 1RM / heaviest / total kg, every session (tap = that workout), other versions with history. Opened from the exercise info
    ("History · records and every session ›") and the running workout's ⋯ menu.
  - "What fits now?" (`js/fits.js`, Food → under the add row, today only): kcal / protein / fibre left; own saved meals + foods logged
    ≥ 2× in 90 days first, then everyday foods and 2 Persian dishes, amounts cut to ⅔ / ½ portion when that fits; chips High protein /
    Light / Snack / Meal; + logs with Undo. Under 80 kcal left: only very light foods + an honest note. Tests t61train, t62hist, t63fits.
  - Drawings for 131 exercise versions (ChatGPT pictures 32-38 + fix-up 39; `versions: true` groups in chatgpt-grid-prompts.json).
  - Body-part chips (owner): Arms split into Biceps / Triceps / Forearms (`BODY_PARTS` in data.js). Own exercises saved as "Arms"
    (primary biceps+triceps+forearm) show under all three and open as Biceps in "Change". Test t64arms.
  - warmDrawings waits for dataReady() (an empty list was marked "all downloaded") and fetches 4 at a time (was 8): on an HTTP/1.1
    server the 8 parallel picture downloads took every connection and the update check waited behind ~1,700 files (t56update).
  - Tests run 3 at a time: scratchpad `psuite.sh` (t56update, t58aiprog, t60swdiff one by one at the end; they start servers).
  Persian batch 13 (`persian-research-13.json`, `persian-micros-I.json`, 148 dishes): kuku kadoo, dal adas, mahi shekam por, khorak-e
  loobia, jaghur baghur (less sure), dolmeh bademjan (less sure). STILL TO DO: pashmak, lavashak, sweet ajil, halim bademjan, kaleh
  pacheh, keshmesh polo, kabab bakhtiari, ash-e doogh.
- **0.26.0 (owner picked 4 ideas, 15 Dec 2026):**
  - Warm-up sets (`warmupPlan(kg, equipment, warm)` in view-train.js, table `WARM` per equipment: lightest working kg that gets
    a warm-up, kg from which 3 warm-ups, rounding step, lightest bar): 2 sets (50 % × 8, 75 % × 5) or 3 for heavy lifts (40 % × 8,
    60 % × 5, 80 % × 3); only 1 (60 % × 5) when the same muscle already did a done set earlier in the workout. Shown on the Now card
    before the first working set, stored in `it.warm` [{w, r, done}] (NOT in it.sets: volume, records, history, kcal and the
    progression helper never count them); numbers follow the kg box until one is ticked; "Skip" = `it.warmSkip`. Settings switch
    `warmup` (on unless false). Test t65warm.
  - Plan ahead (`js/plan.js`): planned food lives in kv `mealPlan` {date: [rows with id 'p…']} (in backups), OUT of foodLog, so
    totals, coach, weekly report, widgets, Recent and "What fits now?" never count it until "✓ Ate it" (`eatPlan` → a foodLog row,
    Undo = `uneat`). Every Add on a day after today goes through `putEntry` (Add food, round +, copy, saved meals, quick add, Log
    again); a sheet decides "planning" when it OPENS (`row.plan`), so a plan stays a plan across midnight. Food on a future day:
    "Planned" instead of "Eaten", plan note, no Photo / habits card; on today: "📅 Still planned" + dashed `.row.planned` rows with
    "✓ Ate it" / "Ate all". Card "Plan ahead" (📅 Plan tomorrow / next day, 🛒 Shopping list, ‹ Back to today; `switchDay` with a
    450 ms lock). Copy on tomorrow = "⧉ Copy today's lunch". `prunePlans()` at start drops days older than 7 days. Test t67plan.
  - Shopping list (`js/shop.js`, `shopSheet()`): planned days (next 14) + saved meals × servings (− / +, 0-20), grams summed per
    food; own recipes expanded into ingredients (3 levels); takeaway/coffee = "bought ready", quick adds listed apart; Persian /
    Peruvian cooked dishes under "to cook" (breads, drinks, sweets are shopping items); headings by everyday `cat`, else word-
    boundary regexes on the Frida group/name; amounts in g/kg, packs, "about n × label" only for clear "1 x" labels. kv `shopList`
    {skip, meals, got: {key: grams ticked}, own}: a tick stays only while the amount is not bigger (re-planning more unticks);
    ticks for foods no longer listed are dropped; own items (typed) with remove + Undo; Share (navigator.share / clipboard) sends
    only unticked items. Test t68shop.
  - Widgets (Android app 1.8, versionCode 9, NATIVE_LATEST 9): Macros today shows fibre (snapshot `macros.fb`, redraws on resize);
    Water & supplements has tea + coffee (8 generic tile slots s0-s7, 5 in the first row, `mode` per item: counted cups +1 past
    the goal like water, ticked = once; on a 2x2 widget with all 5 on, coffee is left out until the widget is made wider);
    `syncWidgetTaps` runs one collection at a time. About lists what each app version adds. Test t66widgets.
  - Bug check (2 checkers, 16 bugs, all reproduced + fixed + re-run): shop products listed before the big list loaded, ticks
    never reset, double tap on "Plan tomorrow" copied breakfast, deleted own food vanished from the list, "Plan it" at midnight
    logged as eaten, category regexes inside words (steak → Drinks), breads/drinks as dishes to cook, "null" in What fits now,
    ring label too long, rest time hidden under a chip, "about 1 × ½ melon", Danish double full stop, own items cut with "…",
    disabled Share looked active (now hidden; `.btn:disabled` style), own-item remove without Undo, Scan button 41 px.
  Persian batch 14 (`persian-research-14.json`, `persian-micros-J.json`, 165 dishes): mahicheh, shami kabab, khoresh sib (less
  sure), chelo kabab soltani, kabab bakhtiari (less sure), halim bademjan, kolompeh, gosh-e fil, nan-e badami, shirini zaban, sohan
  asali, reshteh khoshkar (less sure), ardeh shireh, ajil-e shirin (sweet ajil), ash-e doogh, pashmak (less sure), lavashak.
  Rejected: keshmesh polo, kaleh pacheh (no recipe with amounts). Note: batch 14's barg maths gives 209 kcal/100 g vs kabab barg's
  290 (less sure) — worth a second look. STILL TO DO Persian: kaleh pacheh, keshmesh polo; then new dishes (the owner wants many more).
- **Faster food logging, 0.13.0 (`js/meals.js`):** empty meal card → "⧉ Copy yesterday's lunch (2 foods · 325 kcal)"
  (one tap, Undo); meal with 2+ foods → "★ Save as my meal" (kv `savedMeals` [{id,name,items}], in backups); Add food →
  Recent: copy-yesterday row for the chosen meal (redraws when "Add to" changes), "⚡ Quick add calories", "My meals"
  (+ adds all, tap = see/delete); My foods tab lists My meals too. Quick add = foodLog row {foodKey 'q:quick', grams 100,
  unit 'quick', n: typed kcal (+ optional macros)}; shown "quick add"; tapping it reopens the quick-add form.
  Also fixed a 0.12.3 regression: Android Back guard raced with "close one sheet, open the next" and the next close
  LEFT THE APP (history.back() onto about:blank). Now: close checks 60 ms later; arm() never pushes while our own
  back is pending (`skipPop`); popstate re-arms if a sheet opened meanwhile. Stress test t36 (60 random steps) fails on
  0.12.5 at step 11 and passes now. On start-up a leftover guard entry (app reloaded right after a close) is stepped off.
  Persian batch 4 (0.13.0, `persian-research-4.json`, 8 → 85 dishes): albaloo polo, khoresh beh (less sure), adasi, kabab
  torsh (less sure), reshteh polo, kufteh berenji, yakh dar behesht, mast-o-musir (Haraz label). Persian-language search
  found only snippet numbers without weights (not used). Rejected: pashmak label (9 g sugar of 79 g carbs), Unicorns'
  kabab torsh nutrition box, a Persian site's mast-o-musir (0 g fat). STILL TO DO: gaz, poolaki, pashmak, masghati,
  lavashak, sweet ajil, sharbat khakshir, estamboli polo (meat version), khoresh aloo esfenaj, halim bademjan, kabab digi,
  kaleh pacheh.
- **Languages, 0.16.0 (owner: whole app in Persian + "make a Danish one as well"):** `js/i18n.js`: `t('English text', {vars})`
  (the English text IS the key; falls back to English), `tn(n, one, many)`, `setLang()`, `locale()`, `rtl()`, `normDigits()`.
  Translations `data/i18n/da.json` + `fa.json` (867 texts each, in CORE). Keys may carry a context after "|" when one English
  word has two meanings (`Back|button` vs `Back` = body part, `Light|theme` vs `Light` = effort); English shows the part
  before "|". `settings.ui` 'en'|'da'|'fa' (Settings → Preferences → Language; Dansk also sets food names `lang` 'da').
  `fmt()` and dates use `locale()` (da-DK; fa-IR with Persian digits and GREGORIAN dates) — so fmt() is for display ONLY,
  never for <input> values; `num()` reads Persian digits (normDigits) and every typed-number regex normalises first.
  Persian: `<html dir="rtl" lang="fa">`, Vazirmatn font (fonts/vazirmatn.woff2, OFL, credited), CSS uses logical
  properties (text-align start/end, inset-inline-*, margin-inline-*), ‹ › arrows are written as in English (the browser mirrors them; see 0.29.0), numbers in
  inputs stay left-to-right. Persian dishes show their Persian-script name (`fa` in persian.json) in the Persian UI; other
  foods stay English (no Persian names in Frida/OFF); diary rows show the CURRENT language's name of a known food
  (`entryName`), own foods keep the typed name. Exercise names + how-to steps stay English (gym names); muscle labels,
  body parts, equipment, sports, levels are translated at display (data values stay English). Widgets (Android, Java)
  are still English apart from snapshot texts. Workflow for new texts: wrap in t()/tn() with a single-quoted literal key,
  run `python3 tools/i18n/extract.py` (writes tools/i18n/keys.json, reports missing/placeholder errors; `--check`), add
  the Danish + Persian translations (word list: tools/i18n/glossary.md). Test t40 (switching, RTL, digits, leftovers).
- **One language for EVERYTHING, 0.17.0 (owner: "remove that [food names] setting... change the whole app to Danish, English,
  or Persian... make the translations right"):** the separate "Food names" setting is gone; Settings → Language sets
  `settings.ui` (+ `lang` 'da' for Danish, else 'en') and RELOADS the page (loadData translates the data once at start).
  - Exercises: `data/i18n/exercises-da.json` / `-fa.json` {full id: {n, s: steps, t: tips}} for all 823 visible exercises
    (6 translator agents; counts must match the English steps/tips or that part stays English). `loadLangData()` in
    js/data.js sets `e.name` (English kept in `e.nameEn`, still searched), steps, tips; hidden alias twins (`e.twin`)
    borrow the twin's translation. Danish keeps gym loanwords (squat, curl, pulldown; "i kabel", "med stang"); Persian uses
    Iranian gym words (پرس سینه هالتر، زیربغل سیم‌کش، فیله کول = upright row، کول = shrug، یک‌ضرب/دوضرب، فیله کمر).
    Imperial units in steps were converted to cm/kg. Markup-only steps ("<h3>Tip</h3>") are hidden when shown.
  - Foods: Danish = Frida/everyday Danish names; Persian = `data/i18n/foods-fa.json` {key: name} for all 1,484 Frida +
    everyday + takeaway foods (`f.fa`; Persian dishes have their own). Months in names are Gregorian, not Solar Hijri.
    Shop products (OFF) stay as labelled. Search: Persian names are words too (`f.faw`), ZWNJ joins a word (سیب‌زمینی ≠ سیب).
  - Portions: `tools/i18n/portion-keys.json` (151 English portion labels, read by extract.py) → `portionText()` uses
    t(p.en) (Danish: p.da). Widgets: 39 texts (`WIDGET_TEXTS` in js/native.js, tools/i18n/widget-keys.json) go in the
    snapshot as `L` + `locale`; Widgets.java `tr()` (app 1.7). Widget NAMES in the widget picker follow the PHONE's language
    (android/res/values-da, values-fa).
  - Danish meal names inside sentences are lower case (`tl()` in i18n.js: "tilføjet til frokost"). Context keys added:
    `Front|view` / `Back|view` (muscle diagram: Forfra/Bagfra). Quick adds with the default name show it in the current
    language. A Danish and a Persian reviewer agent checked all UI texts (33 + 46 fixes). Test t41.
- **Bug hunt 0.17.1 (owner: "search for bugs and fix them"; 3 hunter agents Food / Train / Progress+Settings+shell, all
  3 languages, every bug reproduced, fixed, re-checked with their scripts + test t42):** typed numbers: `numK()` / `wholeNum()`
  in core.js read "1,200" / "1.200" / "2 500" / "۲٬۵۰۰" as thousands (goals, quick-add kcal, grams, package size; "1,5" stays
  1.5); «۶۲/۵» = 62.5 (normDigits); quick add + typed barcode accept Persian digits. Backup import refuses a file whose
  `stores` is not an object holding at least one list (an empty one used to wipe everything); core.js messages use `tr()`
  (extract.py now reads tr() too — it found "Tomorrow" untranslated). Android Back: Settings and the "+X kcal burned"
  pop-up register with `backable()` in ui.js (Back closes them; before it left the app). Routines: workouts store `rid`
  (routine id; empty workouts `rid: null`); `ofRoutine(w, r)` matches by id, old workouts by name; renaming a routine
  links its old workouts; "Save as routine" saves the shown name once (no duplicates). Shown names follow the language:
  running strip (`wName`), "done ✓ · next" toast and new-best pop-up (exOf), saved meals / quick adds (`entryName` +
  `QUICK_NAMES` now in data.js), Undo button, Sources portion; Persian dish notes `note_da/_fa`, `microNote_da/_fa` from
  `tools/foods/persian-notes-i18n.json` (merged by persian.py; numbers unchanged). RTL: charts are `direction:ltr`, signed
  numbers use `signed()` (LRI…PDI), user names in the strip are `<bdi>`, week-card titles/numbers at the right, Persian
  list comma `sep()`, Logbook style uses Vazirmatn first in Persian. Layout: long one-word workout names wrap (`.hd h1`),
  Add food tabs share the width (Danish fit at 320 px), sport grid `minmax(0,1fr)`, links/chips/selects/name buttons ≥ 44 px.
  Also: exercise search matches without spaces ("deadlift" → "Dead Lifts") and ranks by the better of the shown and English
  name; "From last time" shows the plan, not today's changes; activity Add has a double-tap guard; the minutes chip follows
  typing; coach counts this morning's weigh-in; the 7-day widget counts activities; About's update note names what 1.7 adds;
  English dates keep capitals inside sentences (`dayInText`); 6 hidden drawn exercises got da/fa names; corrected shop
  copies keep their serving; Persian breads first for «نان» in Persian; calorie goal minimum 800.
- **Tools tab, 0.18.0 (owner: "a fourth one called tools ... scientific ones, something that you calculate"; owner picked the 9
  tools):** tabs Progress | Food | Train | Tools (`js/view-tools.js`, nav = 4 columns). "About you" card: `settings.profile`
  {sex 'm'|'f', born (year), height cm, act, rhr, goal, trainMin} (the welcome sheet now saves it too). Measurements in kv
  `bodyLog` [{date, kind: 'bodyfat'|'waist', ...}] (in backups; one per kind per day). Body: skinfold body fat (Jackson-Pollock
  3-site: men chest/abdomen/thigh, women triceps/suprailiac/thigh; 7-site; Siri 495/BD − 450; ACE categories; where-to-pinch
  text per site; history + spark), lean mass + FFMI (normalised to 1.80 m; Kouri 1995 ~25 limit; women bands −3), metabolism
  (Mifflin-St Jeor, Harris-Benedict revised 1984, Katch-McArdle when body fat is known; TDEE = average × activity; shows the
  coach's MEASURED burn when ready). Gym: 1RM = average of Epley + Brzycki (`oneRm`, 1–12 reps) + % table (rounded 2.5 kg) +
  "From your workouts" (best per exercise); DOTS (2019 coefficients, bodyweight clamped 40–210/150; rough levels 200/300/400/500;
  squat/bench/deadlift prefilled from logged lifts by English name); heart-rate zones (Tanaka max 208 − 0.7·age, Karvonen
  reserve, 5 zones) + VO2max from the Cooper 12-min run ((m − 504.9)/44.73, rough rating vs age/sex average). Food: recipe
  builder (raw ingredients + finished weight → per 100 g, nutrient left out when an ingredient lacks it; saved to customFoods
  with `recipe` {items:[{key,g}], cooked} and pack = finished weight), protein (ISSN 2017 g/kg by goal) + water (35 ml/kg +
  0.5 L per training hour) with "use as my goal" buttons, waist-to-height (0.4/0.5/0.6 bands, NICE 2022) + BMI, waist history.
  Translated texts that reach t() via variables are listed in tools/i18n/dynamic.json. Tests t43 (flashlight), t44 (tools).
  Same release (0.17.2 work): scanner flashlight button always shown (asks the phone again for torch support for ~4 s,
  ImageCapture nudge; explains when the phone says no); Persian batch 5 (`persian-research-5.json`, 90 dishes: khoresh aloo
  esfenaj, estamboli polo (less sure), gaz, poolaki, masghati (less sure); micros in `persian-micros-C.json`; dropped: halim
  bademjan, kaleh pacheh, sharbat khakshir (no usable sources); "kabab digi" = search word of kabab tabei); shop products
  19,528 → 22,857 (off_dk.py rules: Danish-only chains/places, Danish-only label words, scanned-in-DK + Danish EAN/word/chain or
  pan-European pack, missing macro counted 0 only when kcal already adds up; filtered export kept in scratchpad offdk/).
  STILL TO DO Persian: pashmak, lavashak, sweet ajil, halim bademjan (needs a recipe with oil amounts), kaleh pacheh; after batch 6
  (0.20.0): keshmesh polo, shishlik, kabab bakhtiari, ash-e doogh (need recipes with amounts), micros for batch 6 + 7.
  Persian batch 7 (0.20.1, `persian-research-7.json`, 106 dishes; real USDA SR Legacy values with FDC ids, maths in scratchpad
  calc7.py, not kept): shami lapeh (less sure), khoresh kadoo, ghalieh mahi, havij polo (rice only), laboo, baghali pokhteh
  (kcal from the macro formula, USDA's own kcal is 15-20 % lower), nan-e khamei, khagineh (less sure: syrup amount). Rejected:
  dopiazeh aloo, sambuseh (not tried), pashmak/lavashak (no believable label), ash-e doogh, shishlik (pages blocked). da/fa
  notes in persian-notes-i18n.json; 'ghalieh' is listed under stew in KIND (else 'mahi' put it under kebab).
  Persian batch 8 (0.20.2, `persian-research-8.json`, 113 dishes): morgh-e torsh, khoresh-e morgh-o aloo, khoresh havij (less
  sure), dopiazeh aloo, kaleh joosh (less sure), kachi (less sure), ash-e sholeh ghalamkar (less sure). Rejected again: ash-e
  doogh, kabab bakhtiari, sambuseh, Ahvazi falafel (no recipe with amounts); shishlik / sirabi skipped. STILL TO DO: pashmak,
  lavashak, sweet ajil, halim bademjan, kaleh pacheh, keshmesh polo, shishlik, kabab bakhtiari, ash-e doogh; micros for
  batches 6-8.
- **Bug hunt 0.18.1 (owner: "run through some bugs... make sure everything works"; 3 hunters: Tools / Food+scanner+data /
  Train+Progress+shell; test t45):** Tools: `logBody` really keeps one entry per kind per day; recipes appear in Add food at
  once (customFoodRow pushed into data.foods) + double-tap guard; DOTS prefills only whitelisted barbell lifts (ids in
  dotsSheet); an empty box is "no value" (not 0) in every tool; `show()` skips null children (no "null" text); `need(out,
  {sex, age, height, weight})` asks only for what a tool uses; impossible body fat (< 2 % or past the formula's turning
  point) and Cooper < 1000 m refused; bands use the rounded number shown; protein "use" refuses when protein + fat > kcal.
  Sheets: while closing (350 ms) the sheet still catches taps (box `inert`), so a double tap on Add never falls through
  to the tab bar; the scrim ignores taps for 350 ms after opening. Food: Recent rows read the CURRENT food (edited/deleted
  own foods); editing an own food keeps nutrients the form doesn't show (recipe vitamins); recipe chips "½ recipe / Whole
  recipe"; flashlight double-tap guard; typed barcode maxLength 24 (spaces). Shop data rebuilt (22,789): html.unescape in
  names, alcohol > 60 g dropped, kcal tolerance max(15, 25 %) (was 40 kcal), sugar > carbs / satFat > fat sub-values dropped.
  Persian: `t()` wraps every number+unit / signed number in LRI…PDI (so "مجموع ۶۲۰ kg · ۱ فعالیت" no longer reads 1620);
  coach/celebration/earned signs use `signed()`. Celebration pop-up wraps long names. "Work out my goals" starts from
  settings.profile + last weigh-in and merges into the profile (rhr/goal/trainMin kept; unchanged weight not re-logged).
  Empty-workout name translated on the Progress day sheet + Food earned sheet (`wName`).
- **AI helpers, 0.19.0 (owner: "take a picture of it, it analyzes it, if it doesn't know it asks you some questions" + "a coach
  that you can talk to"; "only talk to you in the language your app is in"; "not that strong of a memory... accept → memory
  wiped"):** the app calls the Claude API from the phone with the OWNER'S OWN API key (paid from the API credit of the account
  linked to the owner's Claude plan — owner showed $100/month API credit; a Sonnet photo ≈ 1 US cent (an earlier "0.03 cents" was 10× too low and was corrected to the owner), a coach talk ≈ 10-40 cents; 3 people × 8 photos + 1 coach talk a day ≈ $25-85/month — advise a spend limit). Key ONLY in localStorage
  `lifestyle.aiKey` (never IndexedDB/settings/backups/code; Settings → AI helpers: set up / change / remove, usage estimate this
  month in localStorage `lifestyle.aiUsage`). Official SDK `@anthropic-ai/sdk` 1.16.0 (Apache-2.0) bundled ONCE with esbuild into
  `js/lib/anthropic-sdk.mjs` (`tools/ai/build-sdk.sh`; 433 KB / 100 KB gz), loaded lazily (`dangerouslyAllowBrowser`); it sends the
  key as `Authorization: Bearer` with API version 2026-10-21. `js/ai.js`: key, client, `runLoop` (manual tool loop: all tool
  results of a turn in ONE user message, `pause_turn`, refusal → `Refused`, `Stop` ends on purpose, max 24 steps, top-level
  `cache_control`, `output_config.effort`), typed-error messages, `renderReply` (escaped; **bold** + "- " lists only),
  `aiKeySheet` (checks the key with `models.retrieve`). `js/ai-skills.js` = the "skills" the models read with `read_skill`
  (food guides: food_list, portion_sizes, persian_dishes, danish_dishes — about FOOD, not language; coach: principles, training, app, safety).
  - 📷 Food photo (`js/ai-food.js`, **claude-sonnet-5-5** since the owner's pick in 0.19.0, was Haiku; `PRICES` in ai.js per model): Food card "📷 Photo" + 📷 next to Scan in Add food. Live camera
    (getUserMedia, like the scanner — the Android app's file chooser can't open the camera) or gallery; resized to ≤ 1280 px
    JPEG. Tools: read_skill, search_foods (app search → key, name in UI language, kcal/macros per 100 g, typical portion,
    per_portion), ask_user (question + ≤ 6 choice chips + typed answer), propose_meal (food_key + grams / portions, or an
    "estimate" item with own per-100 g values when nothing fits). Proposal = editable rows (name line, amount + kcal line) +
    kcal/protein/carbs/fat boxes; Accept logs normal foodLog rows (`ai: true`; DB nutrients incl. vitamins; estimates as quick
    add) with Undo; "Send" a correction → the model proposes again; "Wrong? Take a new photo" restarts. Memory = the sheet:
    accept / new photo / close wipes the messages.
  - 💬 Coach chat (`js/ai-coach.js`, **claude-opus-5-5**, effort medium, streamed, server-side refusal fallback
    `fallbacks: "default"` + beta `server-side-fallback-2026-07-01`, retried without it if the API refuses that option):
    Progress coach card "💬 Talk to your coach". READ-ONLY tools: get_food_days, get_day_foods, get_weights (+ fitLine trend),
    get_training (workouts with best sets, activities), get_body (profile, bodyLog) — ranges max 92 days — plus read_skill.
    The first question carries an "[App data snapshot]" (today, goals, eaten today, last weight + 4-week trend, coach pace,
    measured burn). Starter chips; "New chat"; closing the sheet forgets everything.
  - Language: system prompts say "Always write to the user in <app language>" (Persian: everyday Iranian Persian, شما form).
  - Test t46 (fake API via page routes: key refused/saved/not in backup, Haiku + JPEG image, language rule, tool results in one
    message, ask → propose → accept logs rows with DB nutrients and makes no further call, coach streaming + tool, fallback opt-in
    and retry, chat forgotten on close). Not tested against the real API from the cloud session (would mean storing the owner's
    key in the shared environment): the owner tests on the phone.
  - Photo accuracy test (owner: "find concrete food pictures... what the grams are... run a sub agent with the skills... improve
    it"): 10 overhead photos from Nutrition5k (Google, CC BY 4.0, every ingredient weighed) in scratchpad `n5k/` (NOT kept
    between sessions; re-download from the Nutrition5k bucket if needed). `rig.js` serves the app's REAL system prompt, skills,
    search and a scorer on :8799 (restart it after editing ai-skills.js); Haiku subagents play the in-app AI (`brief.md`,
    ask_user always answered "I don't know"); `score.py r5-` = kcal error per photo (PASS ≤ 20 %, CLOSE ≤ 35 %). Results:
    round 1 mostly +40-110 % (sizes too big, oil added) → METHOD guide (scale → footprint × height × density, measured piece
    sizes, take the lower size) → lookalikes (chicken vs tofu vs feta, parmesan flakes, olives), salads carry 10-15 g dressing,
    raw meat entries need cooked ÷ 0.72, "user doesn't know" = smaller choice → latest run of each photo: 6 PASS, 3 CLOSE,
    1 MISS (run-to-run spread ≈ ±20 %). Known weak spot: white chicken cubes read as tofu when nobody answers the question.
    Sonnet rounds (30 photos: Nutrition5k 1-30, truth in `truth/`; `cmp.py` compares runs): "user says I don't know" 25 % average
    kcal error (14 of 30 within 20 %); with a user who KNOWS WHAT they ate but no amounts (rig `/answer?photo=N`, `brief-k.md`)
    21.4 % (17 within 20 %, 5 over 35 %). Guide rules added: measured pizza wedge (area × 0.65-0.85), fish ÷ 0.85, thick meat
    pieces (length × width × thickness), bacon 6-9 g a rasher. Remaining error = size/depth from one photo, errors both ways
    (steak too light, chicken thigh too heavy) and ±20 % run-to-run: further guide tweaks stopped there (plateau). Nutrition5k
    cafeteria pizza ≈ 266 kcal/100 g vs pizzeria 318 (not a bug).
  - Photo round 3 (0.20.1, 50 photos: Nutrition5k 1-50, truth for 31-50 also in scratchpad `truth/`): guide v2 ("take the
    MIDDLE, bowls are deep") fixed bowls (31-50: 34 → 26 %) but broke plates (1-30: 21 → 35 %, chicken cubes ×2). v3 = plates
    take the LOWER size again, deep bowls the middle + "Is there something under the fruit?" question, whole-fruit 0.45·d³ rule,
    meat cubes 0.6 × l·w·h, meat in one plate/bowl usually 80-200 g cooked. Result v3: 24.9 % average (old 26.6, v2 31.2),
    mean +0.4 %, 25 PASS / 13 CLOSE / 12 MISS. Still weak: steel-bowl salads with hidden chicken, big egg-white heaps.
    Also: propose_meal with `portions` for a gram food now uses portions × its typical portion (was an error round trip).
  - Photo dish (0.19.0): propose_meal has `dish_name`; Accept logs the parts with shared `dish` id + `dishName` → ONE diary row
    `.dish-row` (tap = dish sheet: rename, parts, split, delete asks); copy yesterday gives a new dish id. Test t48.
- **0.19.1 (owner: photo meals "don't count the vitamins and fibers"; owner's dad: tea + coffee):**
  - Photo: foods from the list always carried all nutrients; the gap was AI ESTIMATE items (nothing in the list fits, e.g.
    hash browns, a sauce): they had only kcal/protein/carbs/fat. Now propose_meal estimates take fibre/sugar/sat_fat/salt
    and a `like_food_key` (closest search_foods result); `estimateNutrients(e, like)` in ai-food.js borrows every other
    nutrient from it scaled by energy (½–2×; sugar ≤ carbs, satFat ≤ fat; water/alcohol not borrowed; no like food = only
    what the AI gave). Estimate rows keep 3 decimals for micros (was rounded to 0.1 → small mg/µg values became 0). Editing
    the estimate later (quick-add form, meals.js) keeps the extra nutrients scaled to the new kcal. Proposal shows "Fibre X g
    · vitamins and minerals are counted too"; the dish sheet shows fibre + "Vitamins & minerals ›" (microSheet with `{dish}`:
    that dish only, no supplements). Guides (system prompt step 6, food_list skill) ask for like_food_key.
  - Tea & coffee: built-in habits `tea` (goal 3) / `coffee` (goal 2), `mode` 'count' (cups like water: − / +, past the goal,
    "2 of 3 cups", no ✓) or 'tick' (once a day by default, "Had it" / "✓ Had it" instead of Taken). `allHabits()` adds them
    (switched off) to older saved lists (LATER_BUILT); `BUILT_IDS`, `isCount()`. Setup sheet: "How do you want to track it?"
    Count cups / Just tick it off + "Cups a day"/"Times a day". Pixel icons `tea` (Persian estekan on a saucer, steam) and
    `coffee` (mug with steam) in tools/habit-icons/build.py. The Android widget still shows only water/creatine/vitamins
    (would need a new APK). Test t49 (en/da/fa: estimate maths, accept → fibre/vitamins in the day, dish micro sheet,
    quick-add edit keeps them, tea/coffee on an old list, count past goal, tick, Progress tiles, widget unchanged).
- **0.20.0 (owner: "different coffee types like latte; new pills that you can select; target weight; make fibre part of the
  main food numbers because fibre keeps you full"):**
  - Fibre = 4th main number: `settings.fibre` (default 30 g; Settings → Daily goals, 1-200) next to protein/carbs/fat in the Food
    summary (bar `.bar.fb`, colour `--fb`), amount sheet / photo proposal / dish sheet / recipe tool previews (`.preview.five`),
    weekly report (fibre a day vs goal; tip when < 70 % of goal on 4+ days), AI coach data. Widgets unchanged (need an APK).
  - Supplements from the owner's bottles (photos 4 Dec 2026; numbers copied by hand in `tools/supplements/labels.md`, the photos
    themselves could not be saved): `PILLS` in js/habits.js: `webber-men50` (Webber Naturals Multi Men 50+, kind 'multi': a
    choice for the Vitamins item next to Spektro / nothing), `webber-omega3` (900 mg EPA+DHA, 1 a day) and `kirkland-gcm`
    (Glucosamine 500 / Chondroitin 400 / MSM 400, 3 a day = 300 tablets for 100 days per Costco). Setup sheet → "Ready-made
    supplements" adds them as items with `contents` (id `p-<key>`); every tick adds the dose to Vitamins & minerals ("Only from
    your supplements" lines merged by name). `pillOf(hb)` works for any item with contents; old Vitamins = Spektro.
  - Target weight planner `js/target.js` (Progress → Body weight "🎯 Set a target weight", Settings → Daily goals, Tools → Body):
    weight now + target + pace (lose 0.25/0.5/0.75, gain 0.25/0.5 kg a week) → kcal a day = burn + pace × 7700 / 7 (burn = coach's
    measured burn − workout bonus when ready, else Mifflin-St Jeor × activity from settings.profile; asks sex/age/height when
    missing), ≥ 1200 kcal, loss ≤ 1 %/week. Projection: fixed goal = day-by-day (a lighter body burns 10 × activity kcal less
    per kg, so it slows or levels off); "Lower my calories as my weight goes down" (`settings.target.adaptive`) = constant gap.
    "Use" saves macros (protein kept, fat 25 %), `settings.target` {kg, startKg, startKcal, lastSet, pace, adaptive, since} and the
    coach's goalKg/pace. `adaptGoal()` after every weigh-in: average of the last 7 days' weigh-ins → goal = startKcal − perKg ×
    kilos lost (only down, stops at the target); a goal changed elsewhere (≠ lastSet) becomes the new start.
  - Coffee drinks: `tools/foods/coffee-research.json` (21 drinks: recipe in g with Danish 1.5 % milk; checked against Starbucks
    UK/IRE Spring FY25 and Coffee#1 April 2026 official sheets; Costa / Espresso House / McDonald's DK / Joe & The Juice publish
    nothing readable) → `tools/foods/coffee.py` (vitamins + minerals rebuilt from Frida ingredients) → `data/foods/coffee.json`,
    keys `cf:<slug>`, Browse category "Coffee & café drinks", portion = one normal cup. Coffee tracker: setup "What do you usually
    drink?" (`hb.drink`, default filter coffee); every counted cup of a non-black drink (≥ 10 kcal) also logs one cup to Food
    (row `habit: 'coffee'`, meal by time of day); one cup less deletes the newest such row (`syncDrink`, also via `bump`).
  - Indoor climbing (owner: "rock climbing, not outdoors, the indoor one going up the levels"): activity `indoorclimb` = Easy
    routes 5.8 / Hard routes 7.3 / Bouldering 8.8 MET (2024 Compendium 15537 / 15535 / 15534; hint "on the wall, not breaks"),
    pixel icon (climber on a wall with holds, grid in tools/sport-icons/build.py); the old `climbing` is now "Outdoor climbing".
  - Persian batch 6 (`persian-research-6.json`, 98 dishes): baghala ghatogh, eshkeneh, kateh, dampokhtak, nargesi, yatimcheh,
    khoresh-e mast, kabab chenjeh (5 "less sure": one recipe each). Ingredient values USDA SR Legacy (typed by the researcher,
    not looked up per row); no micros yet. Rejected: khagineh, keshmesh polo, shishlik, kabab bakhtiari, ash-e doogh (no recipe
    with amounts). Test t50 (en/da/fa).
- **Bug hunt 0.20.1 (owner: "run some checkers for bugs"; 3 checkers: A = 0.20.0 features, B = Food + photo AI + data,
  C = coach chat / target / Tools / Train; every bug reproduced with their scripts, fixed, re-run; test t51 en/da/fa):**
  coffee tracker rows (`habit: 'coffee'`) are never copied or saved (mealOn / copyEntries / saveMealSheet / Log again: the
  latte was counted twice); Log again keeps a photo dish as one dish; copy texts say "the day before" when Food shows another
  day. Photo AI: an impossible typed amount marks the row (`input.bad`, left out of the totals, Accept refused); a photo
  that can't be opened says so; propose_meal `portions` for a gram food = portions × its typical portion. Own-food form
  refuses non-numbers. Search: Persian café names, "-oes" plurals, joined Persian words, rice/potato head words first.
  Coach chat: "New chat" during an answer no longer mixes the old answer into the new chat (each send keeps its own
  conversation + signal). Target planner: no "null" text, the "lower my calories" switch is hidden for gain plans, a typing
  race can't show an older result; when the 1,200 kcal floor applies the plan shows and saves the REAL slower pace (gap × 7 /
  7700) and no 1 % cap note; a burn under the floor gives no finish date; coach PACES gained "Gain 0.5 kg a week" (Use no
  longer clamps it to 0.25). Tools: FFMI doesn't ask for age. Supplements: brand names wrapped in FSI…PDI (`iso()` in
  i18n.js) so "Omega-3 900 mg" / "Multi Men 50+" stay whole in Persian; short names translated; a once-a-day tick has a
  450 ms tap lock. Layout: the 5 nutrient boxes are 3 + 2 on phones (one row from 540 px), labels 13.5 px, whole words
  (Danish "Kulhydra|t" was cut); `.seg.wrap2` choice buttons wrap instead of overlapping; `.seg button small` 13.5 px;
  password box styled; Add food button row fits at 320 px. Data: Persian sugar ≤ carbs / satFat ≤ fat (sohan, nabat), new
  everyday portions, English "Hot chocolate / cocoa".
- **Bug hunt 0.20.2 (owner: "run some bug finders and fix the bugs"; 3 finders: shell+Progress+Settings / Train / Food+data;
  every bug reproduced, fixed, re-run with their scripts; test t52 en/da/fa):** Backup import counts food / weigh-ins /
  workouts in the file AND on the phone and shows both in the "Replace everything?" question; a file with none of them is
  REFUSED while the phone has data (an empty export from a fresh install wiped everything). Language switch reopens Settings
  after the reload (`sessionStorage.reopen`). Persian `t()`: FSI…PDI (`iso()`) segments are left alone (backup paths were
  cut up) and a signed() number + unit is wrapped as one ("kg +۱۱٫۴" fixed); arrows in fa.json / target link point left.
  Text ≥ 13.5 px: Logbook `.lbl small`, `.delta`, check-row / field small, tab names, macro lines, "kcal" after numbers,
  own-food form; `.btn-pair` backup buttons wrap. Target: burn text names the workout bonus; gap rounded to 10.
  Train: "Do now" taps locked; "Save as routine" never duplicates (rid checked against existing routines); exercise picker
  "Show all {n}" (was cut at 80); 1-rep max (`est1rm` in core.js, also Tools) caps reps at 12 (a 30-rep set guessed +100 %);
  1RM % table steps of 0.5 kg under 40 kg; rest countdown kept in localStorage `lifestyle.rest` {end,total} and resumed after
  a reload when a workout is running; celebration pop-up ignores background taps for 400 ms; activity minutes ≤ 600; sport
  grid 3 columns (4 from 480 px), rest row + Next rows wrap. Food: saved-meal + lock per meal id (`mealLock`, the list is
  redrawn after an add, so the 2nd tap hit a NEW row); search: whole-name bonus (+100), English head word first, Persian
  dish TYPE words («نان», «کباب») still show Persian breads / kebabs; past-day supplements: habitLog rows keep `p`
  {id: product key} (stamped at every tick TODAY and when the product is changed in the setup sheet, `stampToday`), so a
  later product switch / switching an item off never changes an earlier day, while today always follows the current
  setting (rows without `p` use today's choice); chain names typed in Persian (`FA_CHAIN` in data.js: «بیگ مک», «برگر کینگ»,
  «مک‌دونالد», «مکس»...); search words: no "bagel" on Spandauer, "ground beef" on minced beef, no "frikadeller" on mince,
  yatimcheh «سیب‌زمینی» with ZWNJ; amount sheet: only the chip matching the box is "on" (`data-v`), "12abc" / "1e3" refused;
  dish sheet title follows a rename; recipe builder says when the finished weight can't be used (10-50,000 g).
- **McDonald's + Burger King with full numbers, 0.21.0 (owner: "find the McDonald's menu and add ... many of the Danish things ...
  it only added the kcals, no vitamins, no proteins"):** chain items used to have kcal only (per-portion rows had no macros; a
  few per-100 g ones had kcal + borrowed micros but no protein/carbs/fat). Now `tools/foods/chains-dk-research.json` (every number
  with its evidence) → `tools/foods/chains_dk.py` (+ the item list `chains_dk_items.py`: names, section, portion label, icon,
  `like` Frida foods [[id, share]] for vitamins & minerals) → `tools/foods/chains-dk.json` → takeaway.py (fills micros + missing
  sugar/satFat/fibre/salt from `like`, sodium = salt × 400; chain items replace research items with the same id) → takeaway.json.
  Run: `python3 tools/foods/chains_dk.py && python3 tools/foods/takeaway.py && python3 tools/foods/everyday.py`.
  76 items, all per portion (`unit: 'portion'`), `how` shown in the Sources sheet (`chainNote` in data.js): **dk-meal** = whole
  McDonald's Denmark menu (8 official menu pages: Big Mac, QP, McFeast, McBacon, Big Tasty Bacon, Cheeseburger with Coca-Cola Zero;
  McChicken, McCrispy with Sprite Zero; medium fries); **dk-menu** = burger = menu − medium fries − zero drink (checked against the
  Danish product-card kcal, ±max(6, 2 %)); **dk** = Danish product page (Coca-Cola 170 kcal, Coke Zero, strawberry shake medium);
  **official** + `country` = McDonald's SWEDEN (menupedia.se copy of McDonald's Sweden's table, reviewed 29 Oct 2026: hamburger,
  Filet-O-Fish, McWrap, fries S/M/L, McNuggets 4/6/9/20, dips, McFlurry, sundaes, shakes S/M/L, McCafé muffin/cookie/donuts; same
  Nordic menu: SE medium fries 327 kcal = the DK menu − card gap) or Burger King NORWAY (official "Næring & Allergiguide" PDF
  02.12.2026, bknoorderingstorage.blob.core.windows.net/assets/NutritionalInfo.pdf; its Double Whopper row repeats the Whopper's
  protein: fixed to 29 + 20 g extra patty). Sweden gives no fibre: fries fibre 3.5 g/100 g (fddb) × weight; others from `like`.
  mcdonalds.com refuses automated reading (403): Danish values were taken from search-result text only — never bypass it.
  Old ids kept; `oldG` = grams of one portion for items that were per 100 g (McFeast 254, fries S 80 / L 150, McFlurry 185).
  `upgradeChainRows()` (data.js, kv `chainFix` = 1, run at start in app.js): diary rows + saved-meal items of chain foods whose
  `n` has no protein get the food's full `n`; grams → portions (grams / oldG × 100). Browse → Takeaway shows headings per brand +
  section (`TK_TITLE`: burgers / chicken, fish & veggie / menus / fries, nuggets & dips / desserts & shakes / drinks). Food icons
  per item (`icon`). The photo AI's search gets per-portion fields for per-portion foods. Persian names in foods-fa.json
  ("Big Mac (مک‌دونالدز)"); FA_CHAIN adds «مک‌فلوری», «کوارتر پوندر». New portion labels in portion-keys.json; Sweden/Norway/
  Denmark in dynamic.json. Test t53 (en/da/fa).
  Persian (same release): micros for batches 6-8 (23 dishes, `persian-micros-D.json`, rebuilt recipes match the stored macros
  within a few %) + batch 9 (`persian-research-9.json`, `persian-micros-E.json`, 119 dishes): makaroni, tas kabab, khoresh bamieh,
  ghalieh meygoo (the two recipes differ: 128 vs 92 kcal/100 g, said in the note), khoresh rivas, dolmeh kalam (2 recipes each,
  maths in scratchpad p9/mains/calc9.py, not kept). STILL TO DO Persian: pashmak, lavashak, sweet ajil, halim bademjan, kaleh
  pacheh, keshmesh polo, shishlik, kabab bakhtiari, ash-e doogh, sosis bandari, naz khatoon, ash-e mast, kuku loobia sabz,
  cake yazdi, nan-e keshmeshi, nan-e gerdooee.
- **STANDING RULE (owner, 0.22.0): EVERY food has fibre + vitamins & minerals, not only kcal/protein/carbs/fat** ("always
  remember that every food in our database should have fibers and the vitamins besides the 3 big ones"). Any new food source
  must bring them or get them borrowed. How (0.22.0): `tools/foods/like_match.py` picks a similar Frida food (name words incl.
  Danish compounds + SYN word map, then protein/carbs/fat energy split + kcal; no alcoholic like foods; macro-closest fallback);
  `tools/foods/like_fill.py` (run after off_dk.py / takeaway.py / persian.py / coffee.py) writes `l` (Frida id) into every
  off-dk.json product and `data/foods/like-map.json` {key: Frida key} for the ~200 Frida/takeaway/Persian foods with gaps
  (OVERRIDE / OVERRIDE_DA = hand-checked picks; NOFILL agar, sorbitol; spirits and ~0 kcal drinks skipped: real values ≈ 0).
  The app (`borrowNutrients` / `fillFrom` / `likeFor` in data.js) fills ONLY missing values, scaled by kcal (½-2×; sodium from
  the label's salt; fibre ≤ carbs), marks them `f.est` + `f.likeKey` (amount sheet: "Fibre, vitamins & minerals estimated from
  a similar food: X") and keeps the own numbers in `f.label` ("Numbers wrong? Save my own copy" saves label values only). Own
  foods store `like` (scanner form + photo labels; older own foods get one picked at start). Test t54 (en/da/fa).
- **Photo AI reads packages + nutrition labels, 0.22.0 (owner: "scans the name of the food and finds it in the database ...
  take pictures of [the] calories ... it puts it in and finds the picture"):** new tools in js/ai-food.js: `search_products`
  (shop products + own foods, brand + name), `lookup_barcode` (own → shop list offline → Open Food Facts online, only the number
  sent), `ask_photo` (ONE extra photo in the chat, e.g. the label: take / gallery / skip; sent back as an image tool_result —
  ai.js runLoop passes `{blocks}` through), propose_meal `label` item {name, brand, per_100g (kcal not kJ; checked: ≤ 900 kcal,
  p+c+f ≤ 100.5 g), pack_g, serving_g, barcode} → on Add it is saved as an own food (`saveLabelFood`: same barcode or
  name + brand updates instead of copying; pixel icon from `suggestIcon`; `fromLabel: true`; `like` for vitamins) and logged.
  Proposal rows say "Shop product" / "Your own food" / "Read from the label · saved to My foods". food_list skill has the
  Danish/Persian label words. Camera hint mentions packages and labels.
  Persian batch 10 (`persian-research-10.json`, `persian-micros-F.json`, 125 dishes): kuku loobia sabz, sosis bandari, cake
  yazdi, nan-e keshmeshi, nan-e gerdooee, ash-e mast (less sure). Rejected: naz khatoon (sources disagree on what it is),
  halim bademjan (no oil amount), ash-e doogh (pages gone/blocked). STILL TO DO Persian: pashmak, lavashak, sweet ajil, halim
  bademjan, kaleh pacheh, keshmesh polo, shishlik, kabab bakhtiari, ash-e doogh, naz khatoon (pick one recipe type).
- **Scanner flashlight, 0.22.1 (owner: "the flash does not work ... it gives an error when I try and turn it on"):** js/scan.js
  `setTorch(track, want, log)` tries 3 ways (`applyConstraints({advanced:[{torch}]})`, plain `{torch}`, ImageCapture nudge + advanced);
  when the opened camera has no light or all 3 fail, a tap tries the phone's OTHER back cameras one by one (phones with 2-4 back
  lenses: the light belongs to the main lens; only one camera open at a time), keeps the one whose light works and remembers it
  in localStorage `lifestyle.scanCam` (next scan opens it first; a failing saved id is dropped). Switching off that fails
  restarts the camera (a closed camera's light is always off). When nothing works: toast + a box "What the phone said" (app/
  Chrome version, camera labels, every error) for a screenshot. Can't be checked on a real phone from here: test t55torch fakes
  2 cameras (`--use-fake-device-for-media-stream=device-count=2`) + refused calls (lens / plain / none / off, en/da/fa).
- **Updates load by themselves, 0.22.2 (owner's screenshot still showed 0.22.0's flashlight message days after 0.22.1):** the
  app only looked for a new version at a cold start and then showed a 9 s "Tap to reload" toast, and Android keeps the app
  (WebView) alive for days, so phones stayed old. Now (js/app.js): coming back to the app looks for an update (at most every
  10 min, and every 6 h while open); a found update reloads by itself when the user came back within the last 8 s, hasn't
  touched the screen yet, no sheet is open and no box is being typed in (at most one automatic reload per 10 min,
  localStorage `lifestyle.autoReload`; the tab is kept via sessionStorage `reopen` 'tab:food' etc.); otherwise the toast.
  Settings → About → "Check for update" now loads a found version at once (`updateNow()`). Test t56update (fakes releases by
  changing sw.js VERSION in a copy of the app, page.clock for the waits).
- **0.23.0 (owner: "start adding a bunch of food ... other fast food chains ... 7-Eleven and MAX ... Peruvian foods ...
  supplements you can buy in Denmark that have a barcode ... train the AI as best and as hard as you can ... check for bugs"):**
  - More chains (`tools/foods/chains-more-{max,7eleven,burgers,cafes,pizza}.json`, read by takeaway.py; every number with its
    evidence): MAX 68 items (full menu), 7-Eleven 24 + Circle K 44 (`how: 'label'` = read from a package, 'estimate' = recipe
    maths), Subway 41, Starbucks 34, Five Guys 33, Domino's 10, Carl's Jr. 44, Lagkagehuset 47, Emmerys 37 → takeaway.json 518
    items. Items without published micros borrow them (TWIN = the same item at another chain / `like` Frida foods). `old: true`
    items stay findable by search for old diary rows. Portions down to 0.1 (`portionNum`: ⅛ ⅙ ¼ ⅓ ½ ⅔ ¾), pizza chips
    "1 slice (⅛)" / "2 slices (¼)" / "½ pizza" / "1 pizza".
  - Search: brand words are never food words (`chainWords`, `isBrandOf`, BRAND_ALIAS, BRAND_STOP; Persian brand names FA_CHAIN /
    FA_BRANDS); a chain item gets a 130 penalty unless a chain word is typed (plain "wrap", "burger", "latte", "cola" first);
    words in parentheses only +10; ranks counted without chain items. Persian chain names: 373 in foods-fa.json.
  - Sports nutrition with barcodes (`tools/foods/sport-dk-research.json` → `sport_dk.py`, run after off_dk.py and before
    like_fill.py; label vitamins in `v`): 149 protein bars / shakes / powders / energy drinks sold in Denmark added to
    off-dk.json (`x: 'sport'`, GS1 check digit, Atwater check) → the scanner finds them offline.
  - Supplement catalogue (`tools/supplements/dk-supplements.json` → `tools/supplements/build.py` → `data/supplements.json`: 99
    products, 104 barcodes, source per product; kinds multi / other): Water & supplements setup → "Ready-made supplements"
    search (`searchPills`) + scan a supplement's barcode (`offerSupplement`: asks "Your Vitamins are X. Use Y instead?",
    "Replace / Keep both" for a second item with the same name (`showBrand`), "already on your list" toast, a FOOD barcode is
    refused). Past days keep their product (`keepPast` stamps `p` before a Replace). More than 2 ticked → "incl. N supplements".
  - Peruvian food (owner's new cuisine): `tools/foods/peruvian-research-{a,b,c}.json` + micros + da/fa notes →
    `tools/foods/peruvian.py` (Atwater check incl. 7 × alcohol) → `data/foods/peruvian.json`, keys `pu:<slug>`, Browse category
    "Peruvian food" with headings per kind (main / soup / starter / street / side / bread / sweet / drink), sources sheet like
    the Persian dishes, Persian names (`fa`) shown in the Persian app. 44 dishes: lomo saltado, ají de gallina, arroz con pollo,
    arroz chaufa, tallarín saltado, tallarines verdes, seco de res, estofado de pollo, cau cau, tacu tacu, arroz tapado, rocoto
    relleno, arroz con mariscos, sudado de pescado, pollo a la brasa, jalea mixta, sopa criolla, chupe de camarones, aguadito,
    caldo de gallina, ceviche, causa limeña, papa a la huancaína, solterito, anticuchos, salchipapas, papa rellena, yuca frita,
    cancha, salsa criolla, empanada, pan francés, picarones, suspiro a la limeña, mazamorra morada, arroz con leche, arroz
    zambito, alfajores, King Kong, crema volteada, turrón de Doña Pepa, chicha morada, pisco sour, Inca Kola.
  - Persian batch 11 (`persian-research-11.json`, `persian-micros-G.json`, 136 dishes): torsh-e tareh, kabab koobideh morgh,
    kalleh gonjeshki, gheymeh nesar, khoresh gojeh sabz, kal kabab, naz khatoon (the eggplant type), ab havij bastani, sharbat
    albaloo, nan-e komaj, nan-e shirmal. STILL TO DO: pashmak, lavashak, sweet ajil, halim bademjan, kaleh pacheh, keshmesh polo,
    shishlik, kabab bakhtiari, ash-e doogh.
  - Photo AI (packages): guide v5 + label rule (a readable label beats a shop entry unless kcal/protein/carbs/fat agree within
    5 % or 1 g); `labelNutrients` refuses kcal that doesn't fit 4P + 4C + 9F + 2 fibre + 7 alcohol (max(30, 25 %)) and
    non-number values. Package run b2 (20 products in scratchpad pk/, not kept): right product 20/20, labels fully right 15/18.
  - Bug hunt (3 hunters: supplements / food data + search / shell; every bug reproduced, fixed, re-run by a separate checker;
    tests t55food, t55supp en/da/fa): see the items above, plus: photo camera stops when the sheet closes during start-up
    (also ask_photo's camera); a backup whose workouts lack items/sets lists is refused (it locked the app); a screen that
    fails to draw shows "Something went wrong" + Settings and the tab bar stays; "1 workout" grammar via tn(); "Save my own
    copy" keeps the label's extra vitamins (sodium dropped when salt changed); `suggestIcon` takes a food keyword in the name
    before a flavour word (skyr vanilje = yogurt, not ice cream); Persian extra PDI after number+unit; Emmerys piece weights.
- **Bug hunt 0.19.0 (2 hunters):** a tap inside a sheet in its first 350 ms is ignored (capture handler on the sheet wrap:
  the 2nd tap of a double tap logged Recent foods / copied yesterday / switched tool options); own recipes keep `recipe` in
  customFoodRow (½ recipe chips); Vitamins & minerals amounts `.num` (Persian order); food + shop search read Persian digits
  (normDigits on the query and on Persian names); Add food tabs: WHOLE words, never hyphenated (owner: "just give it the full word and
  make it dragged out"): `white-space: nowrap`, clamp(13.5px, 3.8vw, 16px), the `.tabs` row scrolls sideways when too narrow (320 px Danish); `.x` flex none (44 px with long titles); Persian Logbook `.tag`/`h3`/`.popup h2`/`.ex-title` in
  Vazirmatn; ring label wraps (max 76 px); habit rows wrap on narrow phones; "Edit this food" keeps 1,200 g (numK); recipe ✕
  double tap guard; Tools water button hidden above 50 glasses; heart-rate resting-pulse warning once per value; 1RM % table
  numbers under their headers in Persian; shop data p+c+f > 100.5 g dropped (22,786) + names trimmed after the 80-char cut.
  Train/shell: "Done" and steppers have a 450 ms tap lock, Start workout too; onboarding keeps the profile goal + "Hard
  physical job + training" (1.9); celebration names isolated (FSI…PDI); Persian number+unit uses a no-break space. Test t47.
- **Calorie coach + weekly report, 0.14.0 (`js/coach.js`):** real burn = average intake on fully logged days (≥ 800 kcal)
  over the last 21 days − best-fit weight slope (least squares through the window's weigh-ins, `fitLine`) × 7700 kcal/kg;
  needs ≥ 10 logged days + ≥ 3 weigh-ins spanning ≥ 10 days (else a "learning" card says what is missing). Clamped
  1200-5000. Suggested goal = burn + pace × 7700 / 7 − average workout bonus (the app already adds half of burned kcal on
  workout days), ≥ 1200, loss ≤ 1 % body weight a week. Weekly check-in card (highlighted) when a new Monday started and the
  suggestion differs ≥ 50 kcal: "Use X" (sets kcal; protein kept, fat 25 %, rest carbs) or "Keep" (asks next week).
  `settings.coach` {pace, goalKg, burn, checked (Monday), hidden (Monday of hidden report)}; coach sheet (pace chips + goal
  weight 30-300) from the card or Settings → Daily goals. Body weight card: smoothed trend (EMA 10 %/day, display only;
  it lags ~10 days, so never used for maths) + "On track to reach X kg around <date>" (fitLine over 28 days). Weekly report
  card on Progress (last Mon-Sun until "Hide"): avg kcal + protein on logged days vs goal, days logged, weight pace
  (fitLine over that week + 2 before), workouts/activities/kg lifted, best lift (biggest e1RM gain vs before, ★ new best),
  water-goal days, one rule-based tip (`tipFor`). Test t38 (24 seeded days: burn ≈ 2,500).
- **Vitamins & minerals for Persian + takeaway dishes, 0.13.1 (owner: "calculate the vitamins of the things that do not
  have vitamins... find what the Persians are made of"):** `tools/foods/persian-micros-A.json` (batches 1-2) and `-B.json`
  (3a/3b/3c/4), merged by persian.py (`setdefault`: macros are never changed; `microNote` shown in the dish's Sources
  sheet). Computed by re-running the SAME recipes/grams/cooked weights as the macros with full USDA SR Legacy/FNDDS
  nutrients (scratchpad `micros_A.py`, `micros_B.py`); US-enriched flour/rice/pasta swapped for unenriched twins; added
  cooking salt NOT counted (no recipe states it; notes say real sodium is higher). Gaps filled with stand-ins only for the
  missing nutrients (lamb shoulder 172496, ground lamb 174370, cooked lima 169956, rib-eye 173393, basil 172232 for mint,
  apple for quince); pomegranate molasses = USDA pomegranate juice 167787 × sugar ratio (5.6–6.0, "estimate"). A
  nutrient is left out (no data, not zero) when > ~10 % of the dish lacks it. 84 of 85 dishes (faloodeh: no close food).
  Takeaway: `tools/foods/takeaway-micros.json` (73 of 74 weighed items) = closest Frida dish, scaled by energy density
  (0.75-1.33), some built from 2-4 Frida parts (kebab mix, plates, hotdogs); merged by takeaway.py. Chain items per
  portion have none (no weight). Also: the Vitamins row says "💊 Solaray Spektro added to the vitamins" once ticked and
  Food's link reads "Vitamins & minerals · incl. Spektro ›" (owner thought ticking "didn't work": it was invisible).
- **Owner's multivitamin, 0.12.5 ("this is my vitamin... when I click the vitamin, in the widget and in the app, put it in
  the vitamins"):** `PILLS.spektro` in js/habits.js = Solaray Multi-Vita-Min Spektro, 1 capsule, read from the owner's label
  photo (minerals matched to names by %RI because the photo's columns were shifted). Every tick of the built-in Vitamins
  item (app or widget — widget taps land in the same habitLog count) adds one capsule to that day's Vitamins & minerals
  sheet on Food (`pillsOn(date)`; biotin, B5, copper, manganese, chromium shown under "Only from your supplements").
  Vitamins item field `contents`: undefined/'spektro' = Spektro, 'none' = just tick (switch in the setup sheet,
  "What's in it"). Also fixed: the Vitamins & minerals rows had no spacing (CSS targeted `.mr`, code used `.mrow`).
- **Bug hunt 0.12.3 (owner: "run some debugs... find bugs... fix them"; 3 hunter agents Food / Train / Progress+shell,
  every bug reproduced, then fixed and re-checked in t32):** double taps can't double-act (Add food, Log again, own-food
  Save, Start workout — also refuses a 2nd running workout —, Finish workout; closing sheets ignore taps); confirmBox
  resolves false when closed with ✕/Back (answer is given BEFORE closing); long one-word names never widen the page
  (`.view` grid `minmax(0,1fr)`, `.row .grow` min-width 0, `.nm` overflow-wrap); missing macros show "–" (chain items:
  only kcal); per-portion chips "½ portion / 1 item / 2 portions"; own food: no negatives, ≤ 900 kcal, ≤ 100 g macros;
  deleting/editing an own food redraws the open list (`redraw` passed to amountSheet); a 2nd "Numbers wrong?" edits the
  existing copy, findByBarcode takes the newest; shop servings ≥ 400 g ignored (a pack, not a serving; also off_dk.py);
  future set changed via its pill shows its own numbers; kg/reps typos refused ("o5" was 0 kg); past workouts show the
  renamed own exercise; 1-rep-max chart and Strength skip bodyweight days of weighted lifts; "See all" list closes after
  a delete; removing a DONE set asks; week chart "over" uses the day's budget incl. earned kcal; sw.js install is
  all-or-nothing (3 tries per file; a failed update keeps the old complete copy) and falls back to any cached copy;
  drawings "downloaded" marker moved from IndexedDB kv (went into backups) to localStorage + cache count check;
  IndexedDB onversionchange (reload) / onblocked (message); restored backups don't trigger "updated to"; Android Back:
  closing the last sheet by tap removes the spare history entry (`skipPop`), widget actions close open sheets
  (`closeAllSheets`); weight widget change only when it really spans 4 weeks; all chips/round buttons/seg buttons ≥ 44 px,
  small labels ≥ 13.5 px. Persian tab: meal filter chips (All, Breakfast, Lunch & dinner, Starters & sides, Desserts,
  Snacks & tea time, Drinks, Delicacies & festive), `meals` per dish from MEALS in persian.py (a dish can be in several).
- **Small fixes 0.11.1 (owner said yes to the bug-check leftovers):** every delete asks first (`confirmBox`: weigh-in,
  food entry, routine, workout, activity, own food, own exercise). Week charts on Progress are full width, one under the
  other (day buttons ~40 px wide x 52+ px tall at 360 px; side by side they were ~15 px wide). Own exercises: the info sheet
  has "Change" (name, body part, equipment; same record, so history follows the new name) and "Delete" (soft delete:
  `deleted: true` on the customExercises record → `hidden`; past workouts keep it; it is taken out of routines).
- **Food search:** shows a short "everyday foods" list by default (what Danes normally buy), with an
  "All foods" switch for the full Frida database and an automatic fallback when nothing matches.
- **Barcode scanner (owner's choices, 0.8.0):** Add food → "Scan". Camera reads EAN/UPC (phone's
  BarcodeDetector, else bundled ZXing `js/lib/zxing.min.js`, Apache 2.0) → own foods first (offline) → Open
  Food Facts API (ODbL, credited; only the barcode is sent) → form to check/type the Danish label lines per
  100 g (Energi kcal, Fedt, heraf mættede, Kulhydrat, heraf sukkerarter, Kostfibre, Protein, Salt) + package
  size + suggested pixel icon (changeable) → saved in `customFoods` with `barcode`, `brand`, `icon`, `pack` →
  amount in grams with ½/1 package buttons. Not found = type once, barcode remembered. Empty field = no data.
- **Exercise animations:** the two drawings loop as an animation (tap to pause). They are "muscle relaxed"/"muscle tensed", NOT reliably start/end (squat: relaxed = bottom), so never label them start/end. Only exercises with
  two drawings can animate; the rest show the muscle diagram.
- **Exercises without a real drawing (0.9.6):** show the red front/back muscle picture (thumbnail + info). Stick figures
  (0.9.1–0.9.5) were DROPPED by the owner, and generated "muscular figures" built in code (pose from photos → 3D
  ellipsoid figure, 3 rounds, `docs/layout/0.8/new-figures-*`) were rejected as "very bad" — do not bring either back.
  Switching Claude models does not help (no model here can draw). Plan agreed in principle: the OWNER generates
  pictures with ChatGPT's image tool from prompts Claude writes (owner explicitly allows AI pictures for exercise
  drawings, unlike the old "no Canva AI" logo rule); Claude cleans/aligns them and adds them. Test (Lateral Raise -
  With Bands, 0.9.7) matched the style well. Workflow: `tools/exercises/make_prompts.py` → `chatgpt-prompts.json`
  (one prompt per exercise still without a picture, most common first, batches of 20; the owner attaches
  `docs/layout/0.8/chatgpt-style-reference.png`). Owner sends back ONE image per exercise (same man twice: LEFT
  start, RIGHT end) → `python3 tools/exercises/add_picture.py <image> <extra id>` (splits at the gap, aligns both by
  the feet, greyscale, `drawings/gpt-*.png`, registers in `extra-drawings.json`) → check the overlay, bump, test, push.
  `data/exercises/aliases.json` ({extra id: drawn id}, 169 checked pairs like "Barbell Curl" = "Biceps Curls with
  Barbell"): such extras are hidden from lists and borrow the twin's drawing (no prompt needed). Every exercise info
  shows the "Muscles worked" front/back body + list with plain-words locations.
- The owner is not a programmer: explain in plain language; give how-to steps for Android (or
  Windows/Mac), never as a presentation.

## Data stored in this repo ("memory")
- `data/exercises/exercises-drawn.json` — 293 exercises (name, muscles, equipment, steps); 269 have two
  drawings (start = `-relaxation`, end = `-tension`) in `data/exercises/drawings/*.svg`.
  Source: Everkinetic (github.com/everkinetic/data), **CC BY-SA 4.0** — the app needs a credits screen
  naming Everkinetic, and modified drawings must stay under the same licence.
  More Everkinetic drawings exist in the Everkinetic repo's `src/` folders (same artist, same licence) that were never in
  `dist/svg`: `tools/exercises/add_everkinetic_web.py <clone>` added `src/images-web` PNGs (`drawings/ekw-*.png`,
  greyscale, first + last position) to 18 exercises that had none (0.9.4). `src/images-png-unknown` has 99 unnamed
  groups (kettlebell, Olympic, abs...): identified by eye and matched in `tools/exercises/everkinetic-unknown-mapping.json`;
  `add_everkinetic_unknown.py` imports the high/medium matches (0.9.5: 78 exercises, `drawings/eku-*.png`) into
  `data/exercises/extra-drawings.json` ({extra id: [files]}), loaded by data.js. A single drawing shows as a still picture.
  The rest (~630) show the muscle picture until better drawings exist (see "Exercises without a real drawing").
  Data quirks handled in `js/data.js` loadData: ids `smith-machine-incline-bench-press` and `smith-machine-dead-lifts`
  appear twice (empty copy + drawn copy → keep the drawn one); 0-drawing drawn entries are `hidden` from lists but
  kept in `exById` (saved routines use them); `tate-press` reuses the band rear-fly drawing 0020 → treated as no drawing.
  Drawings that fail to load (offline before first download) fall back to the muscle picture.
  Picture check (0.9.9, 3 checker agents): ekw "Standing Triceps Extension" really shows a low-pulley ROPE overhead
  extension → moved to extra `Triceps_Overhead_Extension_with_Rope`; ekw "Wide Grip Lat Pull Down" is behind-the-neck →
  moved (reversed) to `Wide-Grip_Pulldown_Behind_The_Neck`; balance board, eku 444 and 566 use one frame (second frame
  at another size/angle); order swapped for front raises, dumbbell raise, one-arm standing triceps ext., eku 553, 740.
  eku-384 (floor press) was fixed with `tools/exercises/fix_pair.py eku-384a.png eku-384b.png 1.45 0 40` (stray arc +
  size) — re-run it after any re-import. `add_everkinetic_unknown.py` keeps non-eku entries (gpt-, moved ekw-).
  ChatGPT GRID prompts (owner's idea: few big pictures): 20 exercises per picture (5 rows x 4 cells, left→right,
  top→bottom; man twice per cell, LEFT start/RIGHT end) → 23 pictures in 5 batches, all in
  `docs/chatgpt-picture-prompts.txt`. 92 per picture was tested and rejected: ~100 px men trace into broken blobs
  (`docs/layout/0.8/picture-size-test.png`); ~220-300 px trace cleanly. `make_grid_prompts.py` → `chatgpt-grid-prompts.json`;
  `add_grid_picture.py <image> <picture nr> [--dry]` cuts rows + cells, aligns both positions by the feet, runs
  `add_picture.check()` (colour, missing figure, size mismatch, tiny, identical frames), traces each into clean SVG
  lines (`trace.py`, `pip install potracer`) → `gpt-<id>-1/2.svg`, writes `<image>-review.png` — always LOOK at it:
  the checks can't tell a wrong exercise.
  The cutter also removes stray bits of the neighbouring figure (`drop_edge_bits`: blobs touching the cut;
  `drop_specks`: small blobs outside the main figure; also bits of the neighbouring CELL at the outer edges). Cell cuts
  go in the middle of the widest empty gap (full-resolution ink). `--skip 0,5` = cells with the WRONG movement (not added;
  put them in `tools/exercises/redo.json` with a clear START/END description → one fix-up picture at the end);
  `--reverse 17` = end position drawn on the left. SVG coordinates are whole numbers (~19 KB each, ~9 KB gzipped).
  ChatGPT sometimes STACKS a pair (top = start, bottom = end): detected automatically (gap search inside the ink box);
  `--stack 4` forces it when the two men nearly touch. Neighbouring drawings may overlap (no straight empty line): every
  connected ink piece goes to the cell / position where its CENTRE is (`blobs_of`), with a fallback that splits around
  the two biggest pieces when a "gap" was a thin spot inside one man. `--force 3` adds a cell flagged by a check after
  you looked at it (lying men are "very small"; lying -> sitting is "different sizes").
  Before importing, build a labelled pair sheet and compare EVERY cell with its name (wrong movements: ~4 per 100).
  `--top 2,16` = hanging exercises (pull-ups, rings, rope): the pair is lined up on the BAR (longest horizontal ink line
  in the top 40%), not the feet, otherwise the bar jumps and the man stays still.
  Checking (0.9.13): big labelled sheets per picture (START blue / END green + how-to text) -> one checker agent per 2
  pictures, then Claude looks at every flagged cell. ChatGPT gets Olympic lifts (clean, snatch, jerk) and band/chain
  powerlifting variants wrong very often (draws a deadlift or "standing empty-handed").
  Imported so far: Pictures 1-17, 19-22 (0.9.10-0.9.13; 358 exercises). The owner's batch "17-21" really was groups 17,
  19, 20, 21, 22 (picture 18 and 23 were never made; checked by content, not by the owner's numbers: ALWAYS match a
  picture to its group by what is drawn). 61 wrong ones are in redo.json; `make_redo_prompts.py 18,23` turns them into
  fix-up pictures 24-27 (added to chatgpt-grid-prompts.json, same 5x4 grid) and writes docs/chatgpt-last-prompts.txt
  (18, 23, 24-27). Pictures 1-10 were cut with older cutter versions and checked; only Picture 11's three hanging
  exercises were re-cut (DRAW_VERSION 3).
  0.9.14: pictures 18, 23 and fix-ups 24-27 imported (85 more; fix-ups 24-27 mostly right now, Olympic lifts included).
  Cutter: one-exercise pictures (cols = min(4, ids)); a straight cut when a band/cable JOINS the two men into one ink
  piece; `--solo 14` keeps only the man (drops a stray ball drawn between cells). 17 still wrong -> redo.json -> fix-up
  PICTURE 28 (`make_redo_prompts.py` now keeps sent fix-up groups, only uses ids without a drawing, numbers new ones
  after the highest group). After 28: only exercises whose drawing failed twice+ remain; they keep the muscle picture.
  0.9.15: Picture 28 imported (15 of 17). `--keep 3,5` keeps each man's height as drawn (jumps stay in the air instead of
  being put down at the feet). The ChatGPT drawing project is DONE: every exercise has a drawing except Plyo_Push-up and
  Bear_Crawl_Sled_Drags (failed twice; they keep the muscle picture; redo.json still has their descriptions).
  Picture audit 0.9.16 (owner asked): every visible exercise with a drawing (820) rendered on labelled sheets
  (`scratchpad` script: name + id + first how-to step + both drawings), split over 6 checker agents so no exercise is
  checked twice; every file was also load-tested in the browser (0 broken). 59 flagged; Claude looked at all 59:
  26 really wrong/same -> removed from extra-drawings.json (gpt files deleted; eku Tuck_Crunch set to confidence "low" in
  the mapping) and added to redo.json -> fix-up pictures 29 (20) + 30 (9, with Tate Press, Plyo Push-up, Bear Crawl);
  5 reversed -> order swapped in extra-drawings.json (no DRAW_VERSION bump needed: no file content changed);
  d:pullover-stability-ball-weight's original 0098 is really a lat pulldown behind the neck -> WRONG_DRAWING, but
  KEEP_LISTED in js/data.js keeps it in the lists (no twin) with the muscle picture. 26 minor flags kept on purpose
  (original artist's plates cut at the edge, equipment popping in one frame, small view changes).
  0.9.17: fix-up pictures 29 + 30 imported (25 of 29; checked by 2 agents + Claude). Only 5 exercises without a drawing:
  Dumbbell_Lying_Supination, Pallof_Press, Around_The_Worlds, Snatch_Shrug (in optional fix-up PICTURE 31) and
  d:pullover-stability-ball-weight (no x: entry to draw for). Pictures sent in the middle of a
  running turn are NOT saved as files (only shown inline): ask the owner to send them again in a new message.
- `data/exercises/exercises-extra.json` — 876 more exercises, text only (81 cable, 170 barbell, 123
  dumbbell, 67 machine...). Source: github.com/yuhonas/free-exercise-db (public domain). It also has
  photos (`https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/<id>/0.jpg`), but
  the owner does not want photos. Auto-converting photos to drawings was tried and looks bad.
- `data/muscle-map/muscle-map.json` — polygon shapes for a front/back body, keyed by muscle. Viewbox
  roughly `0 0 1000 1955` (front) / `0 0 1000 2200` (back). Source: react-body-highlighter (MIT).
- `data/foods/foods.json` — all 1,390 foods from Frida, the Danish Food Composition Database v6.1 (DTU),
  **CC BY 4.0** — the app must show the credit line stored in the file's `source` field. Per 100 g:
  kcal, protein, carbs, sugar, added sugar, fibre, fat, saturated fat, salt, alcohol, water, vitamins
  A, D, E, K, B1, B2, niacin, B6, folate, B12, C, and sodium, potassium, calcium, magnesium, iron, zinc,
  selenium, iodine, phosphorus. Names in Danish (`da`) and English (`en`). `common: false` marks obscure
  foods (offal, game, infant food...) hidden by default. A missing nutrient means "no data", not zero.
- `data/foods/everyday.json` — 289 everyday foods (friendly Danish + English name, category, typical
  portion, extra search words) pointing at Frida IDs. Built from `tools/foods/everyday.py` (edit there,
  then run it). Sources: DTU "Danskernes kostvaner 2021-2024" dairy and meat reports (their appendices
  list the foods Danes recorded, using Frida IDs), DTU sweets/snacks report food groups, Aarhus
  University "Quick Grocery Dictionary", Forbrugerrådet Tænk basic pantry list. Frida has no skinless
  chicken breast fillet; "Chicken meat, no skin" (id 795) is the closest.
- `data/foods/source/FCDB_6.1_Dataset.xlsx` — the original Frida file (235 nutrients per food), kept so
  more nutrients can be pulled later. Never ship it inside the app cache.

## The app (version 0.29.0)
Plain HTML/CSS/JavaScript modules, no build step, served from the repo root.
- `index.html`, `css/app.css`, `manifest.webmanifest`, `sw.js` (offline cache), `icons/`.
- `js/core.js` — helpers, IndexedDB wrapper, settings, nutrition and training maths.
- `js/data.js` — loads bundled foods/exercises/muscle map/pixel icons; search.
- `js/ui.js` — screen header, cards, bottom sheets, toasts, pop-ups, bars, sparklines, ring, charts.
- `js/view-progress.js` (+ weigh-in, first-launch goals), `view-food.js`, `view-train.js`, `view-settings.js`;
  `js/app.js` = shell (tabs, theme, running-workout bar, rest timer, updates, widget actions).
- After an update the app shows "LifeStyle updated to version X" once (setting `seenVersion`).
- `js/activity.js` — sports list (MET values), burn estimates, Add activity sheet, celebration pop-up.
- `js/scan.js` — barcode scanner, Open Food Facts lookup, own-food form, icon picker.
- `js/native.js` — bridge to the Android app (`window.LifeStyleNative`); does nothing in a normal browser.
- `js/habits.js` — water & supplements tracker (pixel art, Progress tiles, Food card, setup sheet, widget taps).
- `js/target.js` — target weight planner + goal that lowers as the weight goes down (0.20.0).
- `js/ai.js`, `js/ai-food.js`, `js/ai-coach.js`, `js/ai-skills.js` — AI helpers (Claude API with the owner's key), see "AI helpers, 0.19.0".
- `js/fits.js` — "What fits now?" sheet (0.25.0).
- `js/ai-recipe.js` — AI reads a recipe (text or photo) into the recipe editor (0.27.1).
- `js/plan.js` (planned food, 0.26.0), `js/shop.js` (shopping list, 0.26.0), `js/recipes.js` (My recipes on any food, 0.27.0).
- `js/sweat.js` (sweat water + salt), `js/follow.js` (weight now, calories only go down, protein follows weight) — 0.28.0.
- `js/tour.js` — quick tour for new users (picture cards; replay in Settings → About) — 0.29.0.
- `js/program.js` (offline program reader), `js/program-words.js` (exercise-name matcher), `js/program-import.js` (Import a program + check screen), `js/ai-program.js` (AI reader) — see "Gym programs + exercise versions, 0.24.0".

### Android app + home-screen widgets (since 0.7.0)
PWAs cannot have Android widgets, so `android/` is a tiny native app (package `io.github.why5xd.lifestyle`):
a full-screen WebView that loads the live website (screen changes still arrive by pushing to `main`) plus six
widgets the owner approved: Calories left, Macros today, Quick buttons (4x1), Next workout, Body weight, Last 7
days (4x2), Water & supplements (3x2, 0.10.0), Food (1x1: tap → Add food, 0.10.2). No steps widget (owner said no).
  Sizes (owner, 0.10.2): Calories left and Body weight shrink to 1x1 (`w_calories_s`, `w_weight_s`), Water &
  supplements to 2x2 (`w_habits_s`), Quick buttons are 1x4 standing (`w_quick_v`; lying `w_quick` when wider than
  tall). `Widgets.update` reads each widget's size from the launcher options (dp) and picks the layout; providers
  redraw in `onAppWidgetOptionsChanged`. Compact layouts keep the same view ids as the full ones. Downloaded once from `download/LifeStyle.apk` (link in Settings →
About, hidden inside the app); data moved over once with Export/Import backup (WebView has its own IndexedDB).
- Page → app: `LifeStyleNative.updateWidgets(json)` (snapshot from `widgetSnapshot()` in `js/native.js`, read by
  `android/src/.../Widgets.java` — keep field names in sync), `setBars(dark, hex)` (status + bottom button bar
  colours, so in the app the bar follows Light/Dark), `saveFile(name, text)` (backup → Downloads).
- App → page: widget buttons open the app with an action (`add-food`, `relog`, `weigh`, `start-next`,
  `progress`, `food`, `train`) → `window.lifestyleAction(a)` or `#action=a` (`runAction` in `js/app.js`).
- Build: `android/build.sh` (no Gradle; aapt2/javac/d8/apksigner). SDK at `$ANDROID_SDK` (default
  `/home/user/android-sdk`, NOT kept between sessions: install cmdline-tools then
  `sdkmanager "platforms;android-34" "build-tools;34.0.0"`; needs a JDK 17+). Java 8 syntax only (no lambdas).
- Android app version is 1.8 (versionCode 9, 0.26.0: fibre on Macros, tea + coffee tiles on Water & supplements). Before: 1.7 (versionCode 8, 0.17.0: widgets in the app's language via snapshot `L`/`locale`; widget
  names in res/values-da + values-fa). Before: 1.6 (versionCode 7, 0.15.0: `saveAutoBackup(date, json)` → Downloads/LifeStyle/LifeStyle-auto-
  <date>.json via MediaStore (same day overwritten, newest 4 kept, older ones this app made deleted; API < 29: app-specific
  Downloads/LifeStyle). Page: `autoBackup()` in js/native.js runs 6 s after start and 3 s after coming back, when the last
  automatic backup (localStorage 'autoBackup' {date, where}; per phone, NOT in the database/backups) is ≥ 7 days old and
  there is data; `settings.autoBackup === false` switches it off. Settings → Your data: switch, last date + place,
  "Back up now"; older app / browser get a one-line explanation. Test t39 fakes the native bridge.)
  Before: 1.5 (versionCode 6, 0.12.4: Body weight widget shows "· since last" when there are not 2
  weigh-ins in 4 weeks; the snapshot sends `change` (really 4 weeks, so older apps never mislabel) + `changeLast`).
  Before: 1.4 (versionCode 5: widget sizes + Food widget; 4 = widget fixes; 3 = water & supplements
  widget; 2 = camera permission for the scanner + download links open the browser). `NATIVE_LATEST` in `js/native.js` = latest versionCode; older apps get an "Update the Android app"
  button in Settings → About (links to github.com/.../raw/main/download/LifeStyle.apk, opens in the browser).
- Widget/native changes need a new APK: bump `versionCode` in `android/version.properties`, run build.sh,
  commit `download/LifeStyle.apk`, and tell the owner to download + install it over the old one.
- Signing key `android/lifestyle.jks` is NOT committed (gitignored; the owner was sent a copy to keep). The same
  key is needed for every update, or the phone refuses it: ask the owner to upload their copy into `android/`.
  Without it build.sh makes a new key, and the owner must Export backup, uninstall, reinstall, Import backup.
- No emulator here (/dev/kvm missing): widgets can only be checked on the owner's phone. `sw.js` never caches
  `download/`.

### Rules when changing it
- **Never lose user data.** IndexedDB database `ultimateapp`: never delete or rename a store or field;
  add new stores in a higher `DB_VERSION` inside `onupgradeneeded`. Keep old backup files importable.
  DB_VERSION 2 (0.9.0) added `activities`; DB_VERSION 3 (0.10.0) added `habitLog`. Workouts gained optional `kcal`, `bonus`, `cur` and per-set
  `pw`/`pr` (planned kg/reps).
- **Every release:** bump `VERSION` in `sw.js` and `APP_VERSION` in `js/core.js` (same number), and add
  any new file to `CORE` in `sw.js`, otherwise phones keep the old version or miss files offline.
  Then (0.25.0+) run `python3 tools/release/hashes.py` LAST, after every data change: it writes the fingerprints of the big
  files (data, fonts, icons, js/lib) into `const HASH` in sw.js; an update copies a file from the phone's old copy when its
  fingerprint is unchanged (code is always downloaded fresh). A stale fingerprint = phones keep the OLD data file.
  `--check` fails when sw.js is out of date (the suite runs it).
- **Changed exercise drawings:** drawings live in their own cache `ua-drawings-<DRAW_VERSION>` (cache-first). When a
  drawing file is replaced or changed under the same name, bump `DRAW_VERSION` in BOTH `sw.js` and `js/core.js`, or
  phones keep the old picture. `warmDrawings()` re-downloads when the set of drawing URLs or DRAW_VERSION changes.
  Drawing pairs are aligned with `add_picture.align_pair()` (same scale, anchored at the feet, or the bar if hanging);
  `realign_ekw.py` did the ekw pairs.
- The `xp` store and the `seenLevel` key are leftovers from the removed game (versions up to 0.4.1). Keep
  them (never delete stores) but don't use them.
- All paths are relative (the app is hosted in a sub-folder on GitHub Pages).
- Test with a local server (`python3 -m http.server`) and Playwright at phone size before pushing.
- **Testing scope (owner, 16 Dec 2026, from 0.26.1 on):** before a release, test only what is NEW plus the old parts it
  touches (overlaps), NOT the whole suite every time; the owner reports bugs found on the phone and we fix them then.
  Full runs / bug hunts only when the owner asks.

### Hosting status
Live on GitHub Pages at https://why5xd.github.io/UltimateApp/ (repo is public, built from `main` root).
Every push to `main` goes live within a minute or two, so only push tested work.
- Icon sources and the scripts that build/validate `data/food-icons.json` are in `tools/food-icons/`; contact sheet in `docs/food-icons-sheet.png`.
  Run `python3 build.py` then `python3 validate.py` there after editing icons or the mapping.
