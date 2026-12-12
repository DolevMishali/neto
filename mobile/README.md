# Neto mobile (React Native + Expo)

Native Android/iOS app for Neto, built alongside the web app (`../src`) and the existing
Java WebView APK (`../android`), which both stay as they are. It is not a full port yet.

- **Round 1:** onboarding → home → "סיור בתלוש" → back.
- **Round 2 (current):** the "ללמוד" catalogue with search, plus the whole payslip topic (3 lessons).

Stack: Expo SDK 58.1 · React Native 0.88 · React 19.3 · TypeScript 6 · Expo Router 58.1
(routes in `src/app/`) · react-native-svg · AsyncStorage 2.2 · Rubik via @expo-google-fonts.

## Migration status

| | Count |
|---|---|
| Lessons in the catalogue (synced from the web) | **44** (33 topics, 6 categories) |
| Lessons playable in the app | **3**: `payslip-0` סיור בתלוש, `payslip-1` ניכויי חובה, `payslip-2` נקודות זיכוי וטופס 101 |
| Engine-compatible but not migrated yet | 40 |
| Need a new step type first | 1: `kaspit-1` "מה מתאים למה" (comparison table `cmp`) |

The other 41 lessons appear in "ללמוד" under "בקרוב באפליקציה" with the text status "בקרוב".
They never open the player: not from the list, not from search, and not from a direct link.

| Screen | Status |
|---|---|
| Onboarding (age, several statuses, interests; every step skippable) | migrated |
| Home: streak, main lesson card, recommendations, "ללמוד" + "הכול" links | migrated (no news box, ask box or tab bar yet) |
| Learn: available topics with progress, collapsible "coming soon" list by category, search | migrated |
| Topic detail: progress band, lesson statuses, Kol Zchut links (open in the browser) | migrated |
| Lesson player: cards, expandable example, payslip tour, peek at the payslip, questions with retry, finish, topic summary | migrated |
| Quiz review, tools/calculators, profile, reels, chat | not migrated |

Each lesson status is shown as text as well as colour: הושלם / זמין / נדרש שיעור קודם / בקרוב.
Locking is the web's rule: lesson 1 is always open; any other lesson opens once the one
before it is done. Replaying a completed lesson works as on the web (+3 points).

## Run it

```sh
cd mobile
npm install
npx expo start --go       # Expo Go, local network only (no tunnel); prints a QR code
```

- **Phone (Expo Go):** install Expo Go (a build that supports SDK 58) and scan the QR code.
  Phone and computer must be on the same Wi-Fi. A corporate or guest network often blocks
  this. Use a home network or a phone hotspot; do not open a public tunnel without approval.
  Stop the server with `Ctrl+C` in that terminal.
- **Android emulator / iOS simulator:** press `a` / `i` in the `expo start` terminal (needs
  Android Studio or a Mac; neither is installed on the current dev machine).
- **Browser (quick look only):** `npx expo start --web`, or export and serve:
  `npx expo export --platform web --output-dir .expo/check-web`. This uses react-native-web
  and is not a substitute for a device.

On a corporate network that inspects TLS, `npx expo install`/`npx expo lint` can fail with
`unable to get local issuer certificate`. Make Node use the system certificate store:
`NODE_OPTIONS=--use-system-ca` (PowerShell: `$env:NODE_OPTIONS='--use-system-ca'`).
Never turn TLS verification off.

## Checks

```sh
npm run typecheck                 # tsc --noEmit
npm run lint                      # expo lint (eslint-config-expo)
npm test                          # jest-expo (3 suites, 43 tests)
npm run sync-content -- --check   # fails if generated.ts is out of date with ../src
npx expo export --platform android --output-dir .expo/check-android
npx expo export --platform ios --output-dir .expo/check-ios
```

A successful export only proves the JS bundle builds. It is not a run on a device.

What the tests cover (round 2, `__tests__/phase2.test.tsx`):

- the sync is up to date, with 6/33/44 and exactly 3 playable lessons
- the step shapes of the 3 lessons, English for every Hebrew string, figures kept (242 ₪, 544.50 ₪)
- search: "תלוש", " 101 ", English, no match, empty
- lesson statuses and category order by age
- the engine on the new lessons (example card, retries, peek)
- 3/3 with a streak across days
- a round-1 save that loads unchanged and continues to lesson 2
- the provider granting points once per run token

## Content: how it stays in sync

`src/content/generated.ts` is generated. Do not edit it by hand.

