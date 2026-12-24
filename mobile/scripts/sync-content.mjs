#!/usr/bin/env node
/**
 * Sync lesson content from the web app (../src/js, the source of truth) into
 * src/content/generated.ts.   Run from mobile/:  npm run sync-content   (add --check to only verify)
 *
 * - The source is READ, never executed: scripts/jsdata.mjs tokenizes the data declarations
 *   (CATS, TOPICS, STATUS, INTS, AGEP, STOPS) and interprets only literals and the known
 *   content helpers below. The helpers' source text is compared with what this script
 *   implements, so if the web app changes a helper the sync stops instead of drifting.
 * - English comes from ../i18n/dict.json (same keys the web build uses).
 * - Metadata for every category/topic/lesson is exported. Full steps are exported only for
 *   lessons in MIGRATED, and only after validation (step types, markup, answers, translations).
 *   Any problem in a migrated lesson stops the sync and leaves the existing output untouched.
 * - A support report lists, for every lesson, what the native engine could not render yet.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readData } from './jsdata.mjs';
import { loadScript } from './srcload.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MOBILE = path.dirname(HERE);
const ROOT = path.dirname(MOBILE);
const DICT = path.join(ROOT, 'i18n', 'dict.json');
const OUT = path.join(MOBILE, 'src', 'content', 'generated.ts');
const CHECK_ONLY = process.argv.includes('--check');

/** Lessons rendered natively, in source order. Add ids here as lessons are migrated. */
export const MIGRATED = ['payslip-0', 'payslip-1', 'payslip-2'];

/** Markup the native RichText renders. */
const ALLOWED_TAGS = new Set(['p', 'b', 'br']);
const SUPPORTED_STEPS = new Set(['c', 'q', 'tour']);

const html = loadScript(ROOT).text; // the app script, files concatenated in load order
const dict = JSON.parse(fs.readFileSync(DICT, 'utf8'));
const lines = html.split('\n');
const problems = []; // fatal for migrated lessons
const warnings = [];

// ---------------------------------------------------------------- helpers (mirror of the web source)
const QUIZ_BODY = (n) => `<p>${n} שאלות קצרות על מה שלמדת. טעית? השאלה תחזור בסוף.</p>`;
const HELPER_SRC = {
  KZ: "const KZ = (s) => 'https://www.kolzchut.org.il/he/Special:Search?search=' + encodeURIComponent(s);",
  C: "const C = (h, b, x) => ({ t: 'c', h, b, x });",
  Q: "const Q = (q, o, a, e) => ({ t: 'q', q, o, a, e });",
  T: "const T = (q, a, e) => ({ t: 'q', q, o: ['נכון', 'לא נכון'], a: a ? 0 : 1, e });",
  R: 'const R = (o) => ((o.r = 1), o);',
  QUIZ: "const QUIZ = (n) => ({ t: 'c', tag: 'תרגול', h: 'עכשיו נבדוק', b: `<p>${n} שאלות קצרות על מה שלמדת. טעית? השאלה תחזור בסוף.</p>` });",
  KZP: "const KZP = (p) => 'https://www.kolzchut.org.il/he/' + encodeURIComponent(p.replace(/ /g, '_'));",
  X: 'const X = (c, h, b) => ((c.ex = { h, b }), c);',
};
/** Compare code ignoring formatting: whitespace and trailing commas (Prettier output may wrap). */
const norm = (code) => code.replace(/\s+/g, '').replace(/,([)}\]])/g, '$1');
/** The statement starting at the line `const NAME =`, as [firstLine, lastLine, text]. */
function statementAt(name) {
  const s = lines.findIndex((l) => new RegExp(`^const ${name} ?=`).test(l));
  if (s < 0) return null;
  let e = s, text = lines[s];
  while (!/;\s*$/.test(lines[e]) && e < lines.length - 1) text += '\n' + lines[++e];
  return [s, e, text];
}
const helperLines = new Set();
for (const [name, expected] of Object.entries(HELPER_SRC)) {
  const st = statementAt(name);
  if (!st || norm(st[2]) !== norm(expected))
    throw new Error(`sync-content: helper ${name} changed in src/js/content/helpers.js; update scripts/sync-content.mjs.\n  expected: ${expected}\n  found:    ${st?.[2]}`);
  for (let i = st[0]; i <= st[1]; i++) helperLines.add(i);
}
const helpers = {
  KZ: (s) => 'https://www.kolzchut.org.il/he/Special:Search?search=' + encodeURIComponent(s),
  KZP: (p) => 'https://www.kolzchut.org.il/he/' + encodeURIComponent(p.replace(/ /g, '_')),
  C: (h, b, x) => ({ t: 'c', h, b, x }),
  Q: (q, o, a, e) => ({ t: 'q', q, o, a, e }),
  T: (q, a, e) => ({ t: 'q', q, o: ['נכון', 'לא נכון'], a: a ? 0 : 1, e }),
  R: (o) => ((o.r = 1), o),
  QUIZ: (n) => ({ t: 'c', tag: 'תרגול', h: 'עכשיו נבדוק', b: QUIZ_BODY(n), quiz: n }),
  X: (c, h, b) => ((c.ex = { h, b }), c),
};

