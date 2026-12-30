// Payslip agent: pure checks over X-ray rows. Educational only, runs client-side, stores nothing.
// Each finding: {level:'ok'|'check'|'missing', title, body} in Hebrew (i18n keys).
function slipAgentCheck(rows) {
  const by = {};
  for (const r of rows || []) if (r.e && by[r.e.id] == null) by[r.e.id] = Math.abs(r.amount);
  const out = [];
  const add = (level, title, body) => out.push({ level, title, body });
  const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);
  if (by.gross && by.net) {
    const gap = pct(by.gross - by.net, by.gross);
    add(gap > 45 ? 'check' : 'ok', 'מהברוטו לנטו', 'הפער בין הברוטו לנטו הוא כ־' + gap + '% מהברוטו. אם הוא קפץ לעומת חודש רגיל, שווה לשאול את מחלקת השכר מה השתנה.');
  } else add('missing', 'מהברוטו לנטו', 'לא זיהינו גם ברוטו וגם נטו, אז אי אפשר לבדוק את הפער ביניהם.');
  if (by.gross && by.dedT && by.net && Math.abs(by.gross - by.dedT - by.net) > 2)
    add('check', 'החשבון לא נסגר', 'הברוטו פחות סך הניכויים לא שווה לנטו. ייתכן שיש שווי או ניכוי שלא זיהינו, ושווה לבדוק מול מחלקת השכר.');
  if (by.penW && by.gross) {
    const p = pct(by.penW, by.gross);
    add(p < 5.5 || p > 7.5 ? 'check' : 'ok', 'הפרשת פנסיה שלך', 'ההפרשה שלך לפנסיה היא כ־' + p + '% מהברוטו. השיעור המקובל לעובד הוא סביב 6%, אבל הוא מחושב מהשכר המבוטח, לא תמיד מכל הברוטו.');
  } else add('missing', 'הפרשת פנסיה שלך', 'לא זיהינו הפרשת פנסיה של העובד. אם אתה ותיק בעבודה, שווה לוודא שמפרישים לך.');
  if (by.penE && by.penW && by.penE < by.penW)
    add('check', 'הפרשת המעסיק לפנסיה', 'הפרשת המעסיק נמוכה מההפרשה שלך. בדרך כלל המעסיק מפריש יותר מהעובד, אז שווה לשאול למה.');
  if (by.tax && by.gross && pct(by.tax, by.gross) > 25)
    add('check', 'מס הכנסה גבוה', 'מס הכנסה הוא מעל רבע מהברוטו. בדוק שנקודות הזיכוי שלך מעודכנות ושלא חסר תיאום מס.');
  if (!by.bl && !by.health) add('missing', 'ביטוח לאומי ובריאות', 'לא זיהינו ניכוי ביטוח לאומי או מס בריאות. אם אתה שכיר, בדרך כלל הם מופיעים בתלוש.');
  return out;
}
const SLIP_AGENT_DEMO = [
  'שכר יסוד 12000', 'נסיעות 400', 'סה"כ ברוטו 12400', 'מס הכנסה 1100',
  'ביטוח לאומי 500', 'מס בריאות 620', 'פנסיה עובד 720', 'תגמולי מעסיק 780',
  'סה"כ ניכויים 2940', 'נטו לתשלום 9460',
];
// Pasted text -> X-ray segment lines: "label amount" per line.
function slipAgentLines(text) {
  return String(text || '').split(/\n+/).map((l) => l.trim()).filter(Boolean)
    .map((l) => { const m = l.match(/^(.*?)\s+(-?[\d,]+(?:\.\d+)?)$/); return m ? [{ x: 500, s: m[1] }, { x: 300, s: m[2] }] : [{ x: 500, s: l }]; });
}
