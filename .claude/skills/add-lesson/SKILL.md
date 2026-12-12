---
name: add-lesson
description: Add or edit a Neto topic/lesson (Hebrew content, quiz, Kol Zchut links) with verified facts and English translation.
---

# Add a lesson or topic

1. Research first: verify every number/rule against official sources (רשות המסים, ביטוח לאומי, בנק ישראל, משרד העבודה, כל זכות) and note the date. Never guess a figure.
2. In `src/js/content/topics/<category>.js` (the file for the topic's category; a new topic id must also be listed in `CATS` in `src/js/content/categories.js`), add to `TOPICS`:
   `key:{name,desc,tool?,kz:[[label,KZ('query')]],lessons:[{name,min,steps:[...]}]}` using `C()`, `X()`, `QUIZ(n)`, `Q()`, `T()`. 3–5 short cards (one idea each, `<b>` for the key fact), one worked example via `X()`, then 2–3 quiz questions with an explanation for each.
3. Add the topic id to the right category in `CATS`; if relevant add it to `AGEP` (age), `STATUS` and `INTS` lists so recommendations pick it up; map related tool in `TOOLFOR`.
4. `./scripts/build.sh` → translate every `MISSING` string into `i18n/dict.json` → rebuild until clean.
5. `python3 tests/e2e.py he && python3 tests/e2e.py en`; open the screenshots of the topic page.
