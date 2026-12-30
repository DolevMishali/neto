// What an account sends to the server, and how two copies of a state become one. Pure: no network, no storage.
/* The merge compares each side with `base`, the state both had at the last sync: what only one side changed is
   taken from that side, also when it was removed there (a fixed mistake, a progress reset). Only what both changed
   needs a rule, below. Without a rule the copy on this device wins. */

// Stay on the device: language and look are chosen per device, class mode holds other people's results, and the budget
// and the answers in tools are nobody else's business. The database refuses them too (save_state, stays_on_device).
const SYNC_DEVICE = ['lang', 'theme', 'cls', 'bud', 'rf', 'rg', 'ev', 'mq', 'mt'];

// the part of a state that is sent; or, with only = true, the part that stays
function syncPart(s, only = false) {
  return Object.fromEntries(
    Object.entries(s).filter(([k, v]) => k !== 'sv' && v !== undefined && SYNC_DEVICE.includes(k) === only),
  );
}
// does it hold anything a person entered? Opening a tool already makes an empty record (no text, 0, false)
const holds = (v) => (v && typeof v === 'object' ? Object.values(v).some(holds) : !!v);
// equal content; the order of keys does not matter (the database changes it)
function same(a, b) {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b))
    return false;
  const k = Object.keys(a);
  return k.length === Object.keys(b).length && k.every((x) => own(b, x) && same(a[x], b[x]));
}
const isNum = (x) => typeof x === 'number';
const mergeMax = (b, m, t) => (m == null ? t : t == null ? m : m > t ? m : t);
const mergeFirst = (b, m, t) => (m == null ? t : t == null ? m : m < t ? m : t);
// both added to it: keep both additions
const mergeSum = (b, m, t) => (isNum(b) && isNum(m) && isNum(t) ? Math.max(0, m + t - b) : mergeMax(b, m, t));
// a list without order: additions of both, without what either removed
const mergeSet = (b, m, t) => {
  if (!Array.isArray(m) || !Array.isArray(t)) return m;
  const was = Array.isArray(b) ? b : [];
  return [...new Set([...m, ...t])].filter((x) => !was.includes(x) || (m.includes(x) && t.includes(x)));
};
/** @type {Record<string, (b: any, m: any, t: any) => any>} by place in the state; * = any key */
const MERGE = {
  'done.*': mergeMax, // a finished lesson never disappears
  xp: mergeSum,
  opens: mergeSum,
  streak: mergeMax,
  last: mergeMax,
  days: (b, m, t) => {
    const all = mergeSet(b, m, t);
    return Array.isArray(all) ? all.sort() : all;
  },
  'ach.*': mergeFirst,
  'ut.*.best': mergeMax,
  'ut.*.tries': mergeMax,
  'ut.*.pass': mergeFirst,
  'gm.r': mergeSum,
  'gm.w': mergeSum,
  'gm.v': mergeMax,
  'gm.at': mergeMax,
  'gm.best': mergeMax,
  'gm.k.*': mergeMax, // a coin never disappears, and a star never turns back into a plain coin
};
// The short game (S.gm, see lib/play.js). Most fields go by the rules above; these belong together:
function mergeGame(base, mine, theirs) {
  // no gm at all: never played, or a progress reset, which must not take what the other device earned since
  const full = (g) => {
    const o = { ...playNew(), ...(isObj(g) ? g : {}) };
    for (const k of ['k', 'kd', 'miss']) if (!isObj(o[k])) o[k] = {};
    return o;
  };
  const m = full(mine),
    t = full(theirs),
    out = mergeFields(full(base), m, t, ['gm']);
  // a coin's date is the date of the level it has now
  out.kd = Object.fromEntries(
    Object.keys(out.k).flatMap((k) => {
      const days = [m, t]
        .filter((g) => own(g.k, k) && g.k[k] === out.k[k] && own(g.kd, k))
        .map((g) => g.kd[k]);
      return days.length ? [[k, days.sort()[0]]] : [];
    }),
  );
  // the visit is the one of the last round
  out.run = (t.at > m.at ? t : m).run;
  // the parts of the day already played: of the later day, or of both when it is the same day
  const last = (t.pd || '') > (m.pd || '') ? t : m;
  if (last.pd) {
    out.pd = last.pd;
    out.pm = m.pd === t.pd ? m.pm | t.pm : last.pm;
  }
  return out;
}
function mergeFields(base, mine, theirs, path) {
  const get = (o, k) => (isObj(o) && own(o, k) ? o[k] : undefined);
  const out = [];
  for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
    const v = mergeState(get(base, k), get(mine, k), get(theirs, k), [...path, k]);
    if (v !== undefined) out.push([k, v]);
  }
  return Object.fromEntries(out);
}
/* Every save carries sv, {device: time of its last save}, only on its way and on the server, never in S. When an answer
   is lost, sv tells whether that save arrived, also after another device saved on top of it: then what it added is
   already counted, and it is the state both sides had last. */
const SV_MAX = 20;
function syncStamp(part, was, dev, now) {
  const sv = Object.entries(isObj(was) ? was : {}).filter(([k, t]) => k !== dev && isNum(t));
  const t = Math.max(now, isObj(was) && isNum(was[dev]) ? was[dev] + 1 : 0);
  return { ...part, sv: Object.fromEntries([[dev, t], ...sv.sort((a, b) => b[1] - a[1])].slice(0, SV_MAX)) };
}
const svOf = (s, dev) => (isObj(s) && isObj(s.sv) && own(s.sv, dev) ? s.sv[dev] : 0);
const syncBase = (m, data) =>
  m.sent && svOf(m.sent, m.dev) && svOf(m.sent, m.dev) === svOf(data, m.dev) ? m.sent : m.base;
const noStamp = ({ sv, ...s }) => s;
// what this device (mine) and the server (data) make together; m: the record of the last sync
const syncJoin = (m, mine, data) => mergeState(noStamp(syncBase(m, data) || {}), mine, noStamp(data));
function mergeState(base, mine, theirs, path = []) {
  if (same(mine, base)) return theirs;
  if (same(theirs, base)) return mine;
  const any = (n) => MERGE[path.map((k, i) => (i === n ? '*' : k)).join('.')];
  const rule = MERGE[path.join('.')] || any(1) || any(path.length - 1);
  // the same result on both sides; but two equal additions are still two
  if (same(mine, theirs) && rule !== mergeSum) return theirs;
  if (path.length === 1 && path[0] === 'gm') return mergeGame(base, mine, theirs);
  if (isObj(mine) && isObj(theirs)) return mergeFields(base, mine, theirs, path);
  return rule ? rule(base, mine, theirs) : mine;
}
