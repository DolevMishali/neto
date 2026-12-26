// Scam-message check: deterministic warning signs in a pasted SMS / message. Pure (no DOM),
// unit-tested in tests/unit/scam.test.mjs. Patterns are regex literals on purpose: the i18n build
// leaves them alone, so Hebrew messages are checked the same way in English mode.
// Finding no sign never means a message is safe; the UI says so every time.

/** @type {any[][]} */
const SCAM_SIGNS = [
  // [id, test(text, links)]
  ['link', (t, links) => links.length > 0],
  [
    'short',
    (t, links) =>
      links.some((d) =>
        /^(bit\.ly|tinyurl\.com|cutt\.ly|t\.ly|rb\.gy|ow\.ly|is\.gd|s\.id|did\.li|tiny\.cc)$/.test(d),
      ),
  ],
  [
    'urgent',
    (t) =>
      /מיידי|דחוף|היום בלבד|תוך \d+ שעות|ייחסם|יחסם|ייסגר|יושעה|הושעה|פג תוקף|הזדמנות אחרונה|urgent|immediately|suspended/i.test(
        t,
      ),
  ],
  [
    'personal',
    (t) =>
      /(שלח|שלחו|הזן|הזינו|מלא|מלאו|עדכן|עדכנו|אמת|אמתו|לאמת|לעדכן|להזין|הקלד|הקלידו|verify|enter|update|confirm)[^.\n]{0,40}(תעודת זהות|ת["״]ז|סיסמ|קוד אימות|קוד חד[- ]פעמי|פרטי (ה)?כרטיס|מספר (ה)?כרטיס|cvv|password|card)/i.test(
        t,
      ),
  ],
  [
    'lure',
    (t) =>
      /כספים (אבודים|שאותרו|רדומים)|איתרנו|אותרו (עבורך|לך)|זכית|פרס|מגיע לך (החזר|כסף)|ממתין לך (החזר|כסף|תשלום)|you (have )?won|refund (is )?waiting/i.test(
        t,
      ),
  ],
  [
    'pension',
    (t) =>
      /(פנסי|קופ(ת|ות) גמל|השתלמות)[^.\n]{0,60}(משיכ|למשוך|לשחרר|שחרור|נזיל)|(משיכ|למשוך|לשחרר|שחרור)[^.\n]{0,60}(פנסי|קופ(ת|ות) גמל|השתלמות)/.test(
        t,
      ),
  ],
  [
    'pay',
    (t) =>
      /(דמי משלוח|חבילה|קנס|חוב|תשלום)[^.!?\n]{0,40}(לא שולם|ממתין|להסדיר|הסדרת|לשלם)|package|delivery fee/i.test(
        t,
      ),
  ],
  [
    'gov',
    (t, links) =>
      /רשות המסים|ביטוח לאומי|משרד האוצר|הר הכסף|דואר ישראל|משטרה|כביש 6|רשות האכיפה|הוצאה לפועל/.test(t) &&
      links.some((d) => !/(^|\.)gov\.il$/.test(d)),
  ],
];

// domains of the links in a text (lower case, without www.)
function linkDomains(text) {
  const out = [];
  for (const m of String(text).matchAll(/\b(?:https?:\/\/)?((?:[a-z0-9-]+\.)+[a-z]{2,})(?:[/?#][^\s]*)?/gi)) {
    const d = m[1].toLowerCase().replace(/^www\./, '');
    if (!/^\d+(\.\d+)+$/.test(d) && !out.includes(d)) out.push(d);
  }
  return out;
}

// a link alone is a caution; the others are warning signs
const SCAM_STRONG = ['short', 'urgent', 'personal', 'lure', 'pension', 'pay', 'gov'];
// the signs found in a message, its level (bad | link | none) and the link domains
// (the UI shows domains as plain text, never as links)
function scamCheck(text) {
  const t = String(text || ''),
    links = linkDomains(t),
    signs = SCAM_SIGNS.filter(([, f]) => f(t, links)).map(([id]) => id);
  const level = signs.some((x) => SCAM_STRONG.includes(x)) ? 'bad' : signs.length ? 'link' : 'none';
  return { signs, level, links };
}
