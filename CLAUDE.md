# CLAUDE.md — נטו (Neto)

Duolingo-style financial-literacy app in Hebrew (with an English mode): payslips, tax, pension, saving, renting/buying, rights, teens & money. Mobile-first web app, also wrapped as an Android APK.

**Talk to the owner (Dolev) in Hebrew.** Code, comments and commit messages in English.

## Layout

```
src/index.html        Markup (Hebrew only); links styles.css and lists the script files in load order
src/styles.css        All app CSS
src/fonts.css         @font-face rules for the bundled fonts in public/fonts/ (inlined by the build)
src/js/               The app script, split by area (Hebrew only). Load order = <script src> order in index.html
  content/            helpers.js (C/Q/T/X/QUIZ/KZ/KZP), categories.js (CATS), topics/<category>.js (lessons), order.js, reels.js (REELS)
  lib/                Store/state, RATES, rate-fill.js (placeholders in texts → figures), rate-examples.js (results of worked examples), pure calculators, calendar files (ics.js), money.js ("money on the table" rules), scam.js (suspicious-message signs), rguide.js (refund tracker: documents and warnings per tax year), slip-lines.js (payslip X-ray: dictionary of common payslip lines + splitting pdf.js text lines into label/amount rows), dates, progress, review, personalization
  ui/                 DOM + format helpers, kit (sheet/toast), tab bar, line chart, logo
  pages/              home, learn, tools, profile, onboarding, reels, settings, backup (export/restore)
  tools/              One file per calculator/tool page (the payslip check is payslip*.js: page, PDF reader, more terms, payslip-xray.js = X-ray + line dictionary; X-ray rows and the search live only in memory, SL.rows / SL.dq)
  lesson/             Lesson player, finish screen, sample payslip doc + tour, review
  app/                errors.js (error screen), router.js (route()), boot.js (window.NETO, startup)
types/                app.d.ts: types of S, lessons, RATES and the injected names, for `npm run typecheck` (tsconfig.json)
supabase/             Accounts build: database migrations and the admin function (see "Accounts build")
i18n/                 Build step that produces the app in Hebrew, English, Arabic, Russian and Amharic
  build.py            src/ -> dist/index.html, app.js, lang/<code>.js (inlines local CSS, extracts Hebrew strings, swaps in _t(id))
  srcload.py          Reads src/index.html with local CSS inlined and src/js files joined into one script (used by build + extract)
  jstok.py            JS tokenizer used by build.py
  dict.json           Hebrew -> English dictionary (add new strings here)
  dictcheck.py        Dictionary checks run by every build: missing, unused, number and HTML-tag mismatches
  rename.py           After rewording Hebrew: pairs missing strings with unused ones and carries their translations over (--apply)
  extract.py          Dumps all Hebrew strings to i18n/he_all.json (debug aid)
public/               Static assets copied into dist/: reels videos + posters, fonts/ (Rubik, Noto Sans Arabic/Ethiopic woff2, OFL) and vendor/pdfjs/ (pdf.js, Apache-2.0)
reels/                Reel production pipeline (animated HTML -> MP4 + ElevenLabs voice/music)
android/              Java WebView wrapper (Gradle, AGP 8.7, compileSdk/targetSdk 35, minSdk 24)
tests/e2e.py          Playwright runner; the checks are in tests/e2e_checks/ (one file per area). Plays every lesson, opens every page
tests/build/          Unit tests for the build tools in i18n/ (`npm run test:build`)
tests/unit/           Unit tests for the pure calculators (node:test, no dependencies)
design/               Claude Design canvases (*.dc.html). V2* = earlier reference. Current design: the Claude Design artifact "נטו 2027 · עיצוב מחדש" (page "עיצוב מחדש מלא · שטר")
brand/                Logo (animated SVG + GIF)
scripts/              build.sh · test.sh · apk.sh
```

`dist/` is generated — never edit it.

## Commands

```bash
./scripts/build.sh            # src -> dist/ (+ public assets). Prints MISSING strings if any
python3 tests/e2e.py he       # all lessons + pages, Hebrew  (needs: pip install -r requirements-dev.txt && playwright install chromium)
python3 tests/e2e.py en       # same in English
python3 tests/e2e.py he exam  # only the checks whose name contains "exam"
./scripts/test.sh             # build + both
./scripts/apk.sh              # signed release APK (needs ANDROID_HOME, NETO_KS_PASS, keystore — see Android)
./scripts/apk.sh debug        # debug APK, no keystore (CI builds this one)
```

