"""Render a reel's animated HTML to a silent 1080x1920 MP4.
usage: python3 reels/render.py reels/r1 [duration_seconds]
The page must expose window.seek(t) that draws the frame at time t (pure function of t)."""
import os
import subprocess
import sys

from playwright.sync_api import sync_playwright

CHROME = '/opt/pw-browsers/chromium'  # preinstalled in cloud sessions; otherwise Playwright's own
d = os.path.abspath(sys.argv[1]); DUR = float(sys.argv[2]) if len(sys.argv) > 2 else 44.0
FPS = 30; N = int(DUR * FPS); tmp = os.path.join(d, 'silent_tmp.mp4'); out = os.path.join(d, 'silent.mp4')
ff = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', str(FPS), '-c:v', 'mjpeg', '-i', '-',
                       '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', tmp], stdin=subprocess.PIPE)
with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': CHROME} if os.path.exists(CHROME) else {})); pg = b.new_page(viewport={'width': 1080, 'height': 1920})
    pg.goto('file://' + os.path.join(d, 'reel.html')); pg.wait_for_timeout(600)
    for i in range(N):
        pg.evaluate(f'seek({i / FPS})')
        ff.stdin.write(pg.screenshot(type='jpeg', quality=90))
ff.stdin.close(); ff.wait()
if ff.returncode == 0: os.replace(tmp, out); print('ok', out)
else: sys.exit('ffmpeg failed')
