"""End-to-end checks for the built web app (dist/index.html). Fails on any JS error.

usage: python tests/e2e.py he|en|ar|ru|am [name ...]     screenshots -> tests/out/
       names pick checks by part of their name, for example: python tests/e2e.py he exam class

The checks are in tests/e2e_checks/, one file per area.

Checks:
  onboarding   a fresh visitor sees onboarding; a seeded profile skips it
  ages         "up to 17" asks for the exact age; the statuses offered fit the age, also after the age changes
  lesson moves a swipe goes the right way for the language, focus moves to each new card, answers change places
  splash       the loading screen has nothing behind the logo and the name, in both themes
  first screen the phone's language, a globe that opens the languages, and a class-code button on the first screen
  pages        every route renders its own page (title, not onboarding), with a screenshot
  fresh        the "new" and "coming soon" tags show on the tools page and the payslip upload
  lessons      every lesson can be played to the end
  persistence  a finished lesson survives a reload
  reloads      the saved state is there after each of many quick reloads
  tool link    the tool link on a lesson's finish screen opens the tool, and the page can be used
  payslip pdf  a PDF payslip is read by the bundled pdf.js (no outside server)
  no outside   the app makes no request to any outside server (fonts and pdf.js are bundled)
  topic test   locked until a topic's lessons are done, offered after its last lesson, scored and
               recorded, weak lessons shown, a retake asks other questions first
  two tabs     progress saved in one tab is not overwritten by another tab's older copy
  hostile      a backup with markup in it runs nothing, and a damaged one breaks no page
  crash        a page that fails to draw, or a failed start, shows a message with a way out
  loading      only the language in use is loaded; a file that does not load shows a message and a retry button
  language     the page has the language's lang and direction (rtl for he and ar), and how much
               Hebrew is left on screen in other languages
  about        which version this is, without anything personal
  play         the short game: a button on the home page opens the choice of three games, each of them opens from there and can be played to the end,
               the board and its words fit the screen, mistakes cost only the coin, a later visit opens another game
  axe          accessibility (WCAG 2.1 A/AA) on the main screens with axe-core, when
               node_modules/axe-core is installed; serious and critical findings fail
"""
import inspect
import os
import re
import sys
import time

from e2e_checks import class_mode, lessons, pages, play, start, state, tools
from e2e_checks.common import LOCALES, OUT, SITE, Check, profile, seed
from playwright.sync_api import sync_playwright

CHROME = '/opt/pw-browsers/chromium'  # preinstalled in cloud sessions; otherwise Playwright's own
VIEW = {'width': 390, 'height': 844}

# Each check gets what its parameters name: browser (to open pages of its own) or page (the shared page, with an
# adult's profile), lang and check. The order matters on the shared page.
CHECKS = [
    start.check_onboarding, start.check_ages, lessons.check_lesson_moves,
    lessons.check_lessons, lessons.check_persistence,
    pages.check_pages, pages.check_about, lessons.check_lesson_tool_link, pages.check_fresh, pages.check_fast_nav,
    pages.check_language, pages.check_axe,
    tools.check_tool_answers, tools.check_slip_terms, tools.check_slip_xray, tools.check_slip_pdf, tools.check_chat_prompt,
    state.check_reloads, state.check_backup, state.check_hostile_state, state.check_crash, state.check_loading, state.check_artifact_download, state.check_two_tabs,
    class_mode.check_class, pages.check_path_search, state.check_blocked_storage,
    start.check_teen_age, lessons.check_exam, start.check_first_screen, start.check_home_age, start.check_splash,
    play.check_play_home, play.check_play_choice, play.check_play_rounds, play.check_play_moves, play.check_play_later, play.check_play_keeps,
]


def run(lang, only):
    OUT.mkdir(parents=True, exist_ok=True)
    chosen = [c for c in CHECKS if not only or any(o in c.__name__ for o in only)]
    if not chosen:
        sys.exit(f'no check matches {only}')
    check = Check()
    with sync_playwright() as p:
        browser = p.chromium.launch(**({'executable_path': CHROME} if os.path.exists(CHROME) else {}))
        page = browser.new_page(viewport=VIEW)
        page.on('pageerror', lambda e: check(False, f'JS error: {e}'))
        outside = set()  # requests to any server but the one with the app's own files: it must make none
        page.on('request', lambda r: re.match('https?:', r.url) and not r.url.startswith(SITE) and outside.add(r.url))
        seed(page, profile(lang))
        have = {'browser': browser, 'page': page, 'lang': lang, 'check': check}
        for c in chosen:
            began = time.monotonic()
            try:
                c(**{k: have[k] for k in inspect.signature(c).parameters})
            except Exception as e:  # one broken check must not hide the others
                check(False, f'{c.__name__} stopped: {e}')
            print(f'{lang}: {c.__name__} {time.monotonic() - began:.1f}s', flush=True)
        browser.close()

    for u in sorted(outside)[:5]:
        check(False, f'request to an outside server: {u}')
    print(f'{lang}: {len(chosen)} checks, {len(check.failures)} failures')
    for f in check.failures:
        print('  FAIL', f)
    if check.failures:
        sys.exit(1)


if __name__ == '__main__':
    args = sys.argv[1:] or ['he']
    if args[0] not in LOCALES:
        sys.exit(__doc__)
    run(args[0], args[1:])