Also: `npm run lint` (ESLint, incl. src/js), `npm run format` (Prettier, src/js; CI checks it), `npm run typecheck` (TypeScript checks `src/js` as plain JS; shared types in `types/app.d.ts`), `npm run test:unit` and `ruff check .`. Always run the build and both e2e runs after changing anything in `src/`. Open `dist/index.html`, not `src/index.html`: `_t`, `BK`, `FW` are injected by the build. In e2e checks never wait a fixed time: use `settle(page)` (waits for `NETO.idle()`), `still(page)` before a screenshot, or `reloaded(page, act)`. The checks open `dist/` from a small local server (`serve` in `tests/e2e_checks/common.py`), never as a file: Chromium can lose localStorage on a `file://` reload. Screenshots land in `tests/out/` — look at them for UI changes.

## How the app is built (src/index.html + src/js)

- The files in `src/js/` are NOT modules: the build (`i18n/srcload.py`) concatenates them, in the order of the `<script src>` tags, into ONE script (`dist/app.js`) wrapped in a `{ ... }` block. A small loader in `dist/index.html` picks the language and loads only `lang/<code>.js`, then `app.js`; all three carry the same build stamp, and a file that is missing or from another build shows `#fail` with a retry button. They share one scope, so a top-level `const` is visible to later files (functions are hoisted and visible everywhere) and nothing is on `window`. A new file must be added to the `<script src>` list; keep files short and one area each. ESLint lints each file with the other files' top-level names as globals (`scripts/app-globals.mjs`). Tests use the hook `window.NETO = {lessons(), open(id), back()}` defined at the end of the block.
- **The short game** (`src/js/play/`, content in `content/play.js`, rules in `lib/play.js`): opened by the button under the greeting on the home page (`gameButton()`). `#game` is the choice of three games (one is suggested, by `playNext`), each on a screen of its own (`#game-pairs`, `#game-sort`, `#game-order`): `pairs` (a pile of tiles, always solvable), `sort` (cards to two sides), `order` (amounts from `RATES`). `PG` is the round on screen and `HAND` keeps one for each game, so nobody loses a round by switching; a move changes it at once and animations only follow, so a redraw at any moment is right. No lives, no clock, no waiting. Progress is `S.gm`: each line of content is a coin in its area's jar (`work:p3`, drawn by `jarSVG`), earned when right first time, with a star when right again on another day, so **add lines only at the end of a list**. Every CSS rule of the game starts with `.play` (`.gobtn` for the button, `.jar` for both). Tests press what `NETO.play().moves` names.
- **State:** `S` object persisted to `localStorage['shekel-v1']` via `save()` (debounced 300 ms; `save(true)` writes now; a pending write is flushed on pagehide). `sanitize()` checks every key against `S_SHAPE` in `lib/store.js`, inside too, because a restored backup is not trusted: bad values are dropped or completed, and the original is kept under `shekel-v1-bad`. **A new key in `S`, or a new kind of value, must be added to `State` in `types/app.d.ts`, to `S_SHAPE` (the type check fails without it) and to `GOOD` in `tests/unit/store.test.mjs`**; if storage is blocked, `STORE.mem` is set and progress lives in memory. Keys: `v` (schema, now 2), `done, xp, streak, last, days, big, theme, lang, age, ageAt` (day the age was entered; `ageRoll()` at start-up adds the whole years since, so the age grows with time) `, ageSet, status (array; legacy string supported via stList()), ints, miss` (question key → review box 1/2), `mdue` (question key → due date), `ach` (achievement id → date earned), `bud, rl/rs/rw (reels likes/saves/watched), rmute, opens, rfHide` (tax year whose refund-deadline banner was dismissed), `rf` (refund-tool answers), `ev` (rights-tool life events), `mq` / `mt` ("money on the table" answers / items marked handled), `rg` (refund tracker: tax year → `{e, c, f, r, g, s}`), `ut` (topic tests: topic id → `{best, last, tries, prev, weak, pass}`), `gm` (the short game: `GameState` in `types/app.d.ts`).
- **Progress & review (rule-based, deterministic):** `level()` (XP to reach level n = 5·n·(n−1)), `goalDone()` (daily goal = one lesson today), `ACH` + `checkAch()`, `mastery(t)`, `missAdd/missPass/missDrop` (two-box spaced review), `dueKeys()`, `whyTopic(t)` (the reason shown on the home hero). UI kit: `sheet()` (bottom sheet; never use `confirm()` — the artifact frame blocks it), `toast()`, `spring()`, `logoMotion()` (SMIL ignores reduced motion, so the logo is paused by hand).
- **Routing:** hash routes in `route()` → page functions: `home, learnPage, reelsPage, toolsPage, profilePage`, `cat(id)`, `topic(t)`, `tool-*` pages (`slipPage, refundPage, rguidePage, moneyPage, scamPage, mortgagePage, budgetPage, rightsPage, retirePage, investPage, glossPage, jobqPage`), `a11yPage, privacyPage, termsPage` (terms + privacy notice; operator name and email in `OPERATOR` in `pages/settings.js`). `setTab()` highlights the bottom tab bar (בית / ללמוד / רילס / כלים / פרופיל). Onboarding (`obPage`, 3 steps: age, status multi-select, interests) shows while `S.ageSet == null`. "עד 17" asks for the exact age. The statuses offered fit the age (`STATUS_AGE` in `lib/personalize.js`); `stList()` leaves out a saved status that doesn't fit the age now, without deleting it.
- **Errors:** `route()` draws through `draw(h)`; if it throws, `crashPage()` (`app/errors.js`) shows an error screen with a way home and a backup button. Other uncaught errors show a toast. A failure during start-up shows `#fail` (the small script in the `<head>`, and the loader). Nothing is sent anywhere.
- **Content model:** `CATS` (categories → topic ids) and `TOPICS` (`{name, desc, tool?, kz:[[label,url]], lessons:[{name,min,steps}]}`). Lesson steps use helpers:
  - `C(title, html)` card · `X(card, exampleTitle, exampleHtml)` card with expandable example
  - `Q(question, options, answerIndex, explanation)` · `T(statement, bool, explanation)` · `QUIZ(n)` quiz divider
  - `KZ(query)` / `KZP(page)` build Kol Zchut links (their arguments are NOT translated)
