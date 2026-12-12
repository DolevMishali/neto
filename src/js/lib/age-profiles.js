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
