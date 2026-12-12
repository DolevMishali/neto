"""Run every lesson to completion and open every page; fail on JS errors or stuck lessons.
usage: python3 tests/e2e.py he|en      (screenshots -> tests/out/)"""
import os, sys
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
U = 'file://' + os.path.join(ROOT, 'dist', 'index.html')
OUT = os.path.join(ROOT, 'tests', 'out'); os.makedirs(OUT, exist_ok=True)
PAGES = ['', '#learn', '#reels', '#tools', '#profile', '#tool-refund', '#tool-mortgage', '#tool-budget', '#tool-rights',
         '#tool-slip', '#tool-invest', '#tool-compound', '#tool-tax', '#tool-retire', '#tool-jobq', '#tool-gloss', '#cat-teen', '#topic-tax', '#a11y', '#privacy']

def run(lang):
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(viewport={'width': 390, 'height': 844})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.route('**/fonts.googleapis.com/**', lambda r: r.abort())
        pg.goto(U)
        pg.evaluate(f"localStorage.setItem('shekel-v1',JSON.stringify({{lang:'{lang}',ageSet:1,age:30,status:['emp','student'],ints:[0,4],opens:3}}))")
        pg.reload(); pg.wait_for_timeout(400)
        ids = pg.evaluate('NETO.lessons()'); stuck = []
        for lid in ids:
            pg.evaluate(f"NETO.open('{lid}')"); pg.wait_for_timeout(30)
            n = 0; tries = {}
            while not pg.evaluate("document.getElementById('lesson').hidden") and n < 120:
                n += 1
                if pg.evaluate("!!document.querySelector('#lesson .done2')"):
                    pg.click('#closeL'); continue
                if pg.evaluate("!!document.querySelector('#lesson .opt:not([disabled])')"):
                    k = pg.evaluate("document.querySelector('#lesson h2')?.textContent||''")
                    i = tries.get(k, 0); tries[k] = i + 1
                    opts = pg.query_selector_all('#lesson .opt'); opts[i % len(opts)].click()
                act = pg.query_selector('#act')
                if act and act.is_enabled(): act.click()
                pg.wait_for_timeout(15)
            if n >= 120: stuck.append(lid)
        for h in PAGES:
            pg.goto(U + h); pg.wait_for_timeout(500)
            pg.screenshot(path=os.path.join(OUT, f'{lang}_{h.strip("#") or "home"}.png'), full_page=True)
        b.close()
    print(lang, 'lessons', len(ids), 'stuck', stuck, 'errors', errs[:5])
    if stuck or errs: sys.exit(1)

run(sys.argv[1] if len(sys.argv) > 1 else 'he')
