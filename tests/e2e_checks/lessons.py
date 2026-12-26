"""Lessons and tests: playing, moving, saving, the end-of-topic test."""
from .common import OUT, RTL, URL, answer_all, axe_here, play_lesson, profile, seed, settle, stored


def check_lessons(page, check):
    ids = page.evaluate('NETO.lessons()')
    for lid in ids:
        check(play_lesson(page, lid), f'lesson {lid}: stuck')
    print(len(ids), 'lessons played')


def check_persistence(page, check):
    lesson_id = page.evaluate('NETO.lessons()[0]')
    play_lesson(page, lesson_id)
    page.reload()
    settle(page)
    check(lesson_id in stored(page).get('done', {}), f'lesson {lesson_id}: progress lost after reload')


def check_lesson_moves(browser, lang, check):
    """In a lesson: swiping towards the start of the line goes on, the other way goes back; each new card and
    question takes focus and Enter goes on from there; the right answer is not always in the same place."""
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, has_touch=True)
    page = ctx.new_page()
    seed(page, {**profile(lang), 'age': 15, 'status': ['pupil']})
    on = 140 if lang in RTL else -140
    swipe = lambda dx: page.evaluate("""dx => { const el = document.getElementById('lbody');
      const f = (t, x) => { const p = new Touch({ identifier: 1, target: el, clientX: x, clientY: 400 });
        el.dispatchEvent(new TouchEvent(t, { bubbles: true, touches: t === 'touchend' ? [] : [p], changedTouches: [p] })) };
      f('touchstart', 200); f('touchend', 200 + dx) }""", dx)  # noqa: E731
    head = lambda: page.evaluate("document.querySelector('#stepBox h2').textContent")  # noqa: E731
    focused = lambda: page.evaluate("document.activeElement === document.querySelector('#stepBox h2')")  # noqa: E731
    page.evaluate("NETO.open('youth-0')")
    settle(page)
    first = head()
    check(focused(), 'moves: the first card did not take focus')
    swipe(on)
    second = head()
    check(second != first, 'moves: a forward swipe did not go on')
    check(focused(), 'moves: the next card did not take focus')
    swipe(-on)
    check(head() == first, 'moves: a backward swipe did not go back')
    page.keyboard.press('Enter')
    check(head() == second, 'moves: Enter on the heading did not go on')
    for _ in range(20):
        if page.query_selector('#lesson .opt'):
            break
        page.keyboard.press('Enter')
    check(page.query_selector('#lesson .opt') is not None and focused(), 'moves: the question did not take focus')
    page.screenshot(path=str(OUT / f'{lang}_lesson_question.png'))
    axe_here(page, lang, check, 'lesson question')
    page.evaluate('NETO.back()')
    # answers come in a random order: over these lessons the right one is first, second and last
    seen = set()
    for lid in [i for i in page.evaluate('NETO.lessons()') if i.startswith(('youth-', 'pocket-'))]:
        page.evaluate('id => NETO.open(id)', lid)
        for _ in range(60):
            if page.query_selector('#lesson .done2') or page.evaluate("document.getElementById('lesson').hidden"):
                break
            if page.query_selector('#lesson .opt:not([disabled])'):
                page.click('#lesson .opt')
                page.click('#act')
                at = page.evaluate("[...document.querySelectorAll('#lesson .opt')].findIndex(b => b.classList.contains('ok'))")
                if page.locator('#lesson .opt').count() == 3:
                    seen.add(at)
            page.click('#act')
        page.evaluate('NETO.back()')
    check(seen == {0, 1, 2}, f'moves: the right answer was only in places {sorted(seen)}')
    ctx.close()


