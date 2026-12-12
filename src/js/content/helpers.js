// Content helpers: lesson step builders C/Q/T/X/QUIZ and Kol Zchut link builders.
const KZ = (s) => 'https://www.kolzchut.org.il/he/Special:Search?search=' + encodeURIComponent(s);
const C = (h, b, x) => ({ t: 'c', h, b, x });
const Q = (q, o, a, e) => ({ t: 'q', q, o, a, e });
const T = (q, a, e) => ({ t: 'q', q, o: ['נכון', 'לא נכון'], a: a ? 0 : 1, e });
const R = (o) => ((o.r = 1), o);
const QUIZ = (n) => ({
  t: 'c',
  tag: 'תרגול',
  h: 'עכשיו נבדוק',
  b: `<p>${n} שאלות קצרות על מה שלמדת. טעית? השאלה תחזור בסוף.</p>`,
});
const KZP = (p) => 'https://www.kolzchut.org.il/he/' + encodeURIComponent(p.replace(/ /g, '_'));
const X = (c, h, b) => ((c.ex = { h, b }), c);
