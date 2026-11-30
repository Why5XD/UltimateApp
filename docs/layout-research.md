# Layout research (round 1)

Goal: make the app easy to find your way around. Nothing in the app has been changed yet: this is research,
a usability check of the current app (version 0.4.1), and layout sketches to choose between.
Pictures are in `docs/layout/`.

## 1. What the research says

| Finding | Source |
|---|---|
| Bottom tab bar: 3–5 destinations, all at the same level. More than 5 → drawer, which is worse because the top of the screen is hard to reach. | [Android layout & navigation patterns](https://developer.android.com/design/ui/mobile/guides/layout-and-content/layout-and-nav-patterns) |
| Use as few tabs as needed; label every tab with a single plain word; never hide or disable tabs; keep the tab bar visible so people know where they are. A "More" tab hides things. | [Apple HIG – Tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars) |
| One floating action button (FAB) for the single most important action on a screen. | Android guidance (above) |
| Hidden navigation (hamburger menus) is found less often than visible navigation; tab bars are always visible and suit apps with few sections. | [NN/g – Mobile navigation patterns](https://www.nngroup.com/articles/mobile-navigation-patterns/), [NN/g – Making navigation discoverable](https://www.nngroup.com/articles/find-navigation-mobile-even-hamburger/) |
| People mostly use phones one-handed with the thumb; primary actions belong low and central, secondary along the edges, rare ones behind menus. | [Smashing – One-hand usage (Hoober's research)](https://smashingmagazine.com/2020/02/design-mobile-apps-one-hand-usage/), [Smashing – Thumb zone](https://smashingmagazine.com/2016/09/the-thumb-zone-designing-for-mobile-users) |
| Food logging: people quit when logging costs more effort than it's worth. Recent foods, favourites and few taps keep people logging. | [MacroFactor – Food Logging Speed Index 2025](https://macrofactor.com/fastest-food-logger-2025/) (their own benchmark, biased), [HealthifyMe case study](https://medium.com/design-bootcamp/ux-case-study-to-enhance-the-meals-logging-flow-for-healthifyme-app-ffa282eb1286) (users couldn't find where to log, unsure if calories were eaten or remaining) |
| A warning: MyFitnessPal's April 2026 redesign replaced the diary with a "Today" screen of big cards and buried the diary behind "View all". Users complained that basic tasks took more taps. Lesson: a home screen must not hide the daily log. | [PiunikaWeb report](https://piunikaweb.com/2026/04/24/myfitnesspal-new-update-complaints/), [MyFitnessPal community announcement](https://community.myfitnesspal.com/en/discussion/10950333/introducing-the-brand-new-today-tab) |
| Workout logging: Strong logs a new set in 7 taps (fastest of 12 apps tested); the best apps show last time's numbers next to each set and start the rest timer automatically. Strong "just gets out of the way". | [Liftosaur – 12 workout log apps tested, Nov 2026](https://www.liftosaur.com/compare/simple-workout-log-apps), [Hevy vs Strong](https://www.hevyapp.com/compare/strong/) (Hevy's own page, biased) |
| Gamification motivates (streaks, levels, visible progress), but it doesn't fix usability problems; Duolingo always puts the next task first. | [UX Planet – Duolingo](https://uxplanet.org/ux-and-gamification-in-duolingo-40d55ee09359), [TNW – Fitbit, Waze, Duolingo](https://thenextweb.com/news/how-fitbit-waze-duolingo-use-gamification-in-their-design) |
| Usability heuristics used for the review: visibility of system status, recognition rather than recall, consistency. | [NN/g – 10 usability heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/) |

## 2. Usability check of the current app

Ten everyday tasks run on an Android phone-sized screen (Pixel 7) with two weeks of realistic data,
counted like Liftosaur: each tap = 1, each typed number = 1. This measures effort *if you already know
where to go*; it does not measure finding things, which is the real problem the owner reported.

| Task | Taps | Path |
|---|---|---|
| Log a banana for breakfast | 5 | Food → + Add food → search → pick → Add |
| Log a food you often eat, for dinner | 4 | Food → + Add food (Dinner, below fold) → Recent → Add |
| Log one bench set, empty workout | 8 | Train → Start empty → + Add exercise → search → pick → kg → reps → ✓ (Strong: 7) |
| Start routine, tick first set | 3 | Train → Start → ✓ |
| See bench press progress | 2 | Progress → Bench Press (bottom of screen) |
| Log body weight | 3 | + Weigh-in (hidden under tab bar) → kg → Save |
| Change calorie goal | 2 | System → kcal |
| Make a backup | 2 | System → Export backup |
| See yesterday's food | 2 | Food → ‹ |
| Leave a running workout to log food | 3 | …workout not shown anywhere outside Train |

**Conclusion: the app is fast once you know the way, but the way is hard to find.**

Problems found (pictures `docs/layout/ann-*.jpg`):
1. Status: the three main buttons (Log food, Train, Weigh-in) are hidden under the tab bar on open.
2. Status: STR / END / VIT / DIS are not explained.
3. "Status" and "Progress" overlap ("how am I doing?"); body weight is logged in two places.
4. "System" doesn't read as "Settings".
5. Food: day switcher at the top (hard reach); Dinner/Snacks below the fold; "+ Add food" ×4 makes you
   choose the meal before the food.
6. Train: main button at the top; exercise library hidden behind a button; Start routine is the smallest button.
7. A running workout disappears when you switch tab (Strong/Hevy keep a bar visible).
8. Progress: lifts (most motivating) are at the bottom.

## 3. Layout directions (sketches, `docs/layout/concept-*.jpg`)

The owner dropped the Solo Leveling concept while this round was in progress, so the game-first option
(quest board) was removed and the remaining sketches have no levels, ranks or quests.

- **A · Today overview + big "+"**: tabs Today · Food · [+] · Train · Me. Home shows today's food,
  next workout and body weight; + logs anything from anywhere. Risk: the MyFitnessPal lesson, so the
  food diary must stay one tap away.
- **B · Two pillars**: tabs Food · Train · Me. Fewest choices, like Strong/Hevy; the main button sits
  bottom-right on each tab. Risk: no single "today" overview.

Ideas to keep whichever direction wins: running-workout bar on every screen, plain tab names,
main buttons low on the screen, one place for body weight, keep "last time" next to sets.

## 4. Decisions (owner, 30 Nov 2026)
- Drop the Solo Leveling concept completely: no XP, levels, ranks, quests or stats.
- Layout B: tabs Progress | Food | Train, Settings behind a gear.
- Main reason to open the app: checking progress, so the app opens on Progress.
- Style: "Clean light" (out of 5 mocked-up styles in `docs/layout/themes/`), with a dark mode; switch in
  Settings (Light / Dark / Follow phone).
- Built in version 0.5.0; screenshots `docs/app-0.5-light.jpg`, `docs/app-0.5-dark.jpg`.
