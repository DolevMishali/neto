// Age profiles: ordering of categories and topics by age.
/* ===== age profiles ===== */
const AGEP = [
  {
    max: 17,
    label: 'עד 17',
    cats: ['teen', 'work', 'daily', 'save', 'rights', 'home'],
    topics: ['youth', 'pocket', 'firstcard', 'bank', 'scams', 'car', 'compound', 'wage'],
    hm: 0,
    why: 'עבודה ראשונה, חשבון בנק ושמירה על הכסף',
  },
  {
    max: 24,
    label: '18 עד 24',
    cats: ['work', 'daily', 'home', 'save', 'teen', 'rights'],
    topics: [
      'payslip',
      'newjob',
      'tax',
      'rent1',
      'budget',
      'guar',
      'bank',
      'credit',
      'car',
      'scams',
      'unemp',
      'compound',
      'study',
      'yearly',
    ],
    hm: 0,
    why: 'עבודה, שכירות ראשונה וחשבון בנק',
  },
  {
    max: 34,
    label: '25 עד 34',
    cats: ['home', 'save', 'work', 'daily', 'rights', 'teen'],
    topics: [
      'buyproc',
      'mortgage',
      'budget',
      'compound',
      'gemel',
      'tax',
      'study',
      'pension',
      'negotiate',
      'rent1',
      'insurance',
      'lifeev',
    ],
    hm: 1,
    why: 'דירה ראשונה, חיסכון והשקעות',
  },
  {
    max: 49,
    label: '35 עד 49',
    cats: ['save', 'home', 'work', 'daily', 'rights', 'teen'],
    topics: [
      'mortgage',
      'buy',
      'newbuild',
      'gemel',
      'kaspit',
      'compound',
      'pension',
      'insurance',
      'selfemp',
      'permits',
    ],
    hm: 1,
    why: 'רכישת דירה, השקעות וחיסכון לטווח ארוך',
  },
  {
    max: 64,
    label: '50 עד 64',
    cats: ['work', 'save', 'daily', 'home', 'rights', 'teen'],
    topics: ['pension', 'gemel', 'kaspit', 'insurance', 'leaving', 'lifeev', 'yearly', 'scams'],
    hm: 1,
    why: 'פנסיה ותכנון היציאה לגמלאות',
  },
  {
    max: 200,
    label: '65 ומעלה',
    cats: ['rights', 'work', 'daily', 'save', 'home', 'teen'],
    topics: ['pension', 'kolzchut', 'scams', 'insurance', 'bank', 'kaspit'],
    hm: 1,
    why: 'פנסיה, זכויות והגנה מהונאות',
  },
];
const ageP = () => (S.age ? AGEP.find((p) => S.age <= p.max) : null);
// The age is entered once, with the day it was entered (S.ageAt, YYYY-MM-DD). It grows by the whole years
// since then: age 17 entered on 2026-12-21 is 18 from 2027-12-21. Returns the age and the day it applies from.
// An age with no day (saved before ageAt existed) counts as entered today. No age: nothing changes.
function ageRoll(age, at, today) {
  if (!age) return { age, at };
  if (!at) return { age, at: today };
  const md = at.slice(5),
    n = +today.slice(0, 4) - +at.slice(0, 4) - (today.slice(5) < md ? 1 : 0);
  if (n <= 0) return { age, at };
  return { age: Math.min(110, age + n), at: +at.slice(0, 4) + n + '-' + md };
}
function catsOrdered() {
  const p = ageP();
  if (!p) return CATS;
  return p.cats.map((id) => CATS.find((c) => c.id === id)).filter(Boolean);
}
function sortByAge(list) {
  const p = ageP();
  if (!p) return list;
  const r = (t) => {
    const i = p.topics.indexOf(t);
    return i < 0 ? 99 : i;
  };
  return [...list].sort((a, b) => r(a) - r(b));
}
