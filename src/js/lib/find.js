// Search over topics, lessons (their full text too), glossary terms and tools, in every language.
/* ===== search =====
   Text and query go through the same fold(): no markup, no marks (Hebrew niqqud, Arabic harakat,
   accents), lower case, Hebrew final letters and Arabic letter variants made one, punctuation out.
   Every word of the query must match somewhere; a match in a title counts most, then the topic,
   the description and the lesson text. Hebrew one-letter prefixes (he, vav, bet, lamed, mem, shin, kaf) and the
   Arabic article "al" are tried off a word that does not match as typed. */
// written as escapes so the build does not take the letters for text to translate:
// Hebrew final letters to their regular form, Arabic alef maqsura to ya, ta marbuta to ha
const FOLDA = '\u05da\u05dd\u05df\u05e3\u05e5\u0649\u0629',
  FOLDB = '\u05db\u05de\u05e0\u05e4\u05e6\u064a\u0647';
function fold(s) {
  return String(s || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&[a-z]+;|&#\d+;/gi, ' ')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f\u0591-\u05c7\u0610-\u061a\u064b-\u065f\u0670\u0640]/g, '')
    .toLowerCase()
    .replace(/[\u05da\u05dd\u05df\u05e3\u05e5\u0649\u0629]/g, (c) => FOLDB[FOLDA.indexOf(c)])
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}
// the query as words, each with the forms to try
function findWords(q) {
  return fold(q)
    .split(' ')
    .filter(Boolean)
    .map((w) => {
      const v = [w];
      if (w.length > 3 && /^[\u05d4\u05d5\u05d1\u05dc\u05de\u05e9\u05db][\u05d0-\u05ea]/.test(w))
        v.push(w.slice(1));
      if (w.length > 4 && w.startsWith('\u0627\u0644')) v.push(w.slice(2));
      return v;
    });
}
// a field matches a word: score by field weight, more where a word of the field starts with it
function wordScore(f, v, w) {
  for (const x of v) {
    const i = f.indexOf(x);
    if (i < 0) continue;
    const start = i === 0 || f[i - 1] === ' ';
    return w * (start ? 3 : 2) * (x === v[0] ? 1 : 0.8);
  }
  return 0;
}
// items: [{f: [[foldedText, weight], ...], ...}]; returns matches with a score, best first
function findRank(items, q) {
  const W = findWords(q),
    phrase = fold(q);
  if (!W.length) return [];
  const out = [];
  items.forEach((it, n) => {
    let sc = 0;
    for (const v of W) {
      let best = 0;
      for (const [f, w] of it.f) best = Math.max(best, wordScore(f, v, w));
      if (!best) return;
      sc += best;
    }
    if (W.length > 1 && it.f[0][0].includes(phrase)) sc += 20;
    if (it.f[0][0] === phrase) sc += 30;
    out.push({ it, sc, n });
  });
  return out.sort((a, b) => b.sc - a.sc || a.n - b.n);
}
// the words around the first place the lesson text matches, the matching word marked
function findSnip(text, q) {
  const W = findWords(q),
    words = String(text || '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .split(/\s+/)
      .filter(Boolean);
  const i = words.findIndex((x) => {
    const f = fold(x);
    return f && W.some((v) => v.some((y) => f.includes(y)));
  });
  if (i < 0) return '';
  const a = Math.max(0, i - 5),
    b = Math.min(words.length, i + 11);
  return (
    (a ? '… ' : '') +
    words
      .slice(a, b)
      .map((x, k) => (a + k === i ? `<mark>${esc(x)}</mark>` : esc(x)))
      .join(' ') +
    (b < words.length ? ' …' : '')
  );
}
// a lesson's whole text: card titles and bodies, questions, options, explanations, examples. Left out:
// the quiz divider and the true/false options, which every lesson has
const TF = T('', 1).o;
const lessonText = (l) =>
  l.steps
    .filter((s) => !s.tag)
    .flatMap((s) => [
      s.h,
      s.b,
      s.q,
      ...(s.o && s.o[0] !== TF[0] ? s.o : []),
      s.e,
      s.ex && s.ex.h,
      s.ex && s.ex.b,
    ])
    .filter((x) => typeof x === 'string')
    .join(' ');
