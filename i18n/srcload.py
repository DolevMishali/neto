"""Read src/index.html with its local stylesheets inlined.

src/index.html links local CSS (e.g. <link rel="stylesheet" href="styles.css">) so it can be
opened directly in a browser during development. The build needs one self-contained page,
so each such link is replaced by a <style> block with the file's content.
Remote links (fonts.googleapis.com) are left alone."""
import os
import re

LINK = re.compile(r'<link rel="stylesheet" href="([\w./-]+\.css)">')


def load(root):
    src = os.path.join(root, 'src')
    s = open(os.path.join(src, 'index.html'), encoding='utf-8').read()

    def inline(m):
        css = open(os.path.join(src, m.group(1)), encoding='utf-8').read()
        if not css.endswith('\n'):
            css += '\n'
        return '<style>\n' + css + '</style>'

    return LINK.sub(inline, s)