def check_lesson_tool_link(page, check):
    """The "try it on your own numbers" link on a lesson's finish screen closes the lesson and
    opens the tool; the page behind the lesson must not stay inert (audit A1)."""
    page.evaluate("() => { location.hash = 'topic-pension' }")
    settle(page)
    page.evaluate("id => NETO.open(id)", 'pension-0')
    settle(page)
    if not check(answer_all(page), 'tool link: lesson pension-0 did not reach its finish screen'):
        return
    link = page.query_selector('#lesson .nextt[data-closeto]')
    if not check(link is not None, 'tool link: no tool link on the finish screen of pension-0'):
        return
    link.click()
    settle(page)
    check(page.evaluate("document.getElementById('lesson').hidden"), 'tool link: lesson still shown')
    check(page.evaluate("location.hash") == '#tool-retire', f'tool link: opened {page.evaluate("location.hash")}, expected #tool-retire')
    inert = page.evaluate("[document.getElementById('app').inert, !!document.getElementById('tabbar')?.inert]")
    check(inert == [False, False], f'tool link: page behind the lesson is still inert (app, tabbar): {inert}')
    try:
        page.click('#app input[data-rt="sal"]', timeout=10000)
        page.fill('#app input[data-rt="sal"]', '15000')
    except Exception as e:  # any failure here means the tool cannot be used
        check(False, f'tool link: cannot type in the tool after the lesson: {e}')


def check_exam(browser, lang, check):
    """the end-of-topic test (src/js/lesson/exam.js, src/js/lib/exam.js)"""
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    seed(page, profile(lang))
    ids = page.evaluate('NETO.lessons()')
    by = {}
    for lid in ids:
        by.setdefault(lid.rsplit('-', 1)[0], []).append(lid)
    # a topic with enough lessons for two tests with no question in common
    t = next(k for k, v in by.items() if len(v) >= 7)
    ls = by[t]
    # locked: not every lesson is done
    seed(page, {**profile(lang), 'done': {lid: 100 for lid in ls[:-1]}})
    page.goto(URL + f'#topic-{t}')
    settle(page)
    check(page.query_selector('#app #utH') is not None, f'exam: no test part on topic {t}')
    check(page.query_selector('#app [data-exam]') is None, f'exam: test {t} open before its lessons are done')
    # the last lesson's finish screen leads to the test
    page.evaluate('id => NETO.open(id)', ls[-1])
    settle(page)
    check(answer_all(page), f'exam: lesson {ls[-1]} did not reach its finish screen')
    check(page.query_selector('#lesson .done2 .nextr') is not None, 'exam: last lesson does not show the test as next')
    page.click('#act')
    settle(page)
    check(page.evaluate("!document.getElementById('lesson').hidden"), 'exam: test did not open from the last lesson')
    check(answer_all(page), f'exam: test {t} stuck')
    check(page.query_selector('#lesson .clsres') is not None, 'exam: no result screen')
    r1 = (stored(page).get('ut') or {}).get(t) or {}
    n = len(r1.get('prev') or [])
    check(r1.get('tries') == 1 and 5 <= n <= 10, f'exam: test not recorded: {r1}')
    check(r1.get('pass') is None or r1.get('best', 0) >= 70, f'exam: passed below 70%: {r1}')
    page.screenshot(path=str(OUT / f'{lang}_exam_result.png'), full_page=True)
    axe_here(page, lang, check, 'topic test result')
    page.click('#act')
    settle(page)
    check(page.evaluate('location.hash') == f'#topic-{t}', 'exam: "back to topic" did not go to the topic')
    check(page.query_selector('#app [data-exam]') is not None, 'exam: no retake button')
    if r1.get('weak') and not r1.get('pass'):
        check(page.locator('#app .lines [data-go]').count() == len(r1['weak']), 'exam: weak lessons not listed on the topic page')
    page.screenshot(path=str(OUT / f'{lang}_exam_topic.png'), full_page=True)
    axe_here(page, lang, check, 'topic page with test')
    # retake: other questions first
    page.click('#app [data-exam]')
    settle(page)
    check(answer_all(page), f'exam: retake {t} stuck')
    r2 = stored(page)['ut'][t]
    check(r2.get('tries') == 2, f'exam: retake not counted: {r2}')
    check(not set(r1.get('prev') or []) & set(r2.get('prev') or []), 'exam: retake repeated questions')
    page.click('#act')
    settle(page)
    # passed: the topic list says so, and the last lesson no longer leads to the test
    st = stored(page)
    st['ut'][t]['pass'] = '2026-12-16'
    st['ut'][t]['best'] = 90
    seed(page, st)
    page.goto(URL + f'#topic-{t}')
    settle(page)
    check(page.query_selector('#app .kv2 .okc') is not None, 'exam: passed test not shown on the topic page')
    for e in errors[:5]:
        check(False, f'exam: JS error: {e}')
    page.close()