// ---------------------------------------------------------------- read the data
const idx = (name) => {
  const i = lines.findIndex((l) => new RegExp(`^const ${name} ?= ?`).test(l));
  if (i < 0) throw new Error(`sync-content: "const ${name}" not found in the app script (src/js)`);
  return i;
};
// content region: from the first helper to just before ORDER (CATS, TOPICS, Object.assign(TOPICS,...))
const regionStart = idx('KZ');
const regionEnd = idx('ORDER');
// helper definitions were verified above (formatting aside); blank them (keeping line numbers) so
// only data statements are parsed
const regionText = lines
  .slice(regionStart, regionEnd)
  .map((l, i) => (helperLines.has(regionStart + i) ? '' : l))
  .join('\n');
const region = readData(regionText, { helpers, baseLine: regionStart + 1 });
const { CATS, TOPICS } = region.decls;
if (!CATS || !TOPICS) throw new Error('sync-content: CATS/TOPICS not found');

function arrayDecl(name) {
  const s = idx(name);
  let e = s;
  while (lines[e] !== '];') e++;
  return readData(lines.slice(s, e + 1).join('\n'), { helpers: {}, baseLine: s + 1 }).decls[name];
}
const STATUS = arrayDecl('STATUS');
const INTS = arrayDecl('INTS');
const AGEP = arrayDecl('AGEP');
const STOPS = arrayDecl('STOPS');

// web: CATS.forEach(c=>{if(c.groups)c.topics=c.groups.flatMap(g=>g[1])});  ORDER=CATS.flatMap(c=>c.topics)
CATS.forEach((c) => { if (c.groups) c.topics = c.groups.flatMap((g) => g[1]); });
const ORDER = CATS.flatMap((c) => c.topics);
const catOf = {};
CATS.forEach((c) => c.topics.forEach((t) => (catOf[t] = c.id)));
for (const t of ORDER) if (!TOPICS[t]) throw new Error(`sync-content: category lists unknown topic "${t}"`);
for (const t of Object.keys(TOPICS)) if (!catOf[t]) warnings.push(`topic "${t}" is in TOPICS but in no category (not shown, as on the web)`);

