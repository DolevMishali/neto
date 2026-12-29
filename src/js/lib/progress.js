// Levels, daily goal, achievements.
/* ===== progress: levels, daily goal, achievements (all derived from S; no randomness) ===== */
const lvAt = (n) => 5 * n * (n - 1); // XP needed to reach level n: 0, 10, 30, 60, 100, 150 ...
function level(xp = S.xp) {
  let n = 1;
  while (lvAt(n + 1) <= xp) n++;
  const a = lvAt(n),
    b = lvAt(n + 1);
  return { n, into: xp - a, need: b - a, pct: Math.round((100 * (xp - a)) / (b - a)) };
}
// "reset progress": everything learned or filled in goes; language, theme, profile, saved reels and class mode stay
function resetProgress() {
  Object.assign(S, { done: {}, xp: 0, streak: 0, last: '', days: [], miss: {}, mdue: {}, ach: {}, ut: {} });
  Object.assign(S, { rw: {}, rf: [], ev: [], mq: [], mt: {}, rg: {} });
  delete S.bud;
  delete S.gm;
}
const doneN = () => ALL.filter((l) => S.done[l.id] != null).length;
// all the lessons for this user: the ones that fit the age, and any other already done
const myN = () => ORDER.reduce((a, t) => a + ageLs(t, S.age, S.done).length, 0);
// every lesson for this user in the topic is done (a topic with nothing for this age never counts)
const topicFull = (t) => topicFits(t, S.age) && topicDone(t) === ageLs(t, S.age, S.done).length;
const goalDone = () => (S.days || []).includes(day()); // daily goal: one finished lesson today
/** @type {any[][]} */
const ACH = [
  ['first', 'צעד ראשון', 'סיימת שיעור ראשון', () => doneN() >= 1],
  ['perfect', 'בלי טעויות', 'שיעור עם דיוק של 100%', () => ALL.some((l) => S.done[l.id] >= 100)],
  ['topic', 'נושא שלם', 'כל השיעורים בנושא אחד', () => ORDER.some(topicFull)],
  ['five', 'חמישה שיעורים', '5 שיעורים הושלמו', () => doneN() >= 5],
  ['streak3', 'שלושה ימים ברצף', 'ללמוד 3 ימים רצופים', () => S.streak >= 3],
  ['review', 'תיקון טעויות', 'לסיים חזרה על טעויות', () => false], // granted when a review session ends
  ['reel', 'עד הסוף', 'לצפות ברילס עד הסוף', () => Object.keys(S.rw || {}).some((k) => !k.endsWith('q'))],
  [
    'cat',
    'קטגוריה שלמה',
    'כל השיעורים בקטגוריה אחת',
    () =>
      CATS.some((c) => {
        const ts = c.topics.filter((t) => topicFits(t, S.age));
        return ts.length > 0 && ts.every(topicFull);
      }),
  ],
  ['streak7', 'שבוע ברצף', 'ללמוד 7 ימים רצופים', () => S.streak >= 7],
  ['half', 'חצי מהדרך', 'חצי מכל השיעורים', () => doneN() >= Math.ceil(myN() / 2)],
  ['all', 'כל השיעורים', 'לסיים את כל השיעורים', () => doneN() >= myN()],
];
// records newly earned achievements (with the date) and returns them; grant = an id earned by an event
function checkAch(grant) {
  S.ach = S.ach || {};
  const t = day(),
    fresh = [];
  ACH.forEach((a) => {
    if (!S.ach[a[0]] && (a[0] === grant || a[3]())) {
      S.ach[a[0]] = t;
      fresh.push(a);
    }
  });
  return fresh;
}