- **Age fit:** `fitsAge(l, age)` in `lib/path.js`. Lessons open in order inside a topic, but a lesson that doesn't fit the user's age never holds back the ones after it (`isOpen`, `pathNext`). With no age set (onboarding skipped), teen-only lessons (range ending by `TEEN_MAX` = 18) don't fit; every other lesson does. Counts on screen (topic cards, profile, achievements) go by `ageLs()` / `topicLs()`: lessons that fit the age plus any already done.
- **Topic tests:** every topic with 2+ lessons has an end-of-topic test (`lesson/exam.js`), open once all its lessons that fit the user's age are done (`examLs`: those, plus any other lesson already done) and offered on the last lesson's finish screen. Questions come from all the topic's lessons (`lib/exam.js`: `examSize` = half, 5–10; `examPick` asks questions not in the last test first), first answers only, pass mark `EXAM_PASS` = 70%, +20 points the first time it is passed; a fail lists the weak lessons on the topic page. Class mode's unit test uses the same helpers. `examPick` also keeps true and false statements within one of each other while the pool allows it.
- **Personalization:** `recTopics()` = interests (`INTS`) → status (`STATUS`) → age profile (`AGEP`).
- **Lesson player:** `openLesson / step / check / finish / closeLesson`; stories-style segments (`segDraw`), tap zones + swipe (`lessonNav`, `swipeDir` in `lib/steps.js`: forward is a swipe right in RTL, left in LTR), answers shuffled each time a question is shown (`mixOpts`; so never write "the first answer" in an explanation), focus moves to the heading of each new card (`focusCard`), haptics (`buzz`), confetti finish screen with related tool (`TOOLFOR`).
- **Design (2027, "shtar" / banknote):** vault background, Rubik everywhere (big numbers use `.num` / `--num`: Rubik 800, tight tracking; no display font), one yellow per screen, the animated logo (`LOGO` in `ui/logo.js`) in the home top bar, lists as thin lines (`.lrow`, `.trow`, `.lines`), and a banknote (`noteHTML()` in `ui/note.js`: flat colour, no line pattern; colours `--n-work/home/save/daily/teen/rights`) only for what matters. The CSS layer is at the end of `styles.css`. The APK gets its fonts from `public/fonts/`, like the web app.
- **Teacher accounts (class mode):** `TEACHERS` in `class/teachers.js` holds lines made at `#cls-admin` (opens by address in both modes, linked from nowhere). The published page is public, so a line can be read by anyone: only tool-made passwords, no full names or emails as user names. Never commit a password.
- **Themes:** `html[data-theme=dark|light]` with explicit CSS variables (`--bg --soft --line --ink --mute --xp --work --save --home --daily --rights --teen --link ...`). Don't use `light-dark()` — the Claude artifact host overrides it.
- **Native bridge (APK only):** `html.app-native` class; `window.NetoNative.setTheme(theme)` recolors system bars; CSS vars `--sat`/`--sab` carry status/nav-bar insets (px) from Android; back button calls `NETO.back()`.

