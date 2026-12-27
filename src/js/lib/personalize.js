// Category/tool icons, employment statuses, interests, recommendations.
/* ===== v2: icons, personalization ===== */
const SV = (d, w) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w || 2}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const CATI = {
  work: 'M4 7h16v12H4zM9 7V5h6v2',
  save: 'M4 19V9M10 19V5M16 19v-7M22 19H2',
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z',
  daily: 'M3 7h18v12H3zM3 11h18M7 15h3',
  teen: 'M12 3l2.5 5 5.5.8-4 3.9.9 5.5L12 15.6 7.1 18.2l.9-5.5-4-3.9 5.5-.8z',
  rights: 'M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z',
};
const TI = {
  scam: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM12 8v5M12 16h.01',
  slip: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5',
  refund: 'M12 3v12M7 10l5 5 5-5M5 21h14',
  mortgage: CATI.home,
  budget: 'M12 3a9 9 0 1 0 9 9h-9z',
  rights: CATI.rights,
  retire: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
  invest: CATI.save,
  gloss: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5zM4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5',
  jobq: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  compound: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  tax: 'M4 20h16M6 20v-4M10 20v-8M14 20v-11M18 20V4',
  review: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5',
};
const CHEV = `<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>`;
/** @type {any[][]} */
const STATUS = [
  [
    'emp',
    'שכיר/ה',
    'מקבל/ת תלוש כל חודש',
    'var(--work)',
    'M4 7h16v12H4zM9 7V5h6v2',
    ['payslip', 'tax', 'newjob', 'pension', 'study'],
  ],
  [
    'self',
    'עצמאי/ת',
    'עוסק פטור, מורשה או חברה',
    'var(--home)',
    'M12 2l3 6 6 1-4.5 4.5L18 20l-6-3-6 3 1.5-6.5L3 9l6-1z',
    ['selfemp', 'yearly', 'tax', 'pension', 'budget'],
  ],
  [
    'student',
    'סטודנט/ית',
    'לומד/ת, אולי עובד/ת חלקית',
    'var(--save)',
    'M2 9l10-5 10 5-10 5zM6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5',
    ['budget', 'rent1', 'bank', 'credit', 'tax', 'study'],
  ],
  [
    'pupil',
    'תלמיד/ה',
    'עבודה ראשונה, חשבון ראשון',
    'var(--daily)',
    'M4 4h12a4 4 0 0 1 4 4v12H8a4 4 0 0 1-4-4z',
    ['youth', 'pocket', 'firstcard', 'scams', 'car'],
  ],
  [
    'retired',
    'פנסיונר/ית',
    'כבר בפרישה או קרוב/ה אליה',
    'var(--rights)',
    'M12 21c5-3 8-7 8-11a8 8 0 0 0-16 0c0 4 3 8 8 11z',
    ['pension', 'kolzchut', 'scams', 'insurance'],
  ],
];
// Ages each status is offered at, first and last (approximate on purpose: school can run past 18, and some
// people, such as career soldiers, retire in their 40s). A status outside its ages is not shown and not used.
const STATUS_AGE = {
  emp: [14, 110],
  self: [18, 110],
  student: [17, 110],
  pupil: [12, 20],
  retired: [40, 110],
};
// with no age given, every status fits
const stFits = (k, age) => !age || !STATUS_AGE[k] || (age >= STATUS_AGE[k][0] && age <= STATUS_AGE[k][1]);
/** @type {any[][]} */
const INTS = [
  ['תלוש וזכויות בעבודה', 'var(--work)', ['payslip', 'newjob', 'wage']],
  ['חיסכון והשקעות', 'var(--save)', ['compound', 'gemel', 'kaspit']],
  ['שכירות', 'var(--home)', ['rent1', 'guar', 'rent2']],
  ['קניית דירה', 'var(--home)', ['buyproc', 'mortgage', 'buy']],
  ['מס הכנסה והחזרים', 'var(--work)', ['tax', 'yearly']],
  ['פנסיה', 'var(--rights)', ['pension']],
  ['תקציב חודשי', 'var(--daily)', ['budget', 'bank', 'credit']],
  ['להיזהר מהונאות', 'var(--daily)', ['scams']],
];
function recTopics() {
  const out = [];
  const add = (t) => {
    if (TOPICS[t] && !out.includes(t) && topicFits(t, S.age)) out.push(t);
  };
  (S.ints || []).forEach((i) => INTS[i] && INTS[i][2].forEach(add));
  const sts = stList();
  const M = Math.max(0, ...STATUS.map((x) => x[5].length));
  for (let i = 0; i < M; i++)
    STATUS.filter((x) => sts.includes(x[0])).forEach((x) => x[5][i] && add(x[5][i]));
  const p = ageP();
  if (p) p.topics.forEach(add);
  if (!out.length) ['payslip', 'compound', 'bank', 'rent1', 'tax'].forEach(add);
  return out;
}
// the next lesson: the next one on the path, else the first lesson not done that fits the age
function recNext() {
  return (
    pathNext(myPath(), S.done, S.age) ||
    ALL.find((l) => S.done[l.id] == null && fitsAge(l, S.age)) ||
    ALL.find((l) => S.done[l.id] == null)
  );
}
function greet() {
  const h = new Date().getHours();
  return h < 5 ? 'לילה טוב' : h < 12 ? 'בוקר טוב' : h < 17 ? 'צהריים טובים' : h < 21 ? 'ערב טוב' : 'לילה טוב';
}
// the statuses chosen that fit the age now. What was saved is kept as it is, so a pupil who grows up, or a
// choice made before the ages were checked, simply stops counting.
function stList() {
  const v = S.status;
  return (Array.isArray(v) ? v : v ? [v] : []).filter((k) => stFits(k, S.age));
}
function profLine() {
  const st = STATUS.filter((x) => stList().includes(x[0])).map((x) => x[1]);
  return [S.age ? 'גיל ' + S.age : '', ...st].filter(Boolean).join(' · ');
}
