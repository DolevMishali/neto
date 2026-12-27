"""A small JavaScript scanner: finds the string literals and template chunks of a script.

It is not a parser. It knows just enough to tell a string from a comment, a regular expression or a
division, and to go into the ${...} parts of a template."""
import re

HEB = re.compile(r'[\u0590-\u05FF]')
# after these words a slash starts a regular expression, not a division
KW = {'return', 'typeof', 'case', 'do', 'else', 'in', 'of', 'new', 'delete', 'void', 'throw', 'instanceof', 'yield', 'await'}
REGEX_AFTER = '(,=:[!&|?{};+-*%<>~^'


def _is_word(c):
    return c.isalnum() or c in '_$'


class Tok:
    """run() fills recs with (kind, start, end, prev), in source order:
    'str'  a quoted literal, quotes included; prev = the last character of code before it
    'tpl'  a chunk of template text between backticks and ${...}, without them; prev = None
    """

    def __init__(self, src):
        self.src = src
        self.recs = []

    def run(self):
        return self._code(0, in_template=False)

    def _code(self, i, in_template):
        """Scan code from i to the end, or to the } that closes a ${...}; return the index after it."""
        src = self.src
        n = len(src)
        prev = ''  # the last significant character: 'a' for any word or number
        word = ''  # the word just before, if the last thing was a word
        depth = 0
        while i < n:
            c = src[i]
            if c in ' \t\r\n':
                i += 1
                continue
            if src.startswith('//', i):
                j = src.find('\n', i)
                i = n if j < 0 else j
                continue
            if src.startswith('/*', i):
                i = src.index('*/', i + 2) + 2
                continue
            if _is_word(c):
                j = i
                while j < n and _is_word(src[j]):
                    j += 1
                word, prev = src[i:j], 'a'
                i = j
                continue
            if c in '\'"':
                j = self._string_end(i)
                self.recs.append(('str', i, j, prev))
                i, prev = j, '"'
            elif c == '`':
                i, prev = self._template(i), '`'
            elif c == '/' and (prev == '' or prev in REGEX_AFTER or word in KW):
                i, prev = self._regex_end(i), '/'
            else:
                if c == '{':
                    depth += 1
                elif c == '}':
                    if in_template and depth == 0:
                        return i + 1
                    depth -= 1
                i, prev = i + 1, c
            word = ''
        return i

    def _string_end(self, i):
        quote = self.src[i]
        i += 1
        while self.src[i] != quote:
            i += 2 if self.src[i] == '\\' else 1
        return i + 1

    def _regex_end(self, i):
        src = self.src
        start = i
        in_class = False  # inside [...] a slash does not end the expression
        i += 1
        while src[i] != '/' or in_class:
            if src[i] == '\n':
                raise ValueError(f'jstok: a regular expression that does not end, at {start}: {src[start:start + 40]!r}')
            if src[i] == '\\':
                i += 1
            elif src[i] == '[':
                in_class = True
            elif src[i] == ']':
                in_class = False
            i += 1
        i += 1
        while i < len(src) and src[i].isalpha():  # flags
            i += 1
        return i

    def _template(self, i):
        src = self.src
        i += 1
        start = i
        while True:
            if src[i] == '\\':
                i += 2
            elif src[i] == '`':
                self.recs.append(('tpl', start, i, None))
                return i + 1
            elif src.startswith('${', i):
                self.recs.append(('tpl', start, i, None))
                i = start = self._code(i + 2, in_template=True)
            else:
                i += 1
