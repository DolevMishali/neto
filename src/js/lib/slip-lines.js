// Payslip X-ray: what each common payslip line is. Pure data + matching, no DOM (unit-tested).
/* ===== payslip lines =====
   SLIP_LINES: one entry per kind of line an Israeli payslip may show. re matches the line's
   Hebrew label as printed on payslips (regex literals stay Hebrew in every language); name, what
   and check are shown to the user; lesson is a lesson id that explains more. Order matters: the
   first entry whose re matches wins, so the specific ones (employer side, "gross for tax",
   balances) come before the general ones. No amounts or rates that change: those live in RATES.
   slipXray() turns the text lines of a PDF page into rows: label, amount, the matching entry. */
const SLIP_KINDS = [
  ['pay', 'תשלום'],
  ['ben', 'שווי, לא כסף'],
  ['ded', 'ניכוי חובה'],
  ['sav', 'חיסכון וביטוח שלך'],
  ['oth', 'ניכוי אחר'],
  ['emp', 'המעסיק מפריש'],
  ['tot', 'סיכום'],
  ['inf', 'מידע'],
];
const SLIP_LINES = [
  // information lines first: they often share words with payments and deductions
  {
    id: 'bal',
    k: 'inf',
    re: /(יתרת?|צבירת?|ניצול|נוצל|זכאות).{0,14}(חופש|מחלה)|(חופש|מחלה).{0,14}(יתרה|צבירה|ניצול|נוצל|זכאות)/,
    name: 'יתרת ימי חופשה ומחלה',
    what: 'כמה ימי חופשה ומחלה צברת, כמה ניצלת וכמה נשארו. זה מידע, לא כסף שמשולם החודש.',
    check: 'בסיום העבודה, ימי חופשה שלא ניצלת משולמים בכסף. שווה לשמור את המספר.',
    lesson: 'payslip-8',
  },
  {
    id: 'ytd',
    k: 'inf',
    re: /מצטבר/,
    name: 'נתונים מצטברים',
    what: 'סכומים מתחילת שנת המס עד החודש הזה, כמו ברוטו ומס שנוכה עד עכשיו.',
    check: 'הם עוזרים לבדוק בסוף השנה אם מגיע לך החזר מס.',
    lesson: 'payslip-11',
  },
  {
    id: 'marg',
    k: 'inf',
    re: /מס\s*שולי|שיעור\s*(ה)?מס/,
    name: 'שיעור המס השולי',
    what: 'מדרגת המס הגבוהה ביותר שהשכר שלך מגיע אליה. רק החלק של השכר שמעליה ממוסה בשיעור הזה, לא כל השכר.',
    check: '',
    lesson: 'tax-0',
  },
  {
    id: 'gbase',
    k: 'inf',
    re: /ברוטו\s*(ל|ל-)?(מס|ב"ל|ביטוח|פנסיה|קופות|גמל|השתלמות)|שכר\s*(חייב|מבוטח|לפנסיה|קובע)|הכנסה\s*חייבת/,
    name: 'ברוטו למס או שכר מבוטח',
    what: 'הסכום שעליו מחשבים מס, ביטוח לאומי או הפרשות לפנסיה. הוא יכול להיות שונה מסך הברוטו, למשל בגלל שווי או רכיבים שלא מפרישים מהם.',
    check: 'אם השכר המבוטח לפנסיה נמוך בהרבה משכר היסוד, שווה לשאול למה.',
    lesson: 'payslip-9',
  },
  {
    id: 'coord',
    k: 'inf',
    re: /תיאום\s*מס/,
    name: 'תיאום מס',
    what: 'אישור מרשות המסים למי שיש לו יותר ממקור הכנסה אחד, כדי שלא ינכו ממנו מס גבוה מדי.',
    check: 'עובדים בשני מקומות ואין תיאום? כנראה מנכים מכם מס בשיעור גבוה בעבודה השנייה.',
    lesson: 'tax-4',
  },
  {
    id: 'points',
    k: 'inf',
    re: /נק(ודות|')?\s*זיכוי|נ"ז/,
    name: 'נקודות זיכוי',
    what: 'מספר הנקודות שמורידות לך מס, לפי טופס 101 שמילאת. כל נקודה שווה סכום קבוע בחודש.',
    check: 'סיימת תואר, נולד לך ילד, השתחררת מצבא או עלית לארץ? ייתכן שמגיעות לך נקודות נוספות.',
    lesson: 'payslip-2',
  },
  {
    id: 'days',
    k: 'inf',
    re: /ימי\s*עבודה|שעות\s*(עבודה|רגילות\s*בחודש|תקן)|היקף\s*משרה|ימים\s*בפועל|אחוז\s*משרה/,
    name: 'ימים, שעות והיקף משרה',
    what: 'כמה ימים או שעות עבדת החודש, ומה חלקיות המשרה. הרבה תשלומים מחושבים לפיהם.',
    check: 'השוו לרישום הנוכחות שלכם.',
    lesson: 'payslip-5',
  },
  {
    id: 'rate',
    k: 'inf',
    re: /ערך\s*(שעה|יום)|שכר\s*(ל)?שעה|תעריף/,
    name: 'ערך שעה או יום',
    what: 'השכר לשעה או ליום עבודה רגיל. לפיו מחשבים שעות נוספות, חופשה ומחלה.',
    check: 'בדקו שהוא לא נמוך משכר המינימום לשעה.',
    lesson: 'wage-0',
  },
  // what the employer puts in on top of the pay (shown, not taken from you)
  {
    id: 'penE',
    k: 'emp',
    re: /(פנסיה|תגמול|גמל|קצבה|ביטוח\s*מנהלים).{0,20}מעסיק|מעסיק.{0,20}(פנסיה|תגמול|גמל|קצבה)/,
    name: 'פנסיה, חלק המעסיק',
    what: 'מה שהמעסיק מפקיד בשבילך לפנסיה, בנוסף לשכר. זה לא יורד מהנטו שלך.',
    check: 'בדקו בדוח מהקרן שהסכום הזה באמת הגיע.',
    lesson: 'payslip-10',
  },
  {
    id: 'hishE',
    k: 'emp',
    re: /השתלמות.{0,20}מעסיק|מעסיק.{0,20}השתלמות/,
    name: 'השתלמות, חלק המעסיק',
    what: 'מה שהמעסיק מפקיד בשבילך לקרן ההשתלמות, בנוסף לשכר. זה לא יורד מהנטו שלך.',
    check: '',
    lesson: 'study-4',
  },
  {
    id: 'sev',
    k: 'emp',
    re: /פיצויים/,
    name: 'פיצויים',
    what: 'הפקדה של המעסיק לקרן הפנסיה, שבמקום פיצויי פיטורים או כחלק מהם. זה לא יורד מהשכר שלך.',
    check: '',
    lesson: 'leaving-3',
  },
  // your own savings and insurance, taken from the gross
  {
    id: 'penW',
    k: 'sav',
    re: /(פנסיה|תגמול|גמל|קצבה|ביטוח\s*מנהלים).{0,20}(עובד|עמית)|(עובד|עמית).{0,20}(פנסיה|תגמול|גמל|קצבה)/,
    name: 'פנסיה, חלק העובד',
    what: 'החלק שלך בהפקדה לפנסיה. הוא יורד מהנטו, אבל נשאר שלך בקרן, והמעסיק מוסיף עליו.',
    check: 'לא מופיעה הפקדה לפנסיה אחרי כמה חודשי עבודה? שווה לברר.',
    lesson: 'payslip-10',
  },
  {
    id: 'hishW',
    k: 'sav',
    re: /השתלמות.{0,20}(עובד|עמית)|(עובד|עמית).{0,20}השתלמות/,
    name: 'השתלמות, חלק העובד',
    what: 'החלק שלך בקרן ההשתלמות. אפשר למשוך את הכסף בלי מס אחרי 6 שנים, או אחרי 3 שנים למטרת לימודים.',
    check: '',
    lesson: 'study-4',
  },
  {
    id: 'akk',
    k: 'sav',
    re: /אובדן\s*כושר|אכ"ע|א\.כ\.ע/,
    name: 'ביטוח אובדן כושר עבודה',
    what: 'ביטוח שמשלם לך חלק מהשכר אם לא תוכלו לעבוד זמן ארוך בגלל מחלה או תאונה.',
    check: 'בדקו שאין לך את אותו ביטוח פעמיים, גם בתוך קרן הפנסיה.',
    lesson: 'pensionmgmt-4',
  },
  {
    id: 'pen',
    k: 'sav',
    re: /פנסיה|תגמולים|קופת\s*גמל|ביטוח\s*מנהלים/,
    name: 'הפקדה לפנסיה',
    what: 'הפקדה לפנסיה. בתלוש יש בדרך כלל שתי שורות: חלק העובד, שיורד מהשכר, וחלק המעסיק, שמשולם בנוסף לשכר.',
    check: 'בדקו בשם השורה אם זה החלק שלך או של המעסיק.',
    lesson: 'payslip-10',
  },
  {
    id: 'hish',
    k: 'sav',
    re: /השתלמות/,
    name: 'קרן השתלמות',
    what: 'חיסכון לטווח בינוני. בתלוש יש בדרך כלל חלק עובד, שיורד מהשכר, וחלק מעסיק, שמשולם בנוסף לשכר.',
    check: '',
    lesson: 'study-4',
  },
  // benefits in kind: added to the gross for tax, but no money reaches you
  {
    id: 'imp',
    k: 'ben',
    re: /זקיפ/,
    name: 'זקיפת הכנסה',
    what: 'סכום שנחשב הכנסה שלך לצורך מס, בלי שקיבלת אותו בכסף. למשל חלק מהפקדות המעסיק שמעל התקרה הפטורה.',
    check: 'הוא מגדיל את המס, ולכן הנטו קטן מעט. זה לא אומר שיש טעות.',
    lesson: 'benefits-0',
  },
  {
    id: 'car',
    k: 'ben',
    re: /שווי.{0,10}רכב|רכב.{0,10}(צמוד|שווי)/,
    name: 'שווי רכב',
    what: 'כשהמעסיק נותן רכב, החוק רואה בו הכנסה. הסכום מתווסף לברוטו לצורך מס, אבל לא נכנס לחשבון.',
    check: 'בגלל השורה הזאת המס גבוה יותר. זה צפוי כשיש רכב צמוד.',
    lesson: 'benefits-0',
  },
  {
    id: 'shovi',
    k: 'ben',
    re: /שווי/,
    name: 'שווי (הטבה שלא בכסף)',
    what: 'הטבה שקיבלת שלא בכסף, כמו טלפון, ארוחות או מתנה. היא מתווספת לברוטו לצורך מס, ולכן הניכויים גדלים, אבל היא לא נכנסת לחשבון.',
    check: '',
    lesson: 'benefits-0',
  },
  // mandatory deductions
  {
    id: 'tax',
    k: 'ded',
    re: /מס\s*הכנסה|מ"ה/,
    name: 'מס הכנסה',
    what: 'מס לפי מדרגות על ההכנסה החייבת. נקודות הזיכוי מורידות ממנו.',
    check: 'מס גבוה מהרגיל? ייתכן שלא מילאת טופס 101, שאין תיאום מס, או שיש החודש בונוס.',
    lesson: 'payslip-1',
  },
  {
    id: 'bl',
    k: 'ded',
    re: /ביטוח\s*לאומי|ב"ל|בט"ל/,
    name: 'ביטוח לאומי',
    what: 'ניכוי חובה שמממן קצבאות כמו אבטלה, לידה, נכות וזקנה. השיעור נמוך על חלק השכר עד סף מסוים, וגבוה יותר מעליו.',
    check: 'עובדים בכמה מקומות? ייתכן שכדאי לבקש תיאום דמי ביטוח.',
    lesson: 'payslip-1',
  },
  {
    id: 'health',
    k: 'ded',
    re: /(מס|ביטוח|דמי)\s*בריאות|בריאות/,
    name: 'מס בריאות',
    what: 'ניכוי חובה שמממן את סל הבריאות בקופת החולים. גם הוא נמוך על חלק השכר עד סף מסוים, וגבוה יותר מעליו.',
    check: '',
    lesson: 'payslip-1',
  },
  // other deductions
  {
    id: 'absent',
    k: 'oth',
    re: /היעדרות|העדרות|חיסור/,
    name: 'ניכוי היעדרות',
    what: 'הורדה מהשכר על ימים או שעות שלא עבדת ולא קיבלת עליהם תשלום.',
    check: 'בדקו שהימים תואמים לרישום הנוכחות, ושלא ירדו ימי חופשה או מחלה שמגיע עליהם תשלום.',
    lesson: 'payslip-12',
  },
  {
    id: 'adv',
    k: 'oth',
    re: /מקדמה|מפרעה/,
    name: 'מקדמה',
    what: 'כסף שקיבלת מראש, ועכשיו מקוזז מהשכר.',
    check: 'בדקו שהסכום תואם למה שקיבלת.',
    lesson: 'payslip-12',
  },
  {
    id: 'loan',
    k: 'oth',
    re: /הלוואה/,
    name: 'החזר הלוואה',
    what: 'תשלום חודשי על הלוואה שקיבלת מהמעסיק או דרכו.',
    check: 'שווה לדעת כמה תשלומים נשארו.',
    lesson: '',
  },
  {
    id: 'union',
    k: 'oth',
    re: /ועד|הסתדרות|דמי\s*(חבר|טיפול)|ארגון\s*עובדים/,
    name: 'ועד או ארגון עובדים',
    what: 'דמי חבר בארגון עובדים, או דמי טיפול מקצועי כשחל עליך הסכם קיבוצי.',
    check: 'לא הצטרפתם לארגון ואין הסכם קיבוצי? שווה לשאול על מה הניכוי.',
    lesson: '',
  },
  {
    id: 'garn',
    k: 'oth',
    re: /עיקול/,
    name: 'עיקול',
    what: 'כסף שהמעסיק חייב להעביר לפי צו, למשל של רשות האכיפה והגבייה, בגלל חוב.',
    check: 'לא מכירים את החוב? בררו ברשות האכיפה והגבייה.',
    lesson: '',
  },
  {
    id: 'meal',
    k: 'oth',
    re: /ארוח|חדר\s*אוכל|אוכל|כרטיס\s*(סיבוס|תן\s*ביס)|סיבוס|תן\s*ביס/,
    name: 'ארוחות',
    what: 'ההשתתפות שלך בארוחות או בכרטיס אוכל בעבודה.',
    check: 'אם השורה מופיעה בצד התשלומים או השווי, זו הטבה שנחשבת הכנסה לצורך מס.',
    lesson: 'benefits-0',
  },
  // payments
  {
    id: 'gotime',
    k: 'pay',
    re: /גלובלי/,
    name: 'שעות נוספות גלובליות',
    what: 'סכום קבוע על שעות נוספות, שמשולם בלי קשר לכמה שעות נוספות עבדת בפועל.',
    check: 'עבדתם הרבה יותר שעות נוספות ממה שהסכום מכסה? ייתכן שמגיע לכם הפרש.',
    lesson: 'newjob-4',
  },
  {
    id: 'ot',
    k: 'pay',
    re: /שעות\s*נוספות|ש"נ|נוספות/,
    name: 'שעות נוספות',
    what: 'תשלום על שעות מעבר ליום עבודה רגיל. לפי החוק השעתיים הנוספות הראשונות ביום משולמות לפחות ב-125%, והשעות שאחריהן לפחות ב-150%.',
    check: 'השוו את מספר השעות לרישום הנוכחות שלכם.',
    lesson: 'payslip-6',
  },
  {
    id: 'travel',
    k: 'pay',
    re: /נסיע/,
    name: 'דמי נסיעה',
    what: 'החזר על הוצאות ההגעה לעבודה, בדרך כלל לפי ימי העבודה. הוא חלק מהברוטו וחייב במס.',
    check: 'בדקו שהוא מחושב לפי מספר הימים שעבדתם.',
    lesson: 'newjob-5',
  },
  {
    id: 'havraa',
    k: 'pay',
    re: /הבראה/,
    name: 'דמי הבראה',
    what: 'תשלום שנתי לפי ותק, שמגיע אחרי שנת עבודה. יש מעסיקים שמשלמים אותו פעם בשנה ויש שמחלקים אותו על פני החודשים.',
    check: 'עברה שנה ולא קיבלתם הבראה? שווה לשאול.',
    lesson: 'payslip-7',
  },
  {
    id: 'sick',
    k: 'pay',
    re: /מחלה/,
    name: 'דמי מחלה',
    what: 'תשלום על ימי מחלה. לפי החוק היום הראשון לא משולם, השני והשלישי משולמים בחצי, ומהיום הרביעי במלואו, אלא אם סוכם על משהו טוב יותר.',
    check: '',
    lesson: 'payslip-8',
  },
  {
    id: 'vac',
    k: 'pay',
    re: /חופש/,
    name: 'תשלום חופשה',
    what: 'השכר על ימי החופשה שלקחת החודש. זו לא תוספת: הוא מחליף את השכר הרגיל של אותם ימים.',
    check: '',
    lesson: 'payslip-8',
  },
  {
    id: 'holiday',
    k: 'pay',
    re: /(^|\s)(דמי\s*)?חג(ים)?(\s|$)/,
    name: 'דמי חגים',
    what: 'תשלום על ימי חג שלא עבדת בהם. הוא מגיע בעיקר לעובדים בשכר שעתי או יומי, אחרי 3 חודשי עבודה.',
    check: '',
    lesson: '',
  },
  {
    id: 'army',
    k: 'pay',
    re: /מילואים/,
    name: 'תגמול מילואים',
    what: 'תשלום על ימי מילואים. המעסיק משלם אותו ומקבל את הכסף בחזרה מביטוח לאומי.',
    check: '',
    lesson: 'lifeev-1',
  },
  {
    id: 'bonus',
    k: 'pay',
    re: /בונוס|פרמי|מענק|עמלה|עמלות/,
    name: 'בונוס, פרמיה או עמלה',
    what: 'תשלום נוסף לפי ביצועים או יעדים. הוא חלק מהברוטו וחייב במס כמו שכר רגיל.',
    check: 'בחודש עם בונוס המס יכול להיות גבוה מהרגיל.',
    lesson: '',
  },
  {
    id: 'senior',
    k: 'pay',
    re: /ותק/,
    name: 'תוספת ותק',
    what: 'תוספת לפי שנות העבודה שלך, אם סוכמה בחוזה, בהסכם קיבוצי או בצו הרחבה.',
    check: '',
    lesson: '',
  },
  {
    id: 'shift',
    k: 'pay',
    re: /משמרת|משמרות|לילה|כוננות|תורנות/,
    name: 'תוספת משמרת או כוננות',
    what: 'תוספת על עבודה במשמרות, בלילה או על זמינות מחוץ לשעות העבודה.',
    check: 'בדקו שהמספר תואם למשמרות שעשיתם.',
    lesson: '',
  },
  {
    id: 'cloth',
    k: 'pay',
    re: /ביגוד/,
    name: 'ביגוד',
    what: 'תשלום לבגדי עבודה, לפי חוזה, הסכם קיבוצי או צו הרחבה. הוא חייב במס.',
    check: '',
    lesson: '',
  },
  {
    id: 'taxR',
    k: 'pay',
    re: /החזר\s*מס|זיכוי\s*מס/,
    name: 'החזר מס דרך התלוש',
    what: 'מס שנוכה ממך ביותר ומוחזר דרך התלוש, למשל אחרי עדכון של נקודות הזיכוי או תיאום מס.',
    check: '',
    lesson: 'tax-1',
  },
  {
    id: 'refund',
    k: 'pay',
    re: /החזר\s*הוצאות|אש"ל|טלפון|אינטרנט|אחזקת\s*רכב|הוצאות\s*רכב|חניה|החזר/,
    name: 'החזר הוצאות',
    what: 'החזר על הוצאות ששילמת בשביל העבודה, כמו אש"ל, טלפון או חניה.',
    check: '',
    lesson: '',
  },
  {
    id: 'base',
    k: 'pay',
    re: /שכר\s*(יסוד|בסיס|חודשי|שעתי|יומי)|משכורת|שעות\s*רגילות|שכר\s*רגיל/,
    name: 'שכר יסוד',
    what: 'השכר הקבוע שסוכם איתך, לפני תוספות. בשכר שעתי הוא מספר השעות כפול התעריף.',
    check: 'בדקו שהוא תואם לחוזה ושהוא לא נמוך משכר המינימום.',
    lesson: 'payslip-6',
  },
  {
    id: 'extra',
    k: 'pay',
    re: /תוספת|תוספות/,
    name: 'תוספת',
    what: 'תשלום נוסף על שכר היסוד, לפי החוזה או ההסכם. השם בתלוש אמור לומר על מה הוא.',
    check: 'לא ברור על מה התוספת? שווה לשאול את מחלקת השכר.',
    lesson: 'payslip-6',
  },
  // totals
  {
    id: 'dedT',
    k: 'tot',
    re: /סה"?כ\s*ניכויי?ם?|ניכויים/,
    name: 'סך הניכויים',
    what: 'כל מה שירד מהברוטו החודש: ניכויי חובה, חיסכון וניכויים אחרים.',
    check: '',
    lesson: 'payslip-13',
  },
  {
    id: 'net',
    k: 'tot',
    re: /נטו/,
    name: 'נטו לתשלום',
    what: 'הסכום שנכנס לחשבון הבנק שלך: הברוטו פחות כל הניכויים.',
    check: 'השוו לסכום שנכנס בפועל לחשבון.',
    lesson: 'payslip-13',
  },
  {
    id: 'gross',
    k: 'tot',
    re: /ברוטו|סה"?כ\s*תשלומים|סה"?כ\s*שכר/,
    name: 'סך הברוטו',
    what: 'כל התשלומים של החודש לפני ניכויים, כולל שווי אם יש.',
    check: '',
    lesson: 'payslip-0',
  },
];

// a label pdf.js gave in visual order reads backwards: Hebrew final letters then start the words
const SLIP_FIN = /[\u05da\u05dd\u05df\u05e3\u05e5]/;
function slipBackwards(s) {
  const w = String(s)
    .split(/\s+/)
    .filter((x) => /[\u05d0-\u05ea]{2}/.test(x));
  let st = 0,
    en = 0;
  for (const x of w) {
    if (SLIP_FIN.test(x[0])) st++;
    if (SLIP_FIN.test(x[x.length - 1])) en++;
  }
  return st > en;
}
const slipRev = (s) => [...String(s)].reverse().join('');

// the entry for a printed label, or null
function slipLineFind(label) {
  const t = String(label || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!/[\u05d0-\u05ea]/.test(t)) return null;
  const r = slipRev(t);
  return SLIP_LINES.find((e) => e.re.test(t) || e.re.test(r)) || null;
}

// a printed number: "9,000.00", "-50", "50-" (some payslips put the minus last); else null
function slipNum(s) {
  const m = /^(-?)([\d,]+(?:\.\d+)?)(-?)$/.exec(String(s).trim());
  if (!m || !/\d/.test(m[2])) return null;
  const n = parseFloat(m[2].replace(/,/g, ''));
  if (!isFinite(n)) return null;
  return m[1] || m[3] ? -n : n;
}

// one text line of the page ([{x, s}] from pdf.js) -> its segments, right to left: some words,
// then the numbers that follow them. Two-column payslips put a payment and a deduction on one
// line, so a word after a number starts a new segment.
function slipSegments(items) {
  const toks = [];
  for (const it of items) {
    String(it.s)
      .split(/\s+/)
      .filter(Boolean)
      .forEach((s, i) => toks.push({ x: it.x - i * 1e-3, s }));
  }
  toks.sort((a, b) => b.x - a.x);
  const segs = [];
  let cur = null;
  for (const t of toks) {
    const n = slipNum(t.s);
    if (n == null) {
      if (!cur || cur.nums.length) {
        cur = { words: [], nums: [], dec: false };
        segs.push(cur);
      }
      cur.words.push(t.s);
    } else if (cur) {
      cur.nums.push(n);
      if (/[.,]/.test(t.s)) cur.dec = true;
    }
  }
  return segs
    .filter((g) => g.nums.length && g.words.join('').replace(/[^\u05d0-\u05ea]/g, '').length >= 2)
    .map((g) => {
      let label = g.words.join(' ');
      if (slipBackwards(label)) label = slipRev(label);
      // the amount column is the leftmost one on Hebrew payslips (the last number, right to left)
      const e = slipLineFind(label);
      return { label, amount: g.nums[g.nums.length - 1], nums: g.nums, e, dec: !!g.dec };
    });
}

// all lines of a page -> X-ray rows, top to bottom as given. A row we do not know is kept only
// when its number looks like money (a decimal point or thousands comma), not an id or a date part.
function slipXray(lines) {
  return lines.flatMap((l) => slipSegments(l)).filter((r) => r.e || r.dec);
}

// search the dictionary: a label as printed (matched by re), or words of the shown name or text
function slipLineSearch(q, fold) {
  const f = fold(q);
  if (!f) return [];
  const words = f.split(' ');
  const hit = slipLineFind(q);
  const scored = SLIP_LINES.map((e) => {
    const nm = fold(e.name),
      wt = fold(e.what);
    let s = 0;
    if (hit && hit.id === e.id) s += 4;
    if (words.every((w) => nm.includes(w))) s += 3;
    else if (f.length >= 3 && words.every((w) => wt.includes(w))) s += 1;
    return /** @type {[number, typeof e]} */ ([s, e]);
  }).filter(([s]) => s > 0);
  scored.sort((a, b) => b[0] - a[0]);
  return scored.slice(0, 8).map(([, e]) => e);
}
