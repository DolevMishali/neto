// Learning categories (banknote colours) and the topics in each.
const CATS = [
  {
    id: 'work',
    name: 'עבודה',
    sub: 'תלוש, עבודה חדשה, פנסיה, זכויות ועוד',
    c: 'var(--work)',
    topics: [
      'payslip',
      'tax',
      'newjob',
      'pension',
      'study',
      'wage',
      'leaving',
      'unemp',
      'selfemp',
      'yearly',
      'negotiate',
      'lifeev',
    ],
  },
  {
    id: 'save',
    name: 'חיסכון והשקעות',
    sub: 'ריבית דריבית, גמל להשקעה, קרן כספית, ומחשבון',
    c: 'var(--save)',
    topics: ['compound', 'gemel', 'kaspit'],
    tool: 'invest',
  },
  {
    id: 'home',
    name: 'דיור',
    sub: 'שכירות, קנייה, משכנתא והיתרים',
    c: 'var(--home)',
    groups: [
      ['אני שוכר', ['rent1', 'guar', 'rent2']],
      ['אני קונה', ['buyproc', 'mortgage', 'buy', 'newbuild', 'permits']],
    ],
  },
  {
    id: 'daily',
    name: 'כסף ביומיום',
    sub: 'עו"ש, אשראי, הונאות וביטוחים',
    c: 'var(--daily)',
    topics: ['budget', 'bank', 'credit', 'scams', 'insurance'],
  },
  {
    id: 'teen',
    name: 'נוער וכסף',
    sub: 'עבודה ראשונה, חשבון ראשון, כרטיס ורכב',
    c: 'var(--teen)',
    topics: ['youth', 'pocket', 'firstcard', 'car'],
  },
  {
    id: 'rights',
    name: 'זכויות',
    sub: 'מה מגיע לי ואיך מוצאים את זה',
    c: 'var(--rights)',
    topics: ['kolzchut'],
  },
];
CATS.forEach((c) => {
  if (c.groups) c.topics = c.groups.flatMap((g) => g[1]);
});

// Topic content: filled by content/topics/*.js, one file per category.
const TOPICS = {};
