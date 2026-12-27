# נטו · Neto

אפליקציה ללימוד כסף בשפה פשוטה, בסגנון דואולינגו: תלוש שכר, מס הכנסה והחזרי מס, פנסיה, חיסכון, שכירות וקניית דירה, זכויות, ונוער וכסף. יש בה גם מחשבונים, רילס יומיים של 30–45 שניות, ומצב באנגלית.

A Hebrew-first financial literacy app (English mode included): bite-size lessons, quizzes, practical calculators and daily explainer reels. Mobile web app + Android WebView wrapper.

## Quick start

```bash
pip install -r requirements-dev.txt && playwright install chromium   # for tests / reel rendering
./scripts/build.sh          # -> dist/ (open dist/index.html in a browser)
./scripts/test.sh           # all lessons, Hebrew + English
```

- Source: `src/index.html` + `src/styles.css` + `src/js/**` (Hebrew). Translations: `i18n/dict.json`.
- Android: `./scripts/apk.sh` (requires the signing keystore, kept outside the repo).
- Working with Claude Code: see [CLAUDE.md](CLAUDE.md) and the skills in `.claude/skills/`.

> מידע כללי לצורכי לימוד בלבד, ואינו ייעוץ פיננסי, פנסיוני או משפטי.
