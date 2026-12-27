"""Every page renders, in its language and accessibly; navigation, path and search."""
import datetime

from .common import AXE, AXE_PAGES, NO_H1, OUT, PAGES, RTL, URL, on_onboarding, profile, seed, settle, still


def check_pages(page, lang, check):
    for route, marker in PAGES.items():
        page.goto(URL + route)
        still(page)
        name = route.strip('#') or 'home'
        check(not on_onboarding(page), f'{name}: shows onboarding instead of the page')
        check(page.query_selector(marker) is not None, f'{name}: missing {marker}')
        if route not in NO_H1:
            h1 = page.evaluate("document.querySelector('#app h1')?.textContent.trim() || ''")
            check(bool(h1), f'{name}: empty <h1>')
        page.screenshot(path=str(OUT / f'{lang}_{name}.png'), full_page=True)


def check_fresh(page, check):
    """the "new" and "coming soon" tags (src/js/ui/fresh.js) show where they should"""
    page.goto(URL + '#tools')
    settle(page)
    new = page.locator('#app .ntag:not(.soon)').count()
    if datetime.date.today().isoformat() <= '2027-01-31':
        check(new == 3, f'fresh: {new} "new" tags on the tools page, expected 3')
    page.goto(URL + '#tool-slip')
    settle(page)
    check(page.locator('#app .drop .ntag.soon').count() == 1, 'fresh: no "coming soon" tag on the photo upload')


def check_fast_nav(page, check):
    """Quick taps between screens skip view transitions; that must not raise errors (QA 21.12)."""
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(URL)
    settle(page)
    for h in ['learn', 'tools', 'profile', 'topic-tax', 'path', '', 'learn', 'tool-tax']:
        page.evaluate('h => { location.hash = h }', h)
        page.wait_for_timeout(40)  # on purpose: faster than a screen transition
    settle(page)
    check(not errs, f'fast navigation: page errors: {errs[:2]}')
    check(bool(page.evaluate("document.querySelector('#app h1')?.textContent.trim()")), 'fast navigation: last screen did not render')


def check_language(page, lang, check):
    """lang and dir on <html>; Hebrew letters left on screen in another language are reported."""
    page.goto(URL)
    settle(page)
    got = page.evaluate('[document.documentElement.lang, document.documentElement.dir]')
    check(got == [lang, 'rtl' if lang in RTL else 'ltr'], f'language: html lang/dir is {got}')
    if lang == 'he':
        return
    left = {}
    for route in PAGES:
        page.goto(URL + route)
        settle(page)
        # text marked lang="he" (the language picker's own name) is Hebrew on purpose
        n = page.evaluate("""() => { const w = document.createTreeWalker(document.getElementById('app'), NodeFilter.SHOW_TEXT);
          let n = 0, t; while ((t = w.nextNode())) { if (t.parentElement.closest('[lang=he]')) continue;
          n += (t.data.match(/[\\u0590-\\u05FF]/g) || []).length } return n }""")
        if n:
            left[route or '#home'] = n
    print(f'{lang}: Hebrew letters left on screen: {left or "none"}')


def check_axe(page, lang, check):
    """axe-core on the main screens; serious and critical violations fail."""
    if not AXE.exists():
        print(f'{lang}: axe skipped (npm install axe-core to run it)')
        return
    src = AXE.read_text(encoding='utf-8')
    seen = {}
    # the entry animation fades content in; measure colours as they end up, not halfway through the fade
    page.emulate_media(reduced_motion='reduce')
    for route in AXE_PAGES:
        page.goto(URL + route)
        still(page)
        page.add_script_tag(content=src)
        res = page.evaluate("""() => axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })
          .then(r => r.violations.map(v => ({ id: v.id, impact: v.impact, n: v.nodes.length, t: v.nodes[0] && v.nodes[0].target.join(' '),
            d: v.nodes.slice(0, 6).map(n => { const c = (n.any[0] || {}).data || {}; return n.target.join(' ') + (c.contrastRatio ? ` ${c.fgColor} on ${c.bgColor} = ${c.contrastRatio}` : '') }) })))""")
        for v in res:
            for d in v['d']:
                print(f"{lang}: axe {v['id']} {route or '#home'}: {d}")
            seen.setdefault((v['id'], v['impact']), []).append(f"{route or '#home'} x{v['n']} {v['t']}")
    for (rule, impact), where in sorted(seen.items()):
        print(f'{lang}: axe {impact} {rule}: {"; ".join(where[:3])}')
        check(impact not in ('serious', 'critical'), f'axe {impact}: {rule} on {", ".join(w.split()[0] for w in where)}')
    if not seen:
        print(f'{lang}: axe found nothing on {len(AXE_PAGES)} screens')
    page.emulate_media(reduced_motion='no-preference')