// ---------------------------------------------------------------- translation
const HEB = /[֐-׿]/;
const segDict = {};
for (const [k, v] of Object.entries(dict)) {
  if (!k.includes('<')) continue;
  const ks = k.split(/<[^>]*>/).map((x) => x.trim());
  const vs = String(v).split(/<[^>]*>/).map((x) => x.trim());
  if (ks.length !== vs.length) continue;
  ks.forEach((s, i) => { if (HEB.test(s) && vs[i] && !(s in segDict)) segDict[s] = vs[i]; });
}
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
function en(he) {
  if (he == null || !HEB.test(he)) return null;
  if (has(dict, he)) return dict[he];
  if (has(segDict, he)) return segDict[he];
  const q = he.match(/^<p>(\d+)( [\s\S]*)$/); // QUIZ(n) body: `<p>${n}` + chunk
  if (q && dict[q[2]]) return `<p>${q[1]}${dict[q[2]]}`;
  return null;
}
// ---------------------------------------------------------------- official figures
// Lesson text names a figure of RATES (../src/js/lib/rates.js) as {{R:key}}, the year it applies from as {{A:key}} and a
// worked example's result as {{C:name}} (../src/js/lib/rate-examples.js). The values are written into the bundle, so run
// the sync after a RATES update. Only what the migrated lessons use is supported; anything else stops the sync.
const nf = (n, d) => n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
function rateEntry(key) {
  const start = html.indexOf(`\n  ${key}: {`);
  const m = start < 0 ? null : html.slice(start, html.indexOf('\n  },', start)).match(/\bv: (?:'([^']*)'|([\d.]+)),[\s\S]*?\beff: '([^']*)'/);
  if (!m) throw new Error(`sync-content: ${key} is not a plain figure in RATES`);
  return { v: m[1] ?? +m[2], eff: m[3] };
}
const rateText = (key) => { const { v } = rateEntry(key); return typeof v === 'string' ? v : nf(v, Number.isInteger(v) ? 0 : 2); };
const rateYear = (key) => rateEntry(key).eff.match(/20\d\d/)?.[0] ?? '';
const ils = (x) => nf(x, Number.isInteger(+x.toFixed(2)) ? 0 : 2);
const point = () => rateEntry('creditPoint').v;
/** Mirror of the RATE_EX entries in use: the web source (compared, so a change there stops the sync) and the same sum here. */
const EXAMPLES = {
  pointYear: ['() => ils(12 * RATES.creditPoint.v)', () => ils(12 * point())],
  points225: ['() => nf(2.25 * RATES.creditPoint.v)', () => nf(2.25 * point(), 2)],
  points275: ['() => nf(2.75 * RATES.creditPoint.v)', () => nf(2.75 * point(), 2)],
  tax600at225: ['() => ils(Math.max(0, 600 - 2.25 * RATES.creditPoint.v))', () => ils(Math.max(0, 600 - 2.25 * point()))],
  tax600at275: ['() => ils(Math.max(0, 600 - 2.75 * RATES.creditPoint.v))', () => ils(Math.max(0, 600 - 2.75 * point()))],
};
function example(name) {
  const [src, value] = EXAMPLES[name] ?? [];
  if (!src || !lines.includes(`  ${name}: ${src},`))
    throw new Error(`sync-content: worked example ${name} is new or changed in src/js/lib/rate-examples.js; update scripts/sync-content.mjs`);
  return value();
}
function fill(s) {
  if (s == null) return s;
  const out = s
    .replace(/\{\{R:(\w+)\}\}/g, (m, k) => rateText(k))
    .replace(/\{\{A:(\w+)\}\}/g, (m, k) => rateYear(k))
    .replace(/\{\{C:(\w+)\}\}/g, (m, k) => example(k));
  if (out.includes('{{')) throw new Error(`sync-content: placeholder without a value in ${JSON.stringify(out).slice(0, 80)}`);
  return out;
}
const L = (he) => (he == null ? null : { he: fill(he), en: fill(en(he)) });
const colour = (c) => (c || '').replace(/^var\(--(\w+)\)$/, '$1') || 'work';

// ---------------------------------------------------------------- validation
const tagsIn = (s) => [...String(s).matchAll(/<\/?([a-zA-Z0-9]+)/g)].map((m) => m[1].toLowerCase());
const stringsOf = (step) => {
  if (step.t === 'c') return [step.tag, step.h, step.b, step.ex?.h, step.ex?.b].filter((x) => x != null);
  if (step.t === 'q') return [step.q, ...step.o, step.e];
  return [];
};
/** Everything the native engine can't render in this lesson (empty = supported). */
function unsupported(lesson) {
  const out = [];
  lesson.steps.forEach((s, i) => {
    const where = `step ${i + 1}`;
    if (!SUPPORTED_STEPS.has(s.t)) out.push(`${where}: step type "${s.t}"`);
    if (s.t === 'c' && s.x) out.push(`${where}: comparison table (${s.x.t ?? 'x'})`);
    for (const str of stringsOf(s)) for (const tag of tagsIn(str)) if (!ALLOWED_TAGS.has(tag)) out.push(`${where}: <${tag}> markup`);
    if (s.t === 'q') {
      if (!Array.isArray(s.o) || s.o.length < 2 || s.o.length > 4) out.push(`${where}: ${s.o?.length} options`);
      if (!Number.isInteger(s.a) || s.a < 0 || s.a >= s.o.length) out.push(`${where}: answer index ${s.a} out of range`);
      if (!s.q || !s.e) out.push(`${where}: question or explanation missing`);
    }
  });
  return [...new Set(out)];
}
function missingEnglish(lesson) {
  const miss = [];
  lesson.steps.forEach((s, i) => stringsOf(s).forEach((str) => { if (HEB.test(str) && en(str) == null) miss.push(`step ${i + 1}: ${JSON.stringify(str).slice(0, 70)}`); }));
  if (en(lesson.name) == null) miss.push(`name: ${lesson.name}`);
  return miss;
}
/** QUIZ(n) announces n questions; check it matches the questions that follow. */
function quizCount(lesson) {
  const qi = lesson.steps.findIndex((s) => s.quiz != null);
  if (qi < 0) return null;
  const n = lesson.steps.slice(qi + 1).filter((s) => s.t === 'q').length;
  return n === lesson.steps[qi].quiz ? null : `QUIZ(${lesson.steps[qi].quiz}) but ${n} questions follow`;
}

// ---------------------------------------------------------------- build
const seen = new Set();
const report = [];
const topics = {};
for (const id of ORDER) {
  const T = TOPICS[id];
  for (const [label, url] of T.kz ?? []) {
    let u = null;
    try { u = new URL(url); } catch {}
    if (!u || u.protocol !== 'https:') problems.push(`${id}: bad link for "${label}": ${url}`);
    else if (u.hostname !== 'www.kolzchut.org.il') warnings.push(`${id}: link outside Kol Zchut: ${url}`);
  }
  topics[id] = {
    id,
    cat: catOf[id],
    name: L(T.name),
    desc: L(T.desc),
    kz: (T.kz ?? []).map(([label, url]) => ({ label: L(label), url })),
    lessons: T.lessons.map((l, i) => {
      const lid = `${id}-${i}`; // web: l.id=t+'-'+i
      if (seen.has(lid)) problems.push(`duplicate lesson id ${lid}`);
      seen.add(lid);
      const unsup = unsupported(l);
      const missEn = missingEnglish(l);
      const qc = quizCount(l);
      if (qc) warnings.push(`${lid}: ${qc}`);
      const migrated = MIGRATED.includes(lid);
      report.push({ id: lid, name: l.name, steps: l.steps.length, qs: l.steps.filter((s) => s.t === 'q').length, unsup, missEn: missEn.length, migrated });
      if (migrated) {
        unsup.forEach((u) => problems.push(`${lid} (${l.name}) ${u}`));
        missEn.forEach((m) => problems.push(`${lid} (${l.name}) no English: ${m}`));
      }
      return {
        id: lid,
        i,
        name: L(l.name),
        min: l.min,
        qs: l.steps.filter((s) => s.t === 'q').length,
        steps: migrated && !unsup.length ? l.steps.map(stepOut) : null,
      };
    }),
  };
}
for (const id of MIGRATED) if (!seen.has(id)) problems.push(`migrated lesson ${id} does not exist in the source`);

function stepOut(s) {
  if (s.t === 'tour') return { t: 'tour' };
  if (s.t === 'c') return { t: 'c', tag: L(s.tag ?? null), h: L(s.h), b: L(s.b), ex: s.ex ? { h: L(s.ex.h), b: L(s.ex.b) } : null };
  return { t: 'q', q: L(s.q), o: s.o.map(L), a: s.a, e: L(s.e), peek: s.r === 1 };
}

// payslip sample document (drawn natively by the tour) — parsed from slipDoc's text
function slipSections() {
  const fn = html.slice(html.indexOf('function slipDoc('), html.indexOf('function cmpHTML('));
  const dh = fn.match(/<div class="dh"><b>([^<]+)<\/b><span>([^<]+)<\/span>/);
  const note = fn.match(/<p class="note-s">([^<]+)<\/p>/);
  const secs = [];
  for (const m of fn.matchAll(/\$\{sec\('(\w+)',\s*'([^']*)',\s*([\s\S]*?)\)\}\n/g)) {
    const [, key, head, body] = m;
    const rows = [...body.matchAll(/ln\('([^']*)',\s*'([^']*)'\)/g)].map((r) => ({ label: L(r[1]), value: L(r[2]) }));
    secs.push({ key, head: head ? L(head) : null, total: /'tot'\s*$/.test(body), rows });
  }
  if (!dh || !note || secs.length !== STOPS.length) problems.push(`slipDoc: ${secs.length} sections for ${STOPS.length} tour stops`);
  return { title: L(dh?.[1]), subtitle: L(dh?.[2]), note: L(note?.[1]), sections: secs };
}

const bundle = {
  source: 'src/js',
  migrated: MIGRATED,
  cats: CATS.map((c) => ({ id: c.id, name: L(c.name), sub: L(c.sub), color: colour(c.c), topics: c.topics })),
  order: ORDER,
  topics,
  status: STATUS.map(([id, name, sub, c, icon, recs]) => ({ id, name: L(name), sub: L(sub), color: colour(c), icon, topics: recs })),
  interests: INTS.map(([name, c, recs]) => ({ name: L(name), color: colour(c), topics: recs })),
  ageProfiles: AGEP.map((p) => ({ max: p.max, label: L(p.label), cats: p.cats, topics: p.topics })),
  tourStops: STOPS.map(([key, title, body]) => ({ key, title: L(title), body: L(body) })),
  slip: slipSections(),
};

// ---------------------------------------------------------------- output
const header = `/* AUTO-GENERATED by scripts/sync-content.mjs from ../src/js + ../i18n/dict.json.
 * Do not edit by hand: change the web source, then run \`npm run sync-content\`. */
import type { ContentBundle } from './types';

`;
const text = `${header}export const CONTENT: ContentBundle = ${JSON.stringify(bundle, null, 1)};\n`;

const nLessons = report.length;
const supported = report.filter((r) => !r.unsup.length);
console.log(`sync-content: ${CATS.length} categories, ${ORDER.length} topics, ${nLessons} lessons`);
console.log(`  migrated (playable): ${MIGRATED.length} -> ${MIGRATED.join(', ')}`);
console.log(`  engine-compatible but not migrated: ${supported.filter((r) => !r.migrated).length}`);
console.log(`  not engine-compatible yet: ${report.filter((r) => r.unsup.length).length}`);
for (const r of report.filter((x) => x.unsup.length)) console.log(`    ${r.id} ${r.name}: ${r.unsup.join('; ')}`);
for (const w of warnings) console.log(`  warning: ${w}`);

if (problems.length) {
  console.error(`sync-content: ${problems.length} problem(s); ${path.relative(MOBILE, OUT)} was NOT changed:`);
  for (const p of problems) console.error('  - ' + p);
  process.exit(1);
}
const prev = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : null;
if (CHECK_ONLY) {
  if (prev !== text) { console.error('sync-content --check: generated.ts is out of date; run npm run sync-content'); process.exit(1); }
  console.log('sync-content --check: up to date');
} else if (prev === text) {
  console.log(`sync-content: ${path.relative(MOBILE, OUT)} unchanged`);
} else {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, text);
  console.log(`sync-content: wrote ${path.relative(MOBILE, OUT)}`);
}
