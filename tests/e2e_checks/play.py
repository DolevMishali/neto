"""The short game (src/js/play/): the button on the home page and the game's own screen."""
import time

from .common import OUT, axe_here, profile, seed, settle, still, stored
from .start import globe_list

# how the round looks: words cut off, tiles outside the screen or behind the tab bar, sideways scrolling
FIT = """() => {
  const cut = [...document.querySelectorAll('#play [data-fit]')].filter((e) => e.offsetParent &&
      (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1)).map((e) => e.textContent);
  const bar = document.querySelector('.tabbar'), low = bar && bar.offsetParent !== null || bar && getComputedStyle(bar).display !== 'none'
      ? bar.getBoundingClientRect().top : innerHeight;
  const under = [...document.querySelectorAll('#play .pt:not(.gone), #play .bin, #play .amt:not(.gone)')]
      .filter((e) => e.getBoundingClientRect().bottom > low + 1).length;
  const wide = [...document.querySelectorAll('#play *')].filter((e) => { const r = e.getBoundingClientRect();
      return r.width && (r.right > innerWidth + 1 || r.left < -1) && !e.closest('.hscroll,svg,.sr') }).map((e) => e.tagName + '.' + e.className);
  return { cut, under, wide: wide.slice(0, 5) } }"""


TODAY = "(() => { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, 0), String(d.getDate()).padStart(2, 0)].join('-') })()"


def look(page, check, what):
    got = page.evaluate(FIT)
    check(not got['cut'], f"{what}: words cut off: {got['cut']}")
    check(not got['under'], f"{what}: {got['under']} things to touch are below the screen")
    check(not got['wide'], f"{what}: wider than the screen: {got['wide']}")


def finish_round(page):
    """Play the round on screen with real clicks, always the right move. Returns how many clicks it took."""
    n = 0
    while n < 60:
        now = page.evaluate('NETO.play()')
        if now['over']:
            page.wait_for_selector('#play[data-kind=over] [data-plmore]')
            return n
        for q in now['moves']:
            page.click('#play ' + q)
            n += 1
    return n


def to_game(page, state):
    """Seed a saved state and open the game's screen."""
    seed(page, state)
    page.evaluate("location.hash = 'game'")
    settle(page)
    page.wait_for_selector('#play .plh, #play .over')


def check_play_home(browser, lang, check):
    """The game is on a screen of its own. The home page has a button near the top that says what waits there and opens
    it, and Back returns home; a new visitor gets the onboarding first, also at the game's address."""
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    seed(page, {'lang': lang})
    check(page.query_selector('#app .ob') is not None and page.query_selector('#play') is None, 'play: a new visitor gets the game first')
    page.evaluate("location.hash = 'game'")
    settle(page)
    check(page.query_selector('#app .ob') is not None, 'play: the game opens before the onboarding')
    for width, big in ((390, False), (320, False), (360, True)):
        page.set_viewport_size({'width': width, 'height': 700})
        seed(page, {**profile(lang), 'big': big})
        still(page)
        check(page.query_selector('#play') is None, 'play: the game is on the home page')
        got = page.evaluate("""() => { const b = document.querySelector('.gobtn'), r = b.getBoundingClientRect(), t = document.querySelector('.tabbar').getBoundingClientRect();
          return { top: r.top, inside: r.left >= 0 && r.right <= innerWidth && r.bottom < t.top, tall: r.height, before: !!(b.compareDocumentPosition(document.querySelector('.hero')) & 4),
            out: [...b.querySelectorAll('b, small, .num')].filter((e) => { const q = e.getBoundingClientRect(); return q.left < r.left || q.right > r.right || q.bottom > r.bottom || e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' }).length } }""")
        check(got['inside'] and got['before'] and got['top'] < 260 and got['tall'] < 130 and not got['out'], f'play, {width} wide, big {big}: the button on the home page: {got}')
        page.screenshot(path=str(OUT / f'{lang}_play_button_{width}.png'))
    axe_here(page, lang, check, 'home with the game button')
    page.set_viewport_size({'width': 390, 'height': 844})
    seed(page, profile(lang))
    said = page.inner_text('.gobtn')
    page.click('.gobtn')
    settle(page)
    began = time.monotonic()
    now = page.evaluate('NETO.play()')
    check(now['kind'] == 'pairs' and now['tier'] == 0, f'play: the first round is {now}')
    check(page.locator('#play .pt').count() == 8, 'play: the first board does not have 8 tiles')
    check(page.locator('#app h1').count() == 1, 'play: the screen has no single title')
    still(page)
    look(page, check, 'play, first round')
    page.screenshot(path=str(OUT / f'{lang}_play_first.png'), full_page=True)
    clicks = finish_round(page)
    check(clicks == 8, f'play: the first round took {clicks} clicks')
    print(f'{lang}: first round {time.monotonic() - began:.1f}s, screenshots included')
    st = stored(page)
    check(sorted((st.get('gm') or {}).get('k', {}).values()) == [1] * 4, f"play: coins after the first round: {st.get('gm')}")
    check(st.get('xp') == 6, f"play: points after the first round of a part of the day: {st.get('xp')}")
    check(page.inner_text('.topbar .xpn') == '6', 'play: the points at the top did not change')
    still(page)
    page.screenshot(path=str(OUT / f'{lang}_play_first_end.png'), full_page=True)
    axe_here(page, lang, check, 'play, end of the first round')
    globe_list(page, lang, check, 'the game')
    page.click('.topbar .back')
    settle(page)
    check(page.query_selector('#app .hero') is not None and page.query_selector('#play') is None, 'play: Back does not return to the home page')
    check(page.inner_text('.gobtn') != said, f'play: the button says the same after a round: {said}')
    page.close()


