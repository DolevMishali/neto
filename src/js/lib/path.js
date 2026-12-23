// Age fit and the recommended path: which lessons suit the user's age, and an ordered list of topics to learn.
/* ===== age fit + recommended path =====
   A lesson may carry age: [min, max]. A lesson with no range fits everyone. With no age set (onboarding
   skipped), lessons meant only for teenagers (range ending by TEEN_MAX) leave the catalogue and the
   rest fit, so teen-only content shows only to someone who said they are young.
   Lessons for another age stay reachable (search, "show all", a direct link) but leave the
   catalogue, the recommendations and the path, so teen content shows to teens.
   The path: PATH_N topics, recommended ones first (interests, status, age profile), then the first
   topics of each category in the age profile's order; only lessons that fit the age count. */
const PATH_N = 8;
const TEEN_MAX = 18;
const fitsAge = (l, age) => !l.age || (age ? age >= l.age[0] && age <= l.age[1] : l.age[1] > TEEN_MAX);
const topicFits = (t, age) => TOPICS[t].lessons.some((l) => fitsAge(l, age));
// the lessons of a topic that count for this user: the ones that fit the age, and any other already done
const ageLs = (t, age, done) => TOPICS[t].lessons.filter((l) => fitsAge(l, age) || done[l.id] != null);
// rec: topic ids in recommended order; cats: categories in display order; done: S.done; n: how many stages
function pathFor(age, rec, cats, done, n) {
  const out = [],
    seen = new Set();
  const add = (t) => {
    if (out.length >= n || seen.has(t) || !TOPICS[t]) return;
    seen.add(t);
    const ls = TOPICS[t].lessons.filter((l) => fitsAge(l, age));
    if (ls.length) out.push({ t, ls, d: ls.filter((l) => done[l.id] != null).length });
  };
  rec.forEach(add);
  const most = Math.max(0, ...cats.map((c) => c.topics.length));
  for (let i = 0; i < most && out.length < n; i++) cats.forEach((c) => c.topics[i] && add(c.topics[i]));
  return out;
}
// the path grows by PATH_N stages each time every stage is done
function pathGrow(age, rec, cats, done) {
  let n = PATH_N,
    p = pathFor(age, rec, cats, done, n);
  while (p.length === n && p.every((s) => s.d === s.ls.length)) {
    n += PATH_N;
    p = pathFor(age, rec, cats, done, n);
  }
  return p;
}
// the next lesson on the path: the first stage not finished, its first lesson that fits and is open
// (lessons open in order inside a topic, skipping lessons for another age, as isOpen() does;
// so fall back to the topic's first lesson not done)
function pathNext(p, done, age) {
  const s = p.find((x) => x.d < x.ls.length);
  if (!s) return null;
  const all = TOPICS[s.t].lessons,
    open = (l) => all.slice(0, l.i).every((x) => done[x.id] != null || !fitsAge(x, age));
  return s.ls.find((l) => done[l.id] == null && open(l)) || all.find((l) => done[l.id] == null) || null;
}
