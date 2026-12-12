"""Screenshot single frames of a reel for review.
usage: python3 reels/shot.py reels/r1 1.5 12 30"""
import os
import sys

from playwright.sync_api import sync_playwright

CHROME = '/opt/pw-browsers/chromium'  # preinstalled in cloud sessions; otherwise Playwright's own
d = os.path.abspath(sys.argv[1])
with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': CHROME} if os.path.exists(CHROME) else {})); pg = b.new_page(viewport={'width': 1080, 'height': 1920})
    pg.goto('file://' + os.path.join(d, 'reel.html')); pg.wait_for_timeout(500)
    for t in sys.argv[2:]:
        pg.evaluate(f'seek({float(t)})'); pg.screenshot(path=os.path.join(d, f'frame_{t}.jpg'), type='jpeg', quality=80)
        print(os.path.join(d, f'frame_{t}.jpg'))
