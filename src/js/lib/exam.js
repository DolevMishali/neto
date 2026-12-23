// End-of-unit tests: how many questions, which ones, and the score. Pure functions, no DOM.
/* ===== unit tests (exams) =====
   Shared by the regular app (one test per topic, lesson/exam.js) and class mode (one test per class unit).
   A test draws its questions from every lesson of the unit. On a retake it takes questions that were
   not in the last test first, so the questions change whenever the unit has enough of them. */
const EXAM_PASS = 70; // pass mark, in percent
// questions in a topic test: about half the topic's questions, at least 5 and at most 10,
// so a retake can mostly bring other questions; a topic with fewer than 5 questions uses them all
const examSize = (total) => (total < 5 ? total : Math.min(10, Math.max(5, Math.floor(total / 2))));
// the question steps of some lessons, each tagged with its key (lesson id:step) and its lesson id
const examPool = (lessons) =>
  lessons.flatMap((l) =>
    l.steps.map((s, i) => (s.t === 'q' ? { ...s, _k: l.id + ':' + i, _lid: l.id } : null)).filter(Boolean),
  );
// n questions from the pool: ones not asked last time (prev = their keys) first, each group shuffled.
// Most true/false statements in the lessons are false, so "false" and "true" are kept within one of each
// other as long as the pool has other questions to use.
function examPick(pool, prev, n, rnd = Math.random) {
  const was = new Set(prev || []),
    tf = [0, 0]; // true/false questions taken so far: [true, false]
  let left = n;
  const take = (group) => {
    const g = mix(group, rnd),
      got = [];
    for (; left > 0 && g.length; left--) {
      const i = g.findIndex((s) => !isTF(s) || tf[s.a] <= tf[1 - s.a]),
        [s] = g.splice(Math.max(0, i), 1);
      if (isTF(s)) tf[s.a]++;
      got.push(s);
    }
    return mix(got, rnd); // taken in turns above; asked in any order
  };
  return [...take(pool.filter((s) => !was.has(s._k))), ...take(pool.filter((s) => was.has(s._k)))];
}
// score of a finished test: qs = the questions asked, wrong = questions answered wrong the first time
function examScore(qs, wrong) {
  const ok = qs.filter((s) => !wrong.has(s.q)).length,
    score = qs.length ? Math.round((100 * ok) / qs.length) : 0;
  return {
    ok,
    n: qs.length,
    score,
    pass: score >= EXAM_PASS,
    weak: [...new Set(qs.filter((s) => wrong.has(s.q)).map((s) => s._lid))],
  };
}
// a test's record after one more try: best and last score, tries, the questions asked, lessons to go over
function examRecord(old, qs, r, date) {
  const t = old || { best: 0, tries: 0 };
  return {
    best: Math.max(t.best || 0, r.score),
    last: r.score,
    tries: (t.tries || 0) + 1,
    prev: qs.map((s) => s._k),
    weak: r.weak,
    ...(date ? { pass: t.pass || (r.pass ? date : null) } : {}),
  };
}