def check_play_rounds(browser, lang, check):
    """Eight rounds in a row: all three games come, each can be finished, and everything fits, on a narrow screen
    with large letters too."""
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    to_game(page, profile(lang))
    seen = {}
    for i in range(8):
        now = page.evaluate('NETO.play()')
        kind = now['kind']
        seen[kind] = seen.get(kind, 0) + 1
        still(page)
        look(page, check, f'play, round {i + 1} ({kind})')
        if seen[kind] == 1 or i > 3:
            page.screenshot(path=str(OUT / f'{lang}_play_{kind}_{seen[kind]}.png'))
        if seen[kind] == 1:
            axe_here(page, lang, check, f'play, {kind}')
        finish_round(page)
        look(page, check, f'play, end of round {i + 1} ({kind})')
        if i in (0, 3):
            still(page)
            page.screenshot(path=str(OUT / f'{lang}_play_end_{i}.png'), full_page=True)
        page.click('[data-plmore]')
        settle(page)
    check(set(seen) == {'pairs', 'sort', 'order'}, f'play: games seen in eight rounds: {seen}')
    gm = stored(page)['gm']
    check(gm['r'] == 8 and gm['run'] == 8 and gm['v'] == 1, f"play: rounds counted {gm['r']}, {gm['run']}, {gm['v']}")
    for size, big in [((320, 568), False), ((360, 640), True)]:
        page.set_viewport_size({'width': size[0], 'height': size[1]})
        for run in (0, 2, 3, 4):
            to_game(page, {**profile(lang), 'big': big, 'gm': {**gm, 'run': run, 'at': page.evaluate('Date.now()')}})
            still(page)
            got = page.evaluate(FIT)
            check(not got['cut'] and not got['wide'], f'play, {size[0]} wide, big {big}, round {run}: {got}')
            check(not got['under'] or size[1] < 600, f'play, {size[0]} wide, big {big}, round {run}: below the screen')
    check(not errors, f'play: JS errors {errors}')
    page.close()


def check_play_moves(browser, lang, check):
    """A covered tile does nothing, a wrong pair costs only the coin, a card can be thrown, the sound choice is
    kept, and leaving in the middle of a round loses nothing."""
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    old = {'r': 5, 'v': 1, 'run': 1, 'w': 0, 'k': {}, 'kd': {}, 'miss': {}}
    today = page.evaluate(TODAY)
    fresh = lambda run: {**old, 'run': run, 'at': page.evaluate('Date.now()'), 'pd': today, 'pm': 7}  # noqa: E731
    to_game(page, {**profile(lang), 'gm': fresh(1)})
    check(page.evaluate('NETO.play().kind') == 'pairs', 'play: the second round is not pairs')
    page.evaluate("document.querySelector('#play .pt.cov').click()")
    check(page.locator('#play .pt[aria-pressed=true]').count() == 0, 'play: a covered tile was taken in hand')
    # a wrong pair: a term with the meaning of another one
    right = page.evaluate('NETO.play().moves')
    first = page.evaluate("(q) => document.querySelector('#play ' + q).classList.contains('term') ? 'mean' : 'term'", right[0])
    wrong = page.evaluate("""([a, b, cls]) => { const no = document.querySelector('#play ' + b);
      const e = [...document.querySelectorAll('#play .pt.' + cls + ':not(.cov)')].find((x) => x !== no);
      return e && `[data-pt="${e.dataset.pt}"]` }""", [right[0], right[1], first])
    if wrong:
        page.click('#play ' + right[0])
        page.click('#play ' + wrong)
        check(page.locator('#play .pt.gone').count() == 0, 'play: a wrong pair was taken')
        check(bool(page.inner_text('#play .plm').strip()), 'play: nothing is said after a wrong pair')
    left = page.locator('#play .pt:not(.gone)').count()
    for q in page.evaluate('NETO.play().moves'):
        page.click('#play ' + q)
    # leaving and coming back keeps the board
    page.evaluate("location.hash = 'learn'")
    settle(page)
    page.evaluate("location.hash = 'game'")
    settle(page)
    page.wait_for_selector('#play .pt')
    check(page.locator('#play .pt:not(.gone)').count() == left - 2, 'play: the board changed after leaving the page')
    finish_round(page)
    gm = stored(page)['gm']
    if wrong:
        check(len(gm['miss']) == 2 and page.locator('#play .ovm li').count() == 2, f"play: missed lines: {gm['miss']}")
    # the sound choice is kept
    page.click('[data-plmore]')
    page.click('[data-plmute]')
    settle(page)
    page.reload()
    settle(page)
    check(page.get_attribute('[data-plmute]', 'aria-pressed') == 'false', 'play: the sound came back after a reload')
    # throw a card to its side, then one to the wrong side
    to_game(page, {**profile(lang), 'gm': fresh(2)})
    check(page.evaluate('NETO.play().kind') == 'sort', 'play: the third round is not the sorting game')
    still(page)
    cards = lambda: page.evaluate("[...document.querySelectorAll('#play .bin .num')].reduce((a, e) => a + +e.textContent, 0)")  # noqa: E731

    def throw(to):
        box = page.locator('#plCard').bounding_box()
        x, y = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x + to * 60, y, steps=4)
        page.mouse.move(x + to * 130, y, steps=4)
        page.mouse.up()
        still(page)

    side = lambda: page.evaluate("""(() => { const b = document.querySelector('#play ' + NETO.play().moves[0]).getBoundingClientRect();
      return b.left + b.width / 2 > innerWidth / 2 ? 1 : -1 })()""")  # noqa: E731
    throw(side())
    check(cards() == 1, f'play: a card thrown to its side did not land: {cards()}')
    throw(-side())
    check(cards() == 1, f'play: a card thrown to the wrong side was counted: {cards()}')
    finish_round(page)
    check(len(stored(page)['gm']['miss']) == 1, 'play: the card thrown to the wrong side is not marked')
    page.close()