```sh
npm run sync-content          # writes only if something changed; prints a report
npm run sync-content -- --check
```

`scripts/sync-content.mjs` reads the web app script (`../src/js/**`, joined in the order `../src/index.html` lists them, via `scripts/srcload.mjs`; the source of truth). It runs **no page
code**: no `eval`, no `vm`, no WebView. `scripts/jsdata.mjs` is a small tokenizer and
interpreter for data literals only. It handles objects, arrays, strings, numbers, booleans,
`null`, and calls to the 8 lesson helpers (`C Q T R X QUIZ KZ KZP`). Anything else stops the
sync with a line number.

- **Helpers:** the source text of each helper is compared with the copy the script expects,
  so a change on the web side fails loudly instead of being misread.
- **What is read:** `CATS`, `TOPICS`, `ORDER`, `STATUS`, `INTS`, `AGEP`, `STOPS`, and the sample
  payslip from `slipDoc`. English comes from `../i18n/dict.json`.
- **Validation:**
  - Supported step types and markup (`<p>`, `<b>`, `<br>`).
  - 2–4 options and a valid answer.
  - English present for migrated lessons.
  - `QUIZ(n)` matches the number of questions that follow.
  - Unique ids, and https links (non-Kol Zchut hosts produce a warning).
  - A problem in a migrated lesson exits 1 without writing anything.

To migrate more lessons, add their ids to `MIGRATED` in the script and run the sync. The
report lists which lessons are engine-compatible. A lesson that needs a new step type (such as
`cmp`) needs a native component first.

## Code map

```
src/app/            routes: _layout, index, onboarding, home, learn, topic/[id], lesson/[id]
src/lib/            pure logic, unit-tested: lessonEngine, progress (scoring/streak/status),
                    recommend (recTopics/recNext/catsOrdered), search, onboarding, state, storage, rtl
src/state/          AppStateProvider: load/save, finish-once guard, theme + direction
src/components/     ui (Txt, RichText, Btn, Bar...), LessonRow, Slip (payslip), Logo
src/i18n/ui.ts      UI strings he/en
src/theme.ts        colours from ../src/styles.css, spacing (4-pt, 20 gutter), type scale
scripts/            sync-content.mjs + jsdata.mjs (content sync, no eval)
```

## Behaviour notes

- **Scoring** is the web app's:
  - First completion +10, and +5 more for 100%. A repeat +3. The best score is kept.
  - Streak +1 per new day.
  - A question answered wrong comes back at the end and counts once.
  - Finishing is applied once per lesson run (engine phase plus run token). The finish button
    ignores taps for 700 ms, so a double tap cannot skip the summary.
- **Storage:** AsyncStorage key `neto.mobile.state.v1` (versioned, validated on load). Round 2
  did not change the schema, so round-1 progress loads as is. An unreadable value is moved to
  `neto.mobile.state.v1.unreadable` and never overwritten. If saving fails, home shows a
  warning that progress may be lost.
- **No data transfer from the WebView app:** the APK's localStorage (`shekel-v1`,
  `neto-jobq`) is not visible to this app. A separate import bridge must be designed before
  this app replaces the store build.
- **Learn** keeps the search text and the "coming soon" open/closed state while the app runs.
  When you come back from a topic, the list is where you left it (navigation stack). Opening
  "ללמוד" again from home starts at the top.
- **RTL:** layout direction follows the app language, not the device. All direction
  decisions are in `src/lib/rtl.ts`. **Verified only in a browser so far.** Check it on a real
  Android/iOS device with the device set to Hebrew and to English.
- **Splash** hides when fonts and saved state are ready, or after 4 s whatever happens.
- **Reduce motion:** the tour scrolls without animation, and autoplay only runs when started.

## Known gaps

- Not run on any device or emulator yet (none available on the dev machine). Expo Go support
  for SDK 58 has not been confirmed on a phone.
- Typed routes (`.expo/types`) are regenerated only by `expo start`, not by `export`.
- 41 lessons, quiz review, tools, profile, reels and chat are still web-only.

## Screenshots

- `docs/screenshots/phase-2/web/`: round 2, the **web build** (react-native-web, real renders,
  not a device): he/en × dark/light × 360/390/412 for Learn and "נקודות זיכוי וטופס 101", plus
  the full 3-lesson flow, search, locked deep link and the round-1 user.
- `docs/screenshots/phase-2/device/`: empty; no device or emulator was available (see the
  README there).
- `docs/screenshots/rn-web/`: round 1.

The web app's own screenshots stay in `../tests/out/`.
