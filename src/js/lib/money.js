// "My money on the table": yes/no questions -> what is worth checking, by when, and how.
// Pure and deterministic (no DOM, no amounts): unit-tested in tests/unit/money.test.mjs.
// Wording stays at "worth checking": eligibility is decided by the official body, not by us.

// [id, question] — answered yes/no; the answers are the ids marked yes
const MQ = [
  ['partyear', 'בשנים האחרונות עבדתי רק חלק מהשנה (למשל אחרי צבא, לימודים או בין עבודות)'],
  ['twojobs', 'עבדתי בשתי עבודות או יותר באותה שנה'],
  ['jobless', 'פוטרתי, או שהייתי בלי עבודה תקופה'],
  ['lowpay', 'עבדתי בשכר נמוך'],
  ['degree', 'סיימתי תואר אקדמי או לימודי מקצוע'],
  ['army', 'השתחררתי מצה"ל או משירות לאומי בשנים האחרונות'],
  ['reserve', 'שירתתי במילואים'],
  ['kids', 'יש לי ילדים מתחת לגיל 18'],
  ['donate', 'תרמתי לעמותה מוכרת, או הפקדתי לפנסיה באופן עצמאי'],
  ['oldfunds', 'עבדתי בכמה מקומות, ואולי נשארו לי קופות פנסיה או גמל ישנות'],
];

// each rule: which answers make it worth checking, how to check it, and its Kol Zchut link
// (KZ(...) right at the query, so the build keeps the Hebrew search term in English mode too)
const MONEY_RULES = [
  {
    id: 'refund',
    when: ['partyear', 'twojobs', 'jobless', 'degree', 'army', 'reserve', 'kids', 'donate'],
    title: 'בדיקת החזר מס',
    why: 'יש סימנים שייתכן ששילמת יותר מס ממה שצריך באחת השנים שעוד אפשר לבקש עליהן.',
    how: [
      'אוספים טופס 106 מכל מעסיק, לכל שנה שבודקים',
      'מגישים בקשה להחזר מס באזור האישי באתר רשות המסים. זה בחינם, ואין צורך ביועץ',
    ],
    kz: KZ('החזר מס הכנסה לשכירים'),
    tool: 'refund',
    topic: 'tax',
    deadline: true,
  },
  {
    id: 'credit',
    when: ['degree', 'army', 'kids', 'reserve'],
    title: 'נקודות זיכוי שאולי לא קיבלת',
    why: 'תואר, שחרור מצה"ל, ילדים ומילואים יכולים לזכות בנקודות זיכוי, שמורידות את המס בכל חודש.',
    how: [
      'בודקים בתלוש כמה נקודות זיכוי רשומות לך',
      'אם חסר משהו, מעדכנים את המעסיק בטופס 101 ומצרפים אישור',
      'על שנים שעברו: דרך בקשה להחזר מס',
    ],
    kz: KZ('נקודות זיכוי'),
    tool: 'slip',
    topic: 'tax',
  },
  {
    id: 'coord',
    when: ['twojobs'],
    title: 'תיאום מס בין המעסיקים',
    why: 'בלי תיאום מס, כל מעסיק מנכה מס כאילו הוא היחיד. לפעמים מנכים יותר מדי, ולפעמים פחות מדי ומתברר חוב בסוף השנה.',
    how: ['מבקשים תיאום מס באזור האישי באתר רשות המסים', 'מעבירים את האישור לכל המעסיקים'],
    kz: KZ('תיאום מס'),
    topic: 'tax',
  },
  {
    id: 'unemp',
    when: ['jobless'],
    title: 'דמי אבטלה',
    why: 'מי שפוטר או סיים לעבוד יכול להיות זכאי לדמי אבטלה מביטוח לאומי, לפי תקופת העבודה שלו.',
    how: ['נרשמים בשירות התעסוקה', 'מגישים תביעה לביטוח לאומי'],
    kz: KZ('דמי אבטלה'),
    topic: 'unemp',
  },
  {
    id: 'grant',
    when: ['lowpay'],
    title: 'מענק עבודה (מס הכנסה שלילי)',
    why: 'עובדים בשכר נמוך יכולים לקבל מענק שנתי מרשות המסים, לפי תנאים. הוא לא מגיע לבד: צריך להגיש תביעה.',
    how: ['בודקים את תנאי הזכאות בכל זכות', 'מגישים תביעה באתר רשות המסים'],
    kz: KZ('מענק עבודה'),
  },
  {
    id: 'army',
    when: ['army'],
    title: 'מענק שחרור ופיקדון',
    why: 'חיילים משוחררים זכאים למענק שחרור ולפיקדון, שאפשר לממש למטרות כמו לימודים או דיור.',
    how: ['בודקים את התנאים ואת היתרה בכל זכות ובאתר הרשמי לחיילים משוחררים'],
    kz: KZ('מענק שחרור לחיילים משוחררים'),
  },
  {
    id: 'kidsave',
    when: ['kids'],
    title: 'חיסכון לכל ילד',
    why: 'המדינה מפקידה לכל ילד חיסכון חודשי. כדאי לוודא שבחרתם קופה ומסלול, ולבדוק אם להוסיף הפקדה של ההורים.',
    how: ['בודקים באתר ביטוח לאומי איפה החיסכון של כל ילד', 'בוחרים קופה ומסלול השקעה'],
    kz: KZ('חיסכון לכל ילד'),
  },
  {
    id: 'funds',
    when: ['oldfunds'],
    title: 'כסף בקופות ישנות',
    why: 'קופות שהפסקת להפקיד אליהן ממשיכות לגבות דמי ניהול, ולפעמים פשוט שוכחים מהן.',
    how: [
      'בודקים באתר הר הכסף של משרד האוצר אילו קופות רשומות על שמך',
      'אפשר לאחד קופות כדי לחסוך בדמי ניהול',
      'נכנסים לאתר בהקלדה ישירה, אף פעם לא דרך קישור שהגיע בהודעה',
    ],
    kz: KZ('הר הכסף'),
    topic: 'pension',
  },
];

// The opportunities for a set of yes-answers (ids), most urgent first.
// Each: the rule, the answers that matched it, and for the refund the open years and deadline.
function moneyOpps(answers, now) {
  const yes = new Set(answers),
    W = refundWindow(now);
  return MONEY_RULES.map((r, order) => ({ r, order, hits: r.when.filter((q) => yes.has(q)) }))
    .filter((o) => o.hits.length)
    .map((o) => ({
      ...o.r,
      hits: o.hits,
      order: o.order,
      ...(o.r.deadline
        ? { years: W.years, soon: W.soon, oldest: W.oldest, lastDay: W.lastDay, daysLeft: W.daysLeft }
        : {}),
    }))
    .sort(
      (a, b) => (b.soon ? 1 : 0) - (a.soon ? 1 : 0) || b.hits.length - a.hits.length || a.order - b.order,
    );
}
