"""The short games (src/js/play/): the button on the home page, the choice of three games, and each game's screen."""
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


def choose(page, kind=None):
    """On the choice screen, press a game, or the suggested one."""
    page.click(f'.gopt[data-plgo={kind}]' if kind else '.gopt.up')
    settle(page)
    page.wait_for_selector('#play .plh, #play .over')


def to_choice(page):
    page.evaluate("location.hash = 'game'")
    settle(page)
    page.wait_for_selector('#plays .gopt')


def to_game(page, state, kind=None):
    """Seed a saved state and open a game from the choice screen: the suggested one, unless a kind is given."""
    seed(page, state)
    to_choice(page)
    choose(page, kind)


def check_play_home(browser, lang, check):
    """The games are on screens of their own. The home page has a button near the top that opens the choice of three,
    Back returns from a game to the choice and from there home; a new visitor gets the onboarding first, also at the
    game's address."""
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
    globe_list(page, lang, check, 'the choice of a game')
    choose(page)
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
    check(page.locator('#plays .gopt').count() == 3 and page.query_selector('#play') is None, 'play: Back does not return to the choice of a game')
    page.click('.topbar .back')
    settle(page)
    check(page.query_selector('#app .hero') is not None and page.query_selector('#play') is None, 'play: Back does not return to the home page')
    check(page.inner_text('.gobtn') != said, f'play: the button says the same after a round: {said}')
    page.close()


def check_play_choice(browser, lang, check):
    """The choice shows all three games at once, with one of them suggested, also on a small screen; each game opens
    from it at its first round and at a later one. Leaving a round in the middle locks nobody in: another game opens,
    and the first one goes on from where it was. Another round keeps the game, and its end offers another one."""
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    today = page.evaluate(TODAY)
    later = {'r': 9, 'v': 2, 'run': 4, 'w': 1, 'k': {'work:p0': 1, 'work:s0': 1, 'num:n0': 1}, 'kd': {}, 'miss': {}, 'pd': today, 'pm': 7}
    for width, height, big in ((390, 844, False), (320, 568, False), (360, 640, True)):
        page.set_viewport_size({'width': width, 'height': height})
        seed(page, {**profile(lang), 'big': big})
        to_choice(page)
        still(page)
        got = page.evaluate("""() => { const low = document.querySelector('.tabbar').getBoundingClientRect().top;
          return [...document.querySelectorAll('.gopt')].map((a) => { const r = a.getBoundingClientRect();
            return { kind: a.dataset.plgo, ok: r.left >= 0 && r.right <= innerWidth && r.top >= 0, seen: r.bottom <= low, text: a.innerText,
              out: [...a.querySelectorAll('b, small, em')].filter((e) => { const q = e.getBoundingClientRect(); return q.left < r.left || q.right > r.right || q.bottom > r.bottom }).length } }) }""")
        what = f'play, choice, {width} wide, big {big}'
        check([g['kind'] for g in got] == ['pairs', 'sort', 'order'], f'{what}: games {got}')
        check(all(g['ok'] and not g['out'] for g in got), f'{what}: does not fit: {got}')
        check(all(g['seen'] for g in got) or height < 660, f'{what}: a game is below the screen: {got}')
        check(page.locator('.gopt em').count() == 1 and page.locator('.gopt.up em').count() == 1, f'{what}: not exactly one game is suggested')
        page.screenshot(path=str(OUT / f'{lang}_play_choice_{width}.png'), full_page=True)
        for kind in ('pairs', 'sort', 'order'):
            for gm in (None, {**later, 'at': page.evaluate('Date.now()')}):
                to_game(page, {**profile(lang), 'big': big, **({'gm': gm} if gm else {})}, kind)
                now = page.evaluate('NETO.play()')
                check(now['kind'] == kind and page.get_attribute('#play', 'data-kind') == kind, f'{what}: {kind} opened {now}')
                check(gm is not None or now['tier'] == 0, f"{what}: the first round of {kind} starts at {now['tier']}")
                still(page)
                fit = page.evaluate(FIT)
                check(not fit['cut'] and not fit['wide'], f'{what}, {kind}: {fit}')
                check(not fit['under'] or height < 600, f'{what}, {kind}: below the screen')
    # the longest words of all areas, on the tiles of a narrow phone
    page.set_viewport_size({'width': 320, 'height': 568})
    to_game(page, profile(lang), 'pairs')
    cut = page.evaluate("""() => { const out = []; document.querySelectorAll('#play .pt span').forEach((e, i) => i && e.closest('.pt').remove());
      const t = document.querySelector('#play .pt'), e = t.querySelector('span');
      for (const [n, text] of NETO.playWords()) { t.className = 'pt ' + n; e.style.fontSize = ''; e.className = ''; e.textContent = text; NETO.playFit(); NETO.playFit();
        if (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1) out.push(text) } return out }""")
    check(not cut, f'play: words cut off on a tile of a narrow phone: {cut}')
    page.set_viewport_size({'width': 390, 'height': 844})
    seed(page, profile(lang))
    to_choice(page)
    axe_here(page, lang, check, 'the choice of a game')
    # one right move in each game, and on to the next: every round waits where it was left
    left = {}
    for kind in ('sort', 'pairs', 'order'):
        choose(page, kind)
        for q in page.evaluate('NETO.play().moves'):
            page.click('#play ' + q)
        still(page)
        left[kind] = page.evaluate("[...document.querySelectorAll('#play .gone, #play .rungs .in, #play .bin .num')].map((e) => e.textContent).join()")
        page.click('.topbar .back')
        settle(page)
    check(page.locator('.gopt em').count() == 3, 'play: the games left in the middle are not marked')
    for kind in ('order', 'sort', 'pairs'):
        choose(page, kind)
        still(page)
        back = page.evaluate("[...document.querySelectorAll('#play .gone, #play .rungs .in, #play .bin .num')].map((e) => e.textContent).join()")
        check(back == left[kind] and page.evaluate('NETO.play().kind') == kind, f'play: {kind} did not wait where it was left: {left[kind]} / {back}')
        finish_round(page)
        check(page.evaluate('NETO.play().kind') == kind, f'play: the end of {kind} is of another game')
        page.click('.ovb a')
        settle(page)
    gm = stored(page)['gm']
    check((gm['r'], gm['run'], gm['v']) == (3, 3, 1), f"play: three games left and finished count as {gm['r']}, {gm['run']}, {gm['v']}")
    # a game whose round has ended starts a new one from the choice, and another round keeps the game
    choose(page, 'order')
    check(not page.evaluate('NETO.play().over'), 'play: the choice opens a round that has ended')
    finish_round(page)
    page.click('[data-plmore]')
    settle(page)
    check(page.evaluate('NETO.play().kind') == 'order' and not page.evaluate('NETO.play().over'), 'play: another round changed the game')
    check(not errors, f'play: JS errors {errors}')
    page.close()