def check_play_later(browser, lang, check):
    """Coming back an hour later opens another game than the last visit did; coins are kept, and one that is right again on
    another day gets a star."""
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    to_game(page, {**profile(lang), 'streak': 0})
    first = page.evaluate('NETO.play().kind')
    finish_round(page)
    state = stored(page)
    state['gm']['at'] -= 3600e3
    to_game(page, state)
    later = page.evaluate('NETO.play().kind')
    check(later != first, f'play: an hour later the same game opens: {later}')
    check(page.query_selector('#play .jar .c1, #play .pt, #play .bin, #play .amt') is not None, 'play: no round an hour later')
    # ten coins from another day: all of them are in the jar, and today's round gives five of them a star
    gm = {'r': 9, 'v': 3, 'run': 0, 'w': 0, 'at': 1, 'k': {f'work:p{i}': 1 for i in range(10)},
          'kd': {f'work:p{i}': '2026-01-01' for i in range(10)}, 'miss': {}}
    to_game(page, {**profile(lang), 'gm': gm})
    check(page.evaluate('NETO.play().kind') == 'pairs', 'play: the fourth visit does not open with pairs')
    check(page.locator('#play .plh .jar .c1').count() == 10, 'play: the jar does not show the ten coins that were earned before')
    finish_round(page)
    gold = [k for k, v in stored(page)['gm']['k'].items() if v == 2]
    check(len(gold) == 5, f'play: coins that got a star: {gold}')
    page.wait_for_function("() => document.querySelectorAll('#play .ovf .c2').length === 5 && document.querySelectorAll('#play .ovf .c1').length === 5")
    still(page)
    page.screenshot(path=str(OUT / f'{lang}_play_star.png'), full_page=True)
    page.close()


def check_play_keeps(browser, lang, check):
    """Someone who used Neto before the game keeps everything after opening it and playing a round, and the next lesson
    is one tap away at its end."""
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    today = page.evaluate(TODAY)
    before = {**profile(lang), 'v': 2, 'done': {'payslip-0': 100, 'payslip-1': 67, 'tax-0': 100}, 'xp': 145, 'streak': 4,
              'last': today, 'days': [today], 'miss': {'payslip-1:2': 1},
              'mdue': {'payslip-1:2': '2026-12-22'}, 'ach': {'first': '2026-12-19'}, 'bud': {'inc': '9000', 'v': {}},
              'ut': {'tax': {'best': 80, 'last': 80, 'tries': 1, 'prev': [], 'weak': [], 'pass': '2026-12-20'}},
              'rw': {'r1': 1}, 'mq': ['x'], 'theme': 'dark'}
    to_game(page, before)
    finish_round(page)
    after = stored(page)
    may_grow = {'xp', 'opens', 'ach'}
    lost = [k for k in before if k not in may_grow and after.get(k) != before[k]]
    check(not lost, f'play: saved data changed for someone who already used Neto: {lost}')
    check(after['xp'] == 145 + 6 and after['ach'].get('first') == '2026-12-19', f"play: points or achievements lost: {after['xp']}, {after['ach']}")
    check(page.evaluate("Object.keys(localStorage).every((k) => !k.endsWith('-bad'))"), 'play: the old data was read as damaged')
    page.click('#play .over [data-go]')
    settle(page)
    check(page.evaluate("!document.getElementById('lesson').hidden"), 'play: the end of a round does not open the next lesson')
    page.click('#closeL')
    settle(page)
    page.close()