## i18n rules

- Write UI text in **Hebrew only** in `src/` (markup and `src/js`). `build.py` replaces Hebrew JS string literals/template chunks with `_t(id)` (named `_t` because `T` is the true/false helper) and moves body markup into `<template id="shellT">`.
- The Hebrew text itself is the key (gettext style), so editing Hebrew orphans its translation. After a rewording, run `python3 i18n/rename.py` to see likely old→new pairs and `python3 i18n/rename.py --apply` to carry their translations over in all dictionaries; matches whose numbers or HTML tags changed are reported for manual review and never applied. Every build reports dictionary problems: `MISSING` (no English yet; falls back to Hebrew → add `"hebrew": "English"` to `i18n/dict.json`, exact key including surrounding HTML/whitespace in template chunks), `UNUSED` (stale; `python i18n/build.py --prune` removes them), `NUMBERS` (the English has different numbers than the Hebrew — fix the translation, money figures must match; write "million shekels" rather than "₪1 million") and `TAGS` (different HTML tags). CI runs `python i18n/build.py --strict`, which fails on any of them. Rebuild until clean.
- The brand `נטו` in markup is special-cased to "Neto" (elsewhere `נטו` means "net").
- English mode sets `dir=ltr`; use logical CSS (`inset-inline-*`, `margin-inline-*`) and check chevrons/arrows flip.
- More languages: `i18n/<code>.json` (same Hebrew keys as `dict.json`) for each code in `EXTRA` in `build.py` (now `ar`, `ru`, `am`). The build checks each one like `dict.json` (output under `[code]`; `--prune` prunes them too). `RTL` in `build.py` lists right-to-left languages (`he`, `ar`); every other language gets `dir=ltr`. To add a language: add its json, its code to `EXTRA` (and `RTL` if needed), its name to the language picker in `pages/profile.js`, its date locale to `DATE_LOC` there, a font rule in `styles.css` if the script needs one, and a CI e2e run.
- Arabic uses Noto Sans Arabic and Amharic Noto Sans Ethiopic (bundled in `public/fonts/`, declared in `src/fonts.css`, applied by `html[lang=..]` rules in `styles.css`). The app loads nothing from outside servers; keep it that way.
- `tests/e2e.py <lang>` also checks `lang`/`dir`, reports Hebrew letters left on screen, and runs axe-core (WCAG 2.1 A/AA) on the main screens when `node_modules/axe-core` is installed; serious and critical findings fail. It is a dev dependency (`npm ci`).

## Accounts build (closed pilot)

The same source has a second build with user accounts: `npm run build:accounts` → `dist-accounts/`. In it `ACC` (address and publishable key of the Supabase project, from `accounts.json`: `production`, or `staging` with `npm run build:staging`; `NETO_SUPABASE_URL`/`NETO_SUPABASE_KEY` override it) is set and `ACCT` is true; in the public app and the APK `ACC` is null, nothing is sent and nothing changes. Setup steps: `docs/setup.md`.

