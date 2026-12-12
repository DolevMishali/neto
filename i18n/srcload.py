"""Read src/index.html as one self-contained page: local stylesheets and scripts inlined.

src/index.html links its CSS (<link rel="stylesheet" href="styles.css">) and lists the app's
script files in load order (<script src="js/..."></script>). The build needs one page, so:
  - each local stylesheet link becomes a <style> block with the file's content;
  - the run of local script tags becomes ONE <script> whose body is the files concatenated
    inside a block { ... }. The files share that one scope: a top-level const in one file
    is visible in the files after it, and function declarations are visible everywhere.
Remote links (fonts.googleapis.com) are left alone.

mobile/scripts/srcload.mjs mirrors this for the mobile content sync; keep the two in step."""
import os
import re

CSS = re.compile(r'<link rel="stylesheet" href="([\w./-]+\.css)">')
JS_RUN = re.compile(r'(?:<script src="([\w./-]+\.js)"></script>\n?)+')
JS_ONE = re.compile(r'<script src="([\w./-]+\.js)"></script>')


def _read(path):
    with open(path, encoding='utf-8') as f:
        text = f.read().replace('\r\n', '\n')
    return text if text.endswith('\n') else text + '\n'


def script_files(root):
    """The app's script files in load order, as listed in src/index.html."""
    html = _read(os.path.join(root, 'src', 'index.html'))
    return JS_ONE.findall(html)


def load(root):
    src = os.path.join(root, 'src')
    html = _read(os.path.join(src, 'index.html'))
    html = CSS.sub(lambda m: '<style>\n' + _read(os.path.join(src, m.group(1))) + '</style>', html)

    def inline_scripts(m):
        body = ''.join(_read(os.path.join(src, f)) for f in JS_ONE.findall(m.group(0)))
        return '<script>\n{\n' + body + '}\n</script>\n'

    html, n = JS_RUN.subn(inline_scripts, html)
    if n != 1:
        raise SystemExit(f'srcload: expected one run of <script src> tags in src/index.html, found {n}')
    return html