def check_play_rounds(browser, lang, check):
    """Eight rounds in a row, each the suggested one: all three games come, each can be finished, and everything fits, on a narrow screen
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
        page.click('.ovb a')
        settle(page)
        choose(page)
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
    page.evaluate("location.hash = 'game-pairs'")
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
    """Coming back an hour later suggests another game than the last visit did; coins are kept, and one that is right again on
    another day gets a star."""
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    to_game(page, {**profile(lang), 'streak': 0})
    first = page.evaluate('NETO.play().kind')
    finish_round(page)
    state = stored(page)
    state['gm']['at'] -= 3600e3
    to_game(page, state)
    later = page.evaluate('NETO.play().kind')
    check(later != first, f'play: an hour later the same game is suggested: {later}')
    check(page.query_selector('#play .jar .c1, #play .pt, #play .bin, #play .amt') is not None, 'play: no round an hour later')
    # ten coins from another day: all of them are in the jar, and today's round gives five of them a star
    gm = {'r': 9, 'v': 3, 'run': 0, 'w': 0, 'at': 1, 'k': {f'work:p{i}': 1 for i in range(10)},
          'kd': {f'work:p{i}': '2026-01-01' for i in range(10)}, 'miss': {}}
    to_game(page, {**profile(lang), 'gm': gm})
    check(page.evaluate('NETO.play().kind') == 'pairs', 'play: the fourth visit does not suggest pairs')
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
