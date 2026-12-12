// Time-sensitive figures (tax brackets, minimum wage, ...) with sources.
/* ===== rates: every time-sensitive rule in one place, with its source and when it applies =====
   Calculators read from here. Re-check each January against the official source (see CLAUDE.md).
   ASSUME lists illustrative assumptions: they are not rules and are labelled as such in the UI. */
const RATES_V = '2026-12';
const SRC = {
  tax: 'https://www.gov.il/he/departments/israel_tax_authority',
  btl: 'https://www.btl.gov.il',
  boi: 'https://www.boi.org.il',
  kz: 'https://www.kolzchut.org.il',
};
const RATES = {
  tax: {
    v: [
      [7010, 0.1],
      [10060, 0.14],
      [19000, 0.2],
      [25100, 0.31],
      [46690, 0.35],
      [60130, 0.47],
      [Infinity, 0.5],
    ],
    t: 'מדרגות מס הכנסה על הכנסה מעבודה (לחודש)',
    src: 'רשות המסים',
    url: SRC.tax,
    eff: 'מ-1.1.2026',
    note: 'אחרי ריווח המדרגות של 2026. מעל 60,130 ₪ כולל מס יסף של 3%. לחישוב רשמי: לוח העזר של רשות המסים.',
  },
  refundYears: {
    v: 6,
    t: 'החזר מס לשכירים: כמה שנות מס אחורה אפשר לבקש',
    f: 'n',
    src: 'כל זכות',
    url: SRC.kz,
    eff: 'קבוע',
    note: 'השנה הוותיקה ביותר נסגרת ב-31 בדצמבר. ב-2026 זו שנת המס 2020.',
  },
  creditPoint: {
    v: 242,
    t: 'שווי נקודת זיכוי (לחודש)',
    f: '₪',
    src: 'רשות המסים',
    url: SRC.tax,
    eff: '2026',
  },
  minWage: {
    v: 6443.85,
    t: 'שכר מינימום, משרה מלאה (לחודש)',
    f: '₪',
    src: 'כל זכות',
    url: SRC.kz,
    eff: 'מ-1.4.2026',
  },
  blSenior: {
    v: 1838,
    t: 'קצבת אזרח ותיק בסיסית ליחיד (לחודש)',
    f: '₪',
    src: 'ביטוח לאומי',
    url: SRC.btl,
    eff: '2026',
  },
  blTest: {
    v: 10113,
    t: 'תקרת הכנסה במבחן ההכנסות לקצבת אזרח ותיק',
    f: '₪',
    src: 'ביטוח לאומי',
    url: SRC.btl,
    eff: '2026',
  },
  pensionExempt: {
    v: 0.575,
    t: 'פטור ממס על קצבת פנסיה',
    f: '%',
    src: 'רשות המסים',
    url: SRC.tax,
    eff: '2026',
  },
  pensionCap: {
    v: 9430,
    t: 'תקרת הקצבה המזכה בפטור (לחודש)',
    f: '₪',
    src: 'רשות המסים',
    url: SRC.tax,
    eff: '2026',
  },
  gemelCap: {
    v: 83641,
    t: 'תקרת הפקדה לגמל להשקעה (לשנה)',
    f: '₪',
    src: 'רשות המסים',
    url: SRC.tax,
    eff: '2026',
  },
  ltv: {
    v: [0.75, 0.7, 0.5],
    t: 'מימון מקסימלי במשכנתא: דירה יחידה, חלופית, להשקעה',
    src: 'בנק ישראל',
    url: SRC.boi,
    eff: 'דצמבר 2026',
  },
  prime: { v: 4.75, t: 'ריבית הפריים', f: '%', src: 'בנק ישראל', url: SRC.boi, eff: 'דצמבר 2026' },
  mortgageAvg: {
    v: 5.3,
    t: 'ריבית ממוצעת במשכנתא חדשה (בערך)',
    f: '%',
    src: 'בנק ישראל',
    url: SRC.boi,
    eff: 'אוקטובר 2026',
  },
};
const ASSUME = [
  ['תשואה שנתית במחשבון ריבית דריבית', 'לבחירתכם, 0% עד 10%'],
  ['תרחישי תשואה במחשבון "במה לחסוך?"', '2%, 4% ו-6% בשנה'],
  ['תרחישי תשואה במחשבון הפרישה', '2%, 3.5% ו-5% בשנה, ריאלית'],
  ['מקדמי המרה ותוחלת חיים במחשבון הפרישה', 'ערכים טיפוסיים, לא של קרן מסוימת'],
  ['התלוש בשיעורים', 'תלוש לדוגמה, השמות והמספרים להמחשה'],
];