def check_path_search(browser, lang, check):
    """The path (#path) has 8 stages and opens its next lesson; search finds a lesson by its name and by
    words inside lessons, in this language; lessons for another age leave the catalogue until "show all"."""
    ctx = browser.new_context(viewport={'width': 390, 'height': 844})
    page = ctx.new_page()
    seed(page, profile(lang))
    page.evaluate("() => { location.hash = 'path' }")
    settle(page)
    n = page.locator('#app .path .node').count()
    check(n == 8, f'path: {n} stages, expected 8')
    check(page.locator('#app .node.cur [data-pgo], #app .node.cur[data-pgo]').count() == 1, 'path: no current stage')
    page.screenshot(path=str(OUT / f'{lang}_path_fresh.png'), full_page=True)
    page.click('#app .node.cur')
    settle(page)
    check(page.is_visible('#lesson'), 'path: the current stage did not open a lesson')
    page.evaluate('NETO.back()')
    settle(page)
    # search by a lesson name, in this language
    page.evaluate("() => { location.hash = 'topic-tax' }")
    settle(page)
    name = page.locator('#app .node .nt2 b').first.inner_text().strip()
    page.evaluate("() => { location.hash = 'learn' }")
    settle(page)
    check(page.locator('#app .pathr').count() == 1, 'learn: no path row')
    page.fill('#lq', name)
    settle(page)
    titles = page.locator('#app .sres .sr1 b').all_inner_texts()
    check(any(t.strip() == name for t in titles[:5]), f'search: lesson {name!r} not in the first results: {titles[:5]}')
    # search inside lesson text: a form number that only lesson bodies mention
    page.fill('#lq', '106')
    settle(page)
    check(page.locator('#app .sres .sr1').count() > 0, 'search: nothing found for 106')
    check(page.locator('#app .sres .snip mark').count() > 0, 'search: no text snippet for a match inside a lesson')
    page.screenshot(path=str(OUT / f'{lang}_search.png'), full_page=True)
    page.fill('#lq', '')
    # age: teen-only topics leave the catalogue at 30, "show all" brings them back; at 15 they show
    page.evaluate("() => { location.hash = 'cat-teen' }")
    settle(page)
    check(page.locator('#app [data-href="topic-youth"]').count() == 0, 'age: a teen-only topic shows at age 30')
    if check(page.locator('#app [data-ageall]').count() == 1, 'age: no "show all" for hidden topics'):
        page.click('#app [data-ageall]')
        settle(page)
        check(page.locator('#app [data-href="topic-youth"]').count() == 1, 'age: "show all" did not show the teen topic')
    seed(page, {**profile(lang), 'age': 15, 'status': ['pupil']})
    page.evaluate("() => { location.hash = 'cat-teen' }")
    settle(page)
    check(page.locator('#app [data-href="topic-youth"]').count() == 1, 'age: a teen topic is missing at age 15')
    page.evaluate("() => { location.hash = 'path' }")
    settle(page)
    check(page.locator('#app .path .node').count() == 8, 'path: no 8 stages at age 15')
    page.screenshot(path=str(OUT / f'{lang}_path_15.png'), full_page=True)
    ctx.close()


def check_tap_zoom(browser, lang, check):
    """A quick second tap on a control must not zoom the page (reported 27.12.2026: two fast taps on a button
    enlarged the screen). The browser takes its double-tap zoom away from touch-action:manipulation; pinch-zoom stays."""
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2.6, is_mobile=True, has_touch=True)
    page = ctx.new_page()
    seed(page, profile(lang))
    sel = ':is(#app, #tabbar) :is(button, a, input)'
    for route in ['', '#learn', '#tools', '#profile', '#tool-slip', '#reels']:
        page.goto(URL + route)
        settle(page)
        got = page.evaluate('sel => [...new Set([...document.querySelectorAll(sel)].map((e) => getComputedStyle(e).touchAction))]', sel)
        check(got == ['manipulation'], f'tap zoom: {route or "home"} controls have touch-action {got}')
    root = page.evaluate('getComputedStyle(document.documentElement).touchAction')
    check(root == 'manipulation', f'tap zoom: the root keeps double-tap zoom (touch-action {root})')
    # two fast taps both reach the app, and the page keeps its scale
    page.goto(URL)
    settle(page)
    page.evaluate("() => { window.__taps = 0; addEventListener('click', () => { window.__taps += 1 }, true) }")
    at = page.evaluate("""() => { const r = document.querySelector('#tabbar a[data-tab=learn]').getBoundingClientRect();
      return {x: r.x + r.width / 2, y: r.y + r.height / 2} }""")
    for _ in range(2):
        page.touchscreen.tap(at['x'], at['y'])
        page.wait_for_timeout(60)
    settle(page)
    taps = page.evaluate('window.__taps')
    check(taps == 2, f'tap zoom: {taps} of 2 fast taps reached the app')
    scale = page.evaluate('visualViewport.scale')
    check(scale == 1, f'tap zoom: two fast taps changed the page scale to {scale}')
    ctx.close()
