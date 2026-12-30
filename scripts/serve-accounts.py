"""Serve dist-accounts/ on this computer only, with its security headers: http://localhost:8787"""
import functools
import http.server
import pathlib

DIST = pathlib.Path(__file__).resolve().parents[1] / 'dist-accounts'


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        for line in (DIST / '_headers').read_text(encoding='utf-8').splitlines()[1:]:
            self.send_header(*line.strip().split(': ', 1))
        super().end_headers()


http.server.ThreadingHTTPServer(('127.0.0.1', 8787), functools.partial(Handler, directory=str(DIST))).serve_forever()
