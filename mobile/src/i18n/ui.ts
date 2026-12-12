import type { Lang } from '@/lib/content';

/**
 * UI strings for the migrated screens. Hebrew is copied from src/index.html; English reuses
 * ../i18n/dict.json wherever the web app already has the string (including strings that only
 * exist there inside markup chunks).
 */
const UI = {
  appName: ['נטו', 'Neto'],
  greetNight: ['לילה טוב', 'Good night'],
  greetMorning: ['בוקר טוב', 'Good morning'],
  greetNoon: ['צהריים טובים', 'Good afternoon'],
  greetEvening: ['ערב טוב', 'Good evening'],
  homeTitle: ['מה לומדים היום?', 'What are we learning today?'],
  day: ['יום', 'day'],
  days: ['ימים', 'days'],
  streakA11y: ['ימי רצף', 'Day streak'],
  nextLesson: ['השיעור הבא שלך', 'Your next lesson'],
  continueWhere: ['להמשיך מאיפה שעצרת', 'Pick up where you left off'],
  replayPill: ['לחזור על השיעור', 'Review the lesson'],
  lessonOf: ['שיעור {a} מתוך {b}', 'Lesson {a} of {b}'],
  start: ['בוא נתחיל', "Let's start"],
  cont: ['המשך', 'Continue'],
  replay: ['חזרה על השיעור', 'Review lesson'],
  minShort: ["{n} דק'", '{n} min'],
  minutes: ['{n} דקות', '{n} minutes'],
  recommended: ['מומלץ בשבילך', 'Recommended for you'],
  recommendedAge: ['מומלץ לגיל {n}', 'Recommended for age {n}'],
  lessonsN: ['{n} שיעורים', '{n} lessons'],
  lessonsOne: ['שיעור אחד', '1 lesson'],
  migrationNote: [
    'בגרסת האפליקציה הזו אפשר כבר ללמוד את שלושת השיעורים בנושא "תלוש משכורת". שאר הנושאים מוצגים כדי שתראו מה מחכה, ויעברו לכאן בהדרגה.',
    'In this app version you can already take the three "Payslip" lessons. The other topics are listed so you can see what is coming; they will move here step by step.',
  ],
  webNextNote: ['לפי הבחירות שלך, השיעור הבא הוא "{name}". הוא עוד לא עבר לאפליקציה.', 'Based on your choices, your next lesson is "{name}". It has not moved to the app yet.'],
  disclaimer: ['מידע כללי לצורכי לימוד, נכון לדצמבר 2026. זה לא ייעוץ פיננסי, פנסיוני או משפטי.', 'General information for learning, current to December 2026. This is not financial, pension or legal advice.'],
  settingsLang: ['English', 'עברית'],
  settingsLangA11y: ['Switch to English', 'החלפה לעברית'],
  themeToLight: ['מצב בהיר', 'Light mode'],
  themeToDark: ['מצב כהה', 'Dark mode'],
  storageWarn: ['לא הצלחנו לשמור את ההתקדמות במכשיר. מה שתעשו עכשיו עלול להיעלם כשהאפליקציה תיסגר.', "We couldn't save your progress on this device. What you do now may be lost when the app closes."],
  storageRecovered: ['לא הצלחנו לקרוא את ההתקדמות השמורה, אז התחלנו מחדש. המידע הישן נשמר בצד ולא נמחק.', "We couldn't read your saved progress, so we started fresh. The old data was set aside, not deleted."],
  // onboarding
  welcome: ['ברוכים הבאים לנטו', 'Welcome to Neto'],
  obAgeH: ['בן או בת כמה את/ה?', 'How old are you?'],
  obAgeP: ['ככה נדע מה הכי רלוונטי בשבילך עכשיו.', "So we know what's most relevant for you right now."],
  obAgeLabel: ['גיל', 'Age'],
  obAgePh: ['למשל 24', 'e.g. 24'],
  obAgeErr: ['צריך גיל בין 12 ל-110', 'Please enter an age between 12 and 110'],
  obStH: ['מה המצב שלך היום?', "What's your situation today?"],
  obStP: ['אפשר לבחור כמה, למשל סטודנט/ית שגם עובד/ת כשכיר/ה.', 'You can pick several, e.g. a student who also works as an employee.'],
  obStGroup: ['מצב תעסוקתי', 'Employment status'],
  obIntH: ['מה הכי מעניין אותך עכשיו?', 'What interests you most right now?'],
  obIntP: ['אפשר לבחור כמה. נתחיל משם.', "Pick as many as you like. We'll start there."],
  obProgress: ['שלב {a} מתוך 3 בהיכרות', 'Step {a} of 3'],
  obBack: ['חזרה לשלב הקודם', 'Back to the previous step'],
  obGo: ["בואו נתחיל", "Let's start"],
  skip: ['דלג', 'Skip'],
  skipAll: ['דלג, אראה את הכול', 'Skip, show me everything'],
  age17: ['עד 17', 'Up to 17'],
  // topic
  back: ['חזרה', 'Back'],
  done: ['הושלם', 'Completed'],
  notMigrated: ['עוד לא באפליקציה', 'Not in the app yet'],
  lessonN: ['שיעור {n}', 'Lesson {n}'],
  // lesson
  closeLesson: ['סגירת השיעור', 'Close lesson'],
  lessonProgress: ['התקדמות בשיעור', 'Lesson progress'],
  gotIt: ['הבנתי', 'Got it'],
  check: ['בדיקה', 'Check'],
  next: ['הבא', 'Next'],
  toQuestions: ['לשאלות', 'To the questions'],
  prev: ['הקודם', 'Previous'],
  play: ['נגן', 'Play'],
  pause: ['עצור', 'Pause'],
  stopOf: ['{a} מתוך {b}', '{a} of {b}'],
  question: ['שאלה', 'Question'],
  retry: ['עוד ניסיון', 'Another try'],
  correct: ['נכון!', 'Correct!'],
  notQuite: ['לא בדיוק', 'Not quite'],
  peek: ['הצצה בתלוש', 'Peek at the payslip'],
  example: ['דוגמה להרחבה', 'See an example'],
  lessonDone: ['השיעור הושלם', 'Lesson complete'],
  points: ['נקודות', 'Points'],
  accuracy: ['דיוק', 'Accuracy'],
  finish: ['סיום', 'Finish'],
  nextUp: ['הבא בתור: {name}', 'Up next: {name}'],
  toNextLesson: ['לשיעור הבא', 'Next lesson'],
  tourHint: ['אפשר גם ללחוץ על אזור בתלוש', 'You can also tap an area of the payslip'],
  // learn / catalogue
  learn: ['ללמוד', 'Learn'],
  learnAll: ['הכול', 'All'],
  searchLabel: ['חיפוש שיעור או נושא', 'Search for a lesson or topic'],
  searchPh: ['שיעור או נושא. למשל: 101', 'A lesson or topic, e.g. 101'],
  searchClear: ['ניקוי החיפוש', 'Clear search'],
  searchCount: ['נמצאו {n} תוצאות', '{n} results'],
  searchOne: ['נמצאה תוצאה אחת', '1 result'],
  searchEmpty: ['לא נמצא שיעור או נושא בשם "{q}".', 'No lesson or topic matches "{q}".'],
  kindTopic: ['נושא', 'Topic'],
  kindLesson: ['שיעור', 'Lesson'],
  availableNow: ['זמין עכשיו באפליקציה', 'Available in the app now'],
  comingSoon: ['בקרוב באפליקציה', 'Coming to the app'],
  comingSoonCount: ['{t} נושאים, {l} שיעורים', '{t} topics, {l} lessons'],
  comingSoonHint: ['התוכן הזה קיים באתר נטו ויעבור לאפליקציה בהדרגה.', 'This content is on the Neto website and will move to the app step by step.'],
  topicProgress: ['{a} מתוך {b} הושלמו', '{a} of {b} completed'],
  // lesson statuses (text, not just colour)
  stDone: ['הושלם', 'Completed'],
  stAvailable: ['זמין', 'Available'],
  stNeedsPrev: ['נדרש שיעור קודם', 'Finish the previous lesson first'],
  stSoon: ['בקרוב', 'Coming soon'],
  deepen: ['להעמיק: מה מגיע לי לפי כל זכות', 'Go deeper: your rights on Kol Zchut'],
  opensBrowser: ['נפתח בדפדפן', 'opens in the browser'],
  // topic complete
  topicComplete: ['השלמת את כל השיעורים בנושא', 'You finished every lesson in this topic'],
  topicSummary: ['{name}: {a}/{b} · דיוק ממוצע {acc}%', '{name}: {a}/{b} · average accuracy {acc}%'],
  toTopic: ['לנושא: {name}', 'Go to topic: {name}'],
  allAvailableDone: ['השלמת את כל השיעורים שזמינים באפליקציה', 'You finished every lesson available in the app'],
  notFound: ['לא מצאנו את המסך הזה', "We couldn't find this screen"],
  goHome: ['לבית', 'Go home'],
} as const satisfies Record<string, readonly [string, string]>;

export type UIKey = keyof typeof UI;

export function t(lang: Lang, key: UIKey, vars?: Record<string, string | number>): string {
  let s: string = UI[key][lang === 'en' ? 1 : 0];
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

export function greeting(lang: Lang, h = new Date().getHours()): string {
  return t(lang, h < 5 ? 'greetNight' : h < 12 ? 'greetMorning' : h < 17 ? 'greetNoon' : h < 21 ? 'greetEvening' : 'greetNight');
}

export const lessonsLabel = (lang: Lang, n: number) => (n === 1 ? t(lang, 'lessonsOne') : t(lang, 'lessonsN', { n }));
