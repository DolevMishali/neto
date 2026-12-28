"""A first visit: onboarding, age, language, and what the home page shows by age."""
from .common import LOCALES, OUT, URL, axe_here, on_onboarding, profile, reloaded, seed, settle, stored, to_onboarding


def check_onboarding(browser, lang, check):
    page = browser.new_page()
    page.goto(URL)
    page.evaluate('() => localStorage.clear()')
    page.reload()
    settle(page)
    check(not on_onboarding(page) and page.query_selector('#play') is not None, 'fresh visitor should see the game first')
    to_onboarding(page)
    check(on_onboarding(page), 'fresh visitor should see onboarding after the game')
    # three steps; choosing both "employee" and "student" keeps both
    page.click('[data-obage="30"]')
    page.click('[data-obnext]')
    page.click('[data-obst="emp"]')
    page.click('[data-obst="student"]')
    page.click('[data-obnext]')
    page.click('[data-obnext]')
    settle(page)
    page.reload()
    settle(page)
    st = stored(page).get('status')
    check(sorted(st or []) == ['emp', 'student'], f'onboarding: combined status not kept: {st}')
    check(not on_onboarding(page), 'onboarding: finished onboarding shows again after reload')
    seed(page, profile(lang))
    check(not on_onboarding(page), 'seeded profile should skip onboarding')
    page.close()


def check_ages(browser, lang, check):
    """Onboarding: "up to 17" opens the exact ages and the step waits for one; the second step offers only
    statuses that fit the age (a 12-year-old is not offered "retired"), also when the age changes afterwards."""
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    seed(page, {'lang': lang})
    to_onboarding(page)
    offered = lambda: page.evaluate("[...document.querySelectorAll('[data-obst]')].map(b => b.dataset.obst)")  # noqa: E731
    page.click('[data-obage="0"]')
    page.click('[data-obnext]')
    check(page.query_selector('#obAge') is not None, 'ages: "up to 17" went on without an exact age')
    check(bool(page.inner_text('#obErr').strip()), 'ages: no message asking for the exact age')
    page.screenshot(path=str(OUT / f'{lang}_onb_teen.png'), full_page=True)
    axe_here(page, lang, check, 'onboarding, exact age')
    for age, want in [(12, ['pupil']), (15, ['emp', 'pupil']), (17, ['emp', 'student', 'pupil'])]:
        page.click(f'.ageteen [data-obage="{age}"]')
        page.click('[data-obnext]')
        check(offered() == want, f'ages: at {age} the statuses are {offered()}')
        page.screenshot(path=str(OUT / f'{lang}_onb_status_{age}.png'), full_page=True)
        page.click('[data-obback]')
    # retired at 58, then back to 14: "retired" is dropped, "employee" stays
    page.click('[data-obage="58"]')
    page.click('[data-obnext]')
    check(offered() == ['emp', 'self', 'student', 'retired'], f'ages: at 58 the statuses are {offered()}')
    page.click('[data-obst="retired"]')
    page.click('[data-obst="emp"]')
    page.click('[data-obback]')
    page.click('[data-obage="0"]')
    page.click('.ageteen [data-obage="14"]')
    for _ in range(3):
        page.click('[data-obnext]')
    settle(page)
    st = stored(page)
    check(st.get('age') == 14 and st.get('status') == ['emp'], f"ages: saved {st.get('age')}, {st.get('status')}")
    # counts go by age: the learn page, the profile and the topic cards agree
    page.evaluate("() => { location.hash = 'profile' }")
    settle(page)
    total = page.evaluate("+document.querySelectorAll('#app .stats3 b')[1].textContent.split('/')[1]")
    check(60 < total < 150, f'ages: the profile counts {total} lessons for a 14-year-old')
    page.evaluate("() => { location.hash = 'learn' }")
    settle(page)
    check(str(total) in page.inner_text('#app .ph small'), 'ages: learn and profile count different lessons')
    page.close()


