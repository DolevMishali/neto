"""What the checks share: the page, seeding a saved state, waiting, playing a lesson."""
import functools
import http.server
import pathlib
import threading

ROOT = pathlib.Path(__file__).resolve().parents[2]


class Quiet(http.server.SimpleHTTPRequestHandler):
    extra = ()  # more headers, as (name, value)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        for name, value in self.extra:
            self.send_header(name, value)
        super().end_headers()

    def log_message(self, *args):
        pass


def serve(folder, extra=()):
    """Serve the folder on a free port of this machine and return its address. The checks open the app from a server,
    as users do (the web page and the APK are both https). When a page opened as a file reads localStorage early in its
    load, Chromium at times gives it an empty one after a reload, even on a page with no code of ours, and what was
    saved is gone: about 1 in 350 reloads of the app, and none in thousands from a server (measured 27.12.2026)."""
    # Python's own queue holds 5 connections: with a few browsers at once the next one was refused
    server = type('Server', (http.server.ThreadingHTTPServer,), {'request_queue_size': 128})(('127.0.0.1', 0), functools.partial(type('Served', (Quiet,), {'extra': extra}), directory=str(folder)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return f'http://127.0.0.1:{server.server_port}/'


SITE = serve(ROOT / 'dist')
URL = SITE + 'index.html'
OUT = ROOT / 'tests' / 'out'
KEY = 'shekel-v1'

# route -> CSS selector that only that page renders (besides a non-empty <h1>)
PAGES = {
    '': '#app .ph', '#learn': '#app .ph', '#tools': '#app .ph', '#profile': '#app .ph',
    '#reels': '#app .reel', '#tool-refund': '#app h1', '#tool-money': '#app .mqq', '#tool-rguide': '#app [data-rgy]', '#tool-scam': '#app #scText', '#tool-mortgage': '#app input',
    '#tool-budget': '#app input', '#tool-rights': '#app h1', '#tool-slip': '#app input',
    '#tool-invest': '#app button', '#tool-compound': '#app input', '#tool-tax': '#app h1',
    '#tool-retire': '#app input', '#tool-jobq': '#app input', '#tool-gloss': '#app h1',
    '#cat-teen': '#app .topic', '#topic-tax': '#app .node', '#path': '#app .node', '#game': '#app .gopt', '#game-pairs': '#app #play .plh', '#game-sort': '#app #play .plh', '#game-order': '#app #play .plh', '#a11y': '#app .prose', '#privacy': '#app .prose', '#terms': '#app .prose',
}
NO_H1 = {'#reels'}
RTL = {'he', 'ar'}
AXE = ROOT / 'node_modules' / 'axe-core' / 'axe.min.js'
AXE_PAGES = ['', '#learn', '#tools', '#profile', '#tool-slip', '#tool-rights', '#topic-tax', '#path', '#game']
LOCALES = {'he': 'he-IL', 'en': 'en-US', 'ar': 'ar-EG', 'ru': 'ru-RU', 'am': 'am-ET'}


class Check:
    def __init__(self):
        self.failures = []

    def __call__(self, ok, what):
        if not ok:
            self.failures.append(what)
        return ok


def profile(lang):
    return {'lang': lang, 'ageSet': 1, 'age': 30, 'status': ['emp', 'student'], 'ints': [0, 4], 'opens': 3}


def settle(page):
    """Wait until the app has nothing left to do: the route is drawn, no screen transition or closing sheet is
    running, and a pending save is written (NETO.idle in src/js/app/boot.js)."""
    page.evaluate('() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r))))')
    page.wait_for_function('() => window.NETO && NETO.idle()')


def still(page):
    """settle(), and the entrance animations are over: for screenshots and colour checks."""
    settle(page)
    page.wait_for_function("""() => !document.getElementById('splash') && document.getAnimations().every((a) =>
      a.playState !== 'running' || !a.effect || a.effect.getComputedTiming().endTime === Infinity)""")


def reloaded(page, act):
    """Do something that makes the app reload the page, and wait for the new page."""
    page.evaluate('() => { window.__before = 1 }')
    act()
    page.wait_for_function('() => !window.__before && window.NETO')
    settle(page)


def seed(page, state):
    page.goto(URL)
    page.evaluate('([k, v]) => localStorage.setItem(k, JSON.stringify(v))', [KEY, state])
    page.reload()
    settle(page)


def stored(page):
    return page.evaluate('k => JSON.parse(localStorage.getItem(k) || "{}")', KEY)


def on_onboarding(page):
    return page.evaluate("!!document.querySelector('#app .ob')")


def play_lesson(page, lesson_id):
    """Answer each question (cycling through the options on retries) until the lesson closes. The clicks are made
    inside the page, which is what makes playing all the lessons quick; check_lesson_moves uses real ones."""
    return page.evaluate("""async (id) => {
      const lesson = document.getElementById('lesson'), tries = {}, end = Date.now() + 15000;
      NETO.open(id);
      if (lesson.hidden) return false;
      while (Date.now() < end) {
        if (lesson.hidden) return true;
        const opts = lesson.querySelectorAll('.opt'), act = document.getElementById('act');
        if (lesson.querySelector('.done2')) document.getElementById('closeL').click();
        else {
          if (lesson.querySelector('.opt:not([disabled])')) {
            const q = lesson.querySelector('h2').textContent;
            tries[q] = (tries[q] ?? -1) + 1;
            opts[tries[q] % opts.length].click();
          }
          if (act && !act.disabled) act.click();
        }
        await new Promise((r) => setTimeout(r));
      }
      return false }""", lesson_id)


def answer_all(page):
    """Take the first answer of every question until the finish screen shows; False when it never does."""
    return page.evaluate("""async () => {
      const end = Date.now() + 15000;
      while (Date.now() < end) {
        if (document.querySelector('#lesson .done2')) return true;
        document.querySelector('#lesson .opt:not([disabled])')?.click();
        document.getElementById('act').click();
        await new Promise((r) => setTimeout(r));
      }
      return false }""")


def axe_here(page, lang, check, name):
    """axe-core on the screen as it is now (class mode screens need their own state)"""
    if not AXE.exists():
        return
    page.emulate_media(reduced_motion='reduce')
    still(page)
    page.evaluate(AXE.read_text(encoding='utf-8') + ';0')
    res = page.evaluate("""() => axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })
      .then(r => r.violations.map(v => ({ id: v.id, impact: v.impact, t: v.nodes.slice(0, 3).map(n => n.target.join(' ')).join('; ') })))""")
    for v in res:
        print(f"{lang}: axe {v['impact']} {v['id']} {name}: {v['t']}")
        check(v['impact'] not in ('serious', 'critical'), f"axe {v['impact']}: {v['id']} on {name}")
    page.emulate_media(reduced_motion='no-preference')