- `supabase/migrations/` tables, row rules and functions: **every permission is decided there**. `supabase/functions/admin/` the steps that need the secret key. Tests on an in-memory Postgres: `npm run test:db`.
- `src/js/account/` sign-in, sync, account part of the profile. `src/js/lib/sync.js` the pure merge (`mergeState`: three-way, against the last synced state). A new key of `S` that both devices may change needs a rule there only if "this device wins" is wrong for it; a key that must not leave the device goes in `SYNC_DEVICE` (and in the SQL). The budget and the answers in the tools (`bud, rf, rg, ev, mq, mt`) stay on the device for everybody: the server strips them too.
- Users sign in with a user name; `@neto.invalid` and a fixed password beginning are added for Supabase, the same in `client.js` and in the admin function.
- A new tool route needs a row in `public.features` (a new migration); `tests/unit/features.test.mjs` checks it. Switching a feature off only hides it.
- Texts that say where data is kept must be true in both builds: use `ACCT`.
- `src/admin/` the admin page (`/admin`, Hebrew only, not in the i18n build) and the admin's password recovery (`/recovery`).
- The short game's `S.gm` is merged by `mergeGame` in `lib/sync.js`: a coin or star is never lost. Code that replaces `S.gm` calls `playKeep(was)`, so a round in the middle goes on.
- A save carries `sv` (`syncStamp`), so a save whose answer was lost is never counted twice. An open page moves to a newer build by itself (`account/update.js`), only on the main lists; a new screen that keeps unsaved input must not be added to `updSafe`.
- Releasing the pilot (`docs/release.md`): `npm run preview` puts the PR on the test site (`preview.yml`), then merge, then `npm run release:pilot` starts `release.yml`, which waits for the owner's approval. Only content that passed on the test site can go up, and a merge publishes nothing. `npm run release:status`, `rollback:pilot` and `doctor` are in `scripts/neto.mjs`. What was tested and what is live is kept as GitHub deployments (`scripts/releases.mjs`). Never publish from a computer and never run SQL by hand in production.
- Every build carries `version.json` (`scripts/version.mjs`), shown in the "about" sheet (`pages/about.js`).
- Every PR runs the job `gate`: `npm run release:gate -- --live <commit>` (`scripts/release-gate.mjs`) puts the new version next to the live one: `tests/compat/schema.mjs` (new migrations under the live version), `tests/compat/state.mjs` (saved data and storage names), `tests/e2e_transition.py` (open pages of both versions), `tests/e2e_upgrade.py`. It passes or stops; never add a list of known failures or a way to confirm one away.
- A migration is a new file that only adds; the database goes first, then the site. A new key of `S` goes in `tests/fixtures/state.mjs`.
- When the live version can't live with the new one: raise `CLIENT_V` in `client.js` and `private.client.min_v` (a new migration) in the same PR. The server then refuses saves of older pages (`NT001`); they keep what they hold and reload (`syncOld`). Reading `S`, `neto-m-` and `sv` as older versions left them must go on working: that is what makes the unsent work arrive once.
- `main` is the only source of both builds. What must not change so that users stay signed in: `docs/release.md`. When something breaks: `docs/emergency.md`. Publish only with the owner's approval; never edit `dist-accounts/` by hand.
- Browser checks: `python tests/e2e_accounts.py he` against `tests/db/server.mjs`, a local stand-in for Supabase.
- The repo is public: never commit names of users, a secret key, or a password.

## Content accuracy (money + law = trust)

All time-sensitive figures used by calculators live in `RATES` in `src/js/lib/rates.js` (value, source, URL, effective date; `RATES_V` is the data version) and are listed on the #privacy page; illustrative assumptions live in `ASSUME`. Pure calculators live in `src/js/lib/calc.js` (`incomeTax, fv, payment, legalAge, refundWindow`), are exposed as `window.NETO.calc`, and are unit-tested against hand-computed values in `tests/unit/calc.test.mjs` (`npm run test:unit`, Node's built-in runner). Put new money math there, as a pure function with a test, not inline in a page. Charts use `lineChart(fig, {series, xl, tt, fmt})`.

The AI chat's instructions (`src/js/chat/prompt.js`) name every official figure as `{{R:key}}` (or `{{M:key}}` a yearly figure per month, `{{E:key}}` since when it applies), filled from `RATES` when a question is sent; the "correct as of" date is `RATES_V`, so bump it with every figures update. `tests/unit/chat.test.mjs` fails on a figure written out there, in any of the five languages.

Every other text works the same way: **never type an official figure in a lesson, a question or a tool**. Name it, in Hebrew and in all four translations, with a placeholder of `src/js/lib/rate-fill.js`:
- `{{R:key}}` the value · `{{M:key}}` a yearly figure per month · `{{E:key}}` since when it applies · `{{A:key}}` the year it applies from · `{{V}}` month and year of the data, `{{VY}}` its year · `{{Y:n}}` this year minus n.
- `{{C:name}}` the result of a worked example that depends on a figure, computed in `src/js/lib/rate-examples.js` (so the example, its answer options and its explanation stay right together). Write its hand-computed result in the test.
- Lesson steps are filled once at load; a tool or a page wraps its HTML in `fillRates(...)`. Names of lessons and topics are not filled, so they can't hold a placeholder. In calculations use `RATES.key.v` or `rateNum('key')`.
- Written out on purpose: invented amounts of an example, the sample payslip, and rules fixed by law that don't get a yearly update (years to a liquid study fund, retirement ages, sick-pay percentages).

