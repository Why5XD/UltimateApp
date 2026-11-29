# UltimateApp — project brief

Calorie tracking + gym progress tracking app for the owner's Android phone.

## Decisions made so far
- **Form:** installable PWA (web app added to the Android home screen), works fully offline.
- **Storage:** all user data stays on the phone (IndexedDB). App updates must never wipe it; include
  Export backup / Import backup.
- **Hosting:** GitHub Pages from this repo.
- **Theme:** the owner DROPPED the Solo Leveling / "hunter system" concept (round 1 of the layout work).
  The current app (0.4.1) still has it: glowing-blue look, XP, levels, ranks E–S, daily quests, STR/END/
  VIT/DIS. How much of that to remove (look only vs. all game mechanics) is an open question: see
  `docs/layout-research.md`. Do not add new game features.
- **Food icons:** pixel art (e.g. a pixel apple for apples), 257 icons hand-drawn as 16x16 grids in
  `data/food-icons.json` (icons + food-group map + keyword list).
- **Exercise pictures:** drawn muscular figure (not photos), recolored light-on-dark, shown with a
  front/back body diagram that highlights worked muscles in red. See `docs/exercise-style-preview.png`.
- **Logo:** `icons/icon.svg` (hexagon with double level-up chevron), made by hand as SVG; the PNGs are
  rendered from it. If Canva is ever used, use normal Canva tools only — no Canva AI.
- **Layout / navigation:** the owner finds it hard to get around. A layout redesign is in progress with the
  owner: research, usability check and sketches are in `docs/layout-research.md` and `docs/layout/`.
  Do not change the app's layout until the owner has picked a direction and seen the final mockups.
- **Food search:** shows a short "everyday foods" list by default (what Danes normally buy), with an
  "All foods" switch for the full Frida database and an automatic fallback when nothing matches.
- **Exercise animations:** the two drawings loop as an animation (tap to pause). They are "muscle relaxed"/"muscle tensed", NOT reliably start/end (squat: relaxed = bottom), so never label them start/end. Only exercises with
  two drawings can animate; the rest show the muscle diagram.
- The owner is not a programmer: explain in plain language; give how-to steps for Android (or
  Windows/Mac), never as a presentation.

## Data stored in this repo ("memory")
- `data/exercises/exercises-drawn.json` — 293 exercises (name, muscles, equipment, steps); 269 have two
  drawings (start = `-relaxation`, end = `-tension`) in `data/exercises/drawings/*.svg`.
  Source: Everkinetic (github.com/everkinetic/data), **CC BY-SA 4.0** — the app needs a credits screen
  naming Everkinetic, and modified drawings must stay under the same licence.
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

## The app (version 0.4.1)
Plain HTML/CSS/JavaScript modules, no build step, served from the repo root.
- `index.html`, `css/app.css`, `manifest.webmanifest`, `sw.js` (offline cache), `icons/`.
- `js/core.js` — helpers, IndexedDB wrapper, settings, XP/levels/ranks, daily quests, training maths.
- `js/data.js` — loads bundled foods/exercises/muscle map/pixel icons; search.
- `js/ui.js` — bottom sheets, toasts, pop-ups, bars, charts.
- `js/view-status.js`, `view-food.js`, `view-train.js`, `view-more.js` (Progress + System), `js/app.js` (shell).

### Rules when changing it
- **Never lose user data.** IndexedDB database `ultimateapp`: never delete or rename a store or field;
  add new stores in a higher `DB_VERSION` inside `onupgradeneeded`. Keep old backup files importable.
- **Every release:** bump `VERSION` in `sw.js` and `APP_VERSION` in `js/core.js` (same number), and add
  any new file to `CORE` in `sw.js`, otherwise phones keep the old version or miss files offline.
- XP is a ledger (`xp` store) keyed by `ref`; quests are re-synced from real data, so deleting an entry
  takes its XP back. Ranks: E (lvl 1), D (8), C (18), B (30), A (45), S (65).
- All paths are relative (the app is hosted in a sub-folder on GitHub Pages).
- Test with a local server (`python3 -m http.server`) and Playwright at phone size before pushing.

### Hosting status
Live on GitHub Pages at https://why5xd.github.io/UltimateApp/ (repo is public, built from `main` root).
Every push to `main` goes live within a minute or two, so only push tested work.
- Icon sources and the scripts that build/validate `data/food-icons.json` are in `tools/food-icons/`; contact sheet in `docs/food-icons-sheet.png`.
  Run `python3 build.py` then `python3 validate.py` there after editing icons or the mapping.
