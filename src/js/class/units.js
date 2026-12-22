// Class mode: the class units (lessons for a school class) and the two short codes, with no server.
/* ===== class units and codes =====
   A class code (8 characters) carries the class plan: which units are open and a random class id.
   A result code (8 characters) carries one student's result in one unit back to the teacher:
   lessons done, the unit test score and part of the class id, so a code from another class is refused.
   Both end in a checksum, so a mistyped code is caught. Nothing here is secret: it is a plan, not a key. */
const CLS_UNITS = [
  {
    id: 'consumer',
    cat: 'daily',
    name: 'צרכנות והחלטות קנייה',
    sub: 'תקציב, מבצעים, פרסום ותוכן ממומן',
    ls: [
      'budget-0',
      'budget-5',
      'smartbuy-0',
      'smartbuy-1',
      'smartbuy-2',
      'smartbuy-3',
      'gaming-0',
      'gaming-1',
      'gaming-3',
      'consumer-0',
      'consumer-4',
      'bills-2',
    ],
  },
  {
    id: 'money',
    cat: 'work',
    name: 'כסף, בנק וכרטיסים',
    sub: 'דמי כיס, חשבון ראשון, כרטיס דביט ומינוס',
    ls: [
      'pocket-0',
      'pocket-1',
      'pocket-2',
      'pocket-3',
      'pocket-4',
      'firstcard-0',
      'firstcard-1',
      'firstcard-3',
      'firstcard-4',
      'bank-0',
      'savebasics-1',
      'famtalk-2',
    ],
  },
  {
    id: 'work',
    cat: 'home',
    name: 'עבודה ראשונה',
    sub: 'מה מותר לנוער, שכר, הפסקות וחופשה',
    ls: [
      'youth-0',
      'youth-1',
      'youth-2',
      'youth-3',
      'youth-4',
      'youth-5',
      'firstjobs-0',
      'firstjobs-1',
      'firstjobs-2',
      'firstjobs-3',
      'firstjobs-4',
    ],
  },
  {
    id: 'save',
    cat: 'save',
    name: 'חיסכון וריבית',
    sub: 'ריבית דריבית, חיסכון למטרה וסיכון',
    ls: [
      'compound-0',
      'compound-1',
      'compound-2',
      'compound-3',
      'savebasics-0',
      'savebasics-3',
      'savebasics-4',
      'pocket-5',
      'kids-0',
      'kids-2',
      'risk-0',
      'risk-1',
    ],
  },
  {
    id: 'safe',
    cat: 'rights',
    name: 'ביטחון כלכלי ברשת',
    sub: 'הונאות, התחזות ובקשות כסף ברשת',
    ls: [
      'scams-0',
      'scams-1',
      'scams-2',
      'scams-4',
      'digisafe-0',
      'digisafe-1',
      'digisafe-2',
      'gaming-4',
      'risky-0',
    ],
  },
];
const CLS_PASS = 70, // unit test pass mark, in percent
  CLS_TESTQ = 10; // questions in a unit test
// 32 letters and digits that are hard to mix up (no 0, O, 1, I)
const CLS_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
// FNV-1a over the first 32 bits, as the checksum byte
function clsSum(hi) {
  let h = 0x811c9dc5;
  for (let i = 24; i >= 0; i -= 8) {
    h ^= (hi >>> i) & 255;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return (h ^ (h >>> 8) ^ (h >>> 16) ^ (h >>> 24)) & 255;
}
// 32 data bits + checksum byte -> 8 characters
function clsPack(hi) {
  hi = hi >>> 0;
  const lo = clsSum(hi);
  let s = '';
  for (let i = 0; i < 8; i++) {
    // bit position from the top of the 40 bits
    const p = 35 - i * 5;
    const v = p >= 8 ? (hi >>> (p - 8)) & 31 : ((hi << (8 - p)) | (lo >>> p)) & 31;
    s += CLS_ABC[v];
  }
  return s;
}
// 8 characters -> 32 data bits, or null when a letter is not in the alphabet or the checksum fails
function clsUnpack(code) {
  const c = clsNorm(code);
  if (c.length !== 8) return null;
  let hi = 0,
    lo = 0;
  for (let i = 0; i < 8; i++) {
    const v = CLS_ABC.indexOf(c[i]);
    if (v < 0) return null;
    // shift the 40-bit number left by 5: top 32 bits in hi, bottom 8 in lo
    hi = ((hi << 5) | (lo >>> 3)) >>> 0;
    lo = ((lo << 5) | v) & 255;
  }
  return clsSum(hi) === lo ? hi : null;
}
// what people type: lower case, spaces, dashes
const clsNorm = (s) =>
  String(s || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
const clsShow = (c) => c.slice(0, 4) + '-' + c.slice(4);
// one pasted line of results: the code (8 characters, with or without a dash) at the end or the start,
// the nickname is the rest; null for an empty line
function clsResLine(line) {
  const t = String(line || '').trim();
  if (!t) return null;
  const C = '([A-Za-z0-9]{4}[ -]?[A-Za-z0-9]{4})',
    end = t.match(new RegExp('^(.*?)[\\s,;:|]+' + C + '$')),
    start = t.match(new RegExp('^' + C + '[\\s,;:|]+(.*)$'));
  if (end) return { n: end[1].trim().slice(0, 20), c: end[2] };
  if (start) return { n: start[2].trim().slice(0, 20), c: start[1] };
  return { n: '', c: t };
}
// class code: type 1 (3 bits), unit mask (5 bits), class id (24 bits)
function classCode(units, id) {
  const mask = units.reduce((m, u) => m | (1 << CLS_UNITS.findIndex((x) => x.id === u)), 0);
  return clsPack(((1 << 29) | (mask << 24) | (id & 0xffffff)) >>> 0);
}
function readClassCode(code) {
  const hi = clsUnpack(code);
  if (hi == null || hi >>> 29 !== 1) return null;
  const mask = (hi >>> 24) & 31,
    units = CLS_UNITS.filter((u, i) => mask & (1 << i)).map((u) => u.id);
  return units.length ? { units, id: hi & 0xffffff } : null;
}
// result code: type 2 (3 bits), unit (3), lessons done (5), test score 0-100 or 127 = no test yet (7), class id low 14 bits
function resultCode(cid, unit, done, score) {
  const u = CLS_UNITS.findIndex((x) => x.id === unit),
    sc = score == null ? 127 : Math.max(0, Math.min(100, Math.round(score)));
  return clsPack(((2 << 29) | (u << 26) | (Math.min(done, 31) << 21) | (sc << 14) | (cid & 0x3fff)) >>> 0);
}
function readResultCode(code, cid) {
  const hi = clsUnpack(code);
  if (hi == null || hi >>> 29 !== 2) return null;
  const u = CLS_UNITS[(hi >>> 26) & 7],
    sc = (hi >>> 14) & 127;
  if (!u || (sc > 100 && sc !== 127)) return null;
  if (cid != null && (hi & 0x3fff) !== (cid & 0x3fff)) return { other: true };
  return { unit: u.id, done: (hi >>> 21) & 31, score: sc === 127 ? null : sc };
}
const clsUnit = (id) => CLS_UNITS.find((u) => u.id === id);