`tests/unit/rates-text.test.mjs` fails on a typed figure or a year that will pass, on a placeholder that is missing in one of the languages, and on an example whose assumption no longer holds after an update. An invented amount that happens to equal an official one goes in its `COINCIDENCE` list.

Figures must be re-checked each year against the official sources (רשות המסים, ביטוח לאומי, בנק ישראל, כל זכות); `RATES` is the only list of current values. After an update: change `v`, `eff` and `RATES_V`, translate a changed `eff`, run the build, the unit tests and `npm run sync-content` in `mobile/`, and fix the lessons the tests point at. The tests with hand-computed 2026 results need new expected values.

- Tax refunds: up to 6 years back (Dec 31 2026 is the last day for tax year 2020). `refundWindow(date)` derives the open years; in Nov–Dec the home page shows a dismissible deadline banner and the refund tool marks the closing year.

Never invent numbers. If unsure, write around it and point to the official source. Keep the "general information, not financial advice" disclaimers.

## UX / accessibility conventions

- RTL first, mobile first (test at 360–412px wide), tap targets ≥44px, visible focus, `aria-*` on custom controls (switches use `role=switch aria-checked`, chips `aria-pressed`), respect `prefers-reduced-motion`.
- Plain, friendly Hebrew; address the user in plural or gender-neutral forms (את/ה, שכיר/ה).
- "Money on the table" (`#tool-money`, `lib/money.js`): yes/no answers → rules → cards (why, how, Kol Zchut link, related tool/lesson). No amounts and no promises ("worth checking"); a rule's Kol Zchut link is `KZ('...')` written at the query so the build keeps it Hebrew. Add rules with a unit test in `tests/unit/money.test.mjs`.
- New tools: inputs → live result with `flag(ok|warn|bad, html)` messages → link to the related lesson → disclaimer.

## Reels (reels/)

Each reel = `reels/<id>/reel.html` (1080×1920 page exposing `seek(t)`, pure function of time) + `caps.json` (word-timed captions from the ElevenLabs alignment) → `render.py` (silent MP4) → `mix.sh` (voice + ducked music → `public/reels/<id>.mp4`). Register it in the `REELS` array in `src/js/content/reels.js` (src, poster, title, topic, tool, end-of-reel question). Voice: ElevenLabs "Maya" (`DwEX1bYIaaaG9Hn19vOi`, eleven_v4); music: eleven_music_v2_5. See `.claude/skills/new-reel/SKILL.md`.

## Android (android/)

- WebView loads `https://appassets.androidplatform.net/assets/www/index.html` via `WebViewAssetLoader`; `scripts/apk.sh` copies all of `dist/` to `assets/www/` (not in git), so no network is needed. Gradle comes with the wrapper (`android/gradlew`).
- Edge-to-edge (targetSdk 35): `MainActivity` passes insets to CSS (`--sat/--sab`) — don't add padding on the native side again (it double-counts).
- Signing: `android/app/build.gradle` reads `NETO_KS_FILE` (default `android/neto-release.jks`) and `NETO_KS_PASS`. **The keystore and its password are never committed.** Every update must be signed with the same key. Bump `versionCode`/`versionName` for each release.

## CI

`.github/workflows/ci.yml` runs on every PR and on `main`: lint + unit tests, e2e (one parallel job per language), the mobile app and a debug APK. The job `ci-ok` passes only when all of them pass; it is the one to require in the branch protection of `main`. Python tools are pinned in `requirements-dev.txt`; Dependabot opens the updates.

## Publishing

The web app is also published as a public Claude artifact (claude.ai) — upload `dist/index.html`, `dist/app.js` and `dist/lang/*` **together** (files of different builds do not open), plus `dist/reels/*`, `dist/fonts/*` and `dist/vendor/pdfjs/*` (fonts and the payslip PDF reader are served with the app, never from an outside server). The owner currently prefers updates to the web version over new APK builds unless asked.
