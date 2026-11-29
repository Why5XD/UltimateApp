# UltimateApp — project brief

Calorie tracking + gym progress tracking app for the owner's Android phone.

## Decisions made so far
- **Form:** installable PWA (web app added to the Android home screen), works fully offline.
- **Storage:** all user data stays on the phone (IndexedDB). App updates must never wipe it; include
  Export backup / Import backup.
- **Hosting:** GitHub Pages from this repo.
- **Theme:** dark, glowing-blue "hunter system" RPG look inspired by leveling manhwa. The user levels up
  and ranks up as they log food and workouts. Take inspiration only — do not copy names, characters,
  logos or artwork from any existing series or game.
- **Food icons:** pixel art (e.g. a pixel apple for apples). Not made yet.
- **Exercise pictures:** drawn muscular figure (not photos), recolored light-on-dark, shown with a
  front/back body diagram that highlights worked muscles in red. See `docs/exercise-style-preview.png`.
- **Logo:** wanted. If Canva is used, use normal Canva tools only — no Canva AI.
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
- `data/foods/source/FCDB_6.1_Dataset.xlsx` — the original Frida file (235 nutrients per food), kept so
  more nutrients can be pulled later. Never ship it inside the app cache.