def check_first_screen(browser, lang, check):
    """A new visitor gets the phone's language, can change it on the first screen, and keeps it after
    onboarding; a profile saved before languages existed stays Hebrew; "I have a class code" opens the
    student's join form."""
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, locale=LOCALES[lang])
    page = ctx.new_page()
    page.goto(URL)
    settle(page)
    check(page.evaluate('document.documentElement.lang') == lang, f'first screen: phone language {LOCALES[lang]} not used')
    check(page.locator('#app .oblang [data-lang]').count() == 5, 'first screen: no language row')
    check(page.locator(f'#app .oblang [data-lang="{lang}"][aria-checked=true]').count() == 1, 'first screen: current language not marked')
    page.screenshot(path=str(OUT / f'{lang}_first_screen.png'), full_page=True)
    axe_here(page, lang, check, 'first screen')
    target = 'ar' if lang == 'en' else 'en'
    reloaded(page, lambda: page.click(f'#app .oblang [data-lang="{target}"]'))
    got = page.evaluate('[document.documentElement.lang, !!document.querySelector("#app #play .pt")]')
    check(got == [target, True], f'first screen: language change lost or the game gone: {got}')
    to_onboarding(page)
    check(page.locator('#app .ob .oblang [data-lang]').count() == 5, 'first screen: no language row in onboarding')
    for _ in range(3):
        page.click('[data-obnext]')
        settle(page)
    settle(page)
    check(stored(page).get('lang') == target, f'first screen: language not kept after onboarding: {stored(page).get("lang")}')
    # a profile saved without a language (older data) opens in Hebrew, whatever the phone says
    seed(page, {'ageSet': 1, 'age': 30})
    check(page.evaluate('document.documentElement.lang') == 'he', 'first screen: an old profile without a language left Hebrew')
    # class code button: straight to the student's join form in class mode
    page.evaluate('() => localStorage.clear()')
    page.goto(URL)
    settle(page)
    to_onboarding(page)
    reloaded(page, lambda: page.click('[data-clsjoin]'))
    check(stored(page).get('cls', {}).get('mode') == 'class', 'first screen: class code button did not turn class mode on')
    check(page.query_selector('#app #clsJC') is not None, 'first screen: class code button did not open the join form')
    ctx.close()


def check_teen_age(browser, lang, check):
    """For a 16-year-old, a lesson meant for 18 and up holds back neither the lessons after it nor the topic
    test (bills: lesson 0 from 18, lessons 1 and 2 from 16); the age entered in onboarding grows with time."""
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    teen = {**profile(lang), 'age': 16, 'status': ['pupil'], 'ints': []}
    seed(page, teen)
    settle(page)
    check(bool(stored(page).get('ageAt')), 'age: an age saved without its day did not get one')
    page.goto(URL + '#topic-bills')
    settle(page)
    check(page.query_selector('#app .node[data-go="bills-1"]') is not None, 'teen: a lesson for 16 waits for one for 18')
    seed(page, {**teen, 'done': {'bills-1': 100, 'bills-2': 100}})
    page.goto(URL + '#topic-bills')
    settle(page)
    check(page.query_selector('#app [data-exam]') is not None, 'teen: the topic test waits for a lesson for 18')
    seed(page, {**teen, 'ageAt': '2000-01-01'})
    settle(page)
    st = stored(page)
    check(st.get('age', 0) >= 42 and st.get('ageAt', '') > '2025', f'age: did not grow with time: {st.get("age")}, {st.get("ageAt")}')
    page.close()


def check_home_age(browser, lang, check):
    """Home: the tax-refund reminder sits under the next lesson and only for adults who work;
    a teen gets teen lines in "what changed"."""
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    seed(page, profile(lang))
    adult_news = page.locator('#app .news .kv').all_inner_texts()
    ban = page.query_selector('#app .rfban')
    if ban:
        after = page.evaluate("document.querySelector('#app .hero').compareDocumentPosition(document.querySelector('#app .rfban')) & 4")
        check(bool(after), 'home: the refund reminder is above the next lesson')
    seed(page, {**profile(lang), 'age': 16, 'status': ['pupil'], 'ints': []})
    check(page.query_selector('#app .rfban') is None, 'home: a 16-year-old sees the tax-refund reminder')
    teen_news = page.locator('#app .news .kv').all_inner_texts()
    check(len(teen_news) == 4 and teen_news != adult_news, f'home: teen "what changed" is not the teen list: {teen_news}')
    page.screenshot(path=str(OUT / f'{lang}_home_teen.png'), full_page=True)
    page.close()
