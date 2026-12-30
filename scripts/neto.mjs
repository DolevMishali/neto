// The owner's commands, in Hebrew: doctor, verify, preview, release:status, release:pilot, rollback:pilot (package.json).
// A thin layer over the scripts and the workflows in GitHub. Nothing is published from this computer: preview and release only
// start a workflow, and a release also waits for an approval there. Keys are never read here, only whether their names exist.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { pathToFileURL } from 'node:url';
import { refOf } from './db-history.mjs';
import { DB, LIVE, TESTED, find, github, newest, records } from './releases.mjs';

const ROOT = path.dirname(import.meta.dirname);
class Stop extends Error {}
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8' });
  return { ok: r.status === 0, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
};
const need = (cmd, args, why) => {
  const r = run(cmd, args);
  if (!r.ok) throw new Stop(`${why}${r.err ? `\n${r.err.split('\n')[0]}` : ''}`);
  return r.out;
};
const shell = (line) => spawnSync(line, { cwd: ROOT, shell: true, stdio: 'inherit' }).status === 0;
const short = (sha) => (sha === 'none' ? 'אין' : sha.slice(0, 7));
const repo = () => need('gh', ['repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner'], 'אין חיבור ל-GitHub. מריצים: gh auth login');
const address = (name) => run('gh', ['variable', 'get', name]).out;

// what each place must have (docs/setup.md)
export const SETUP = {
  staging: ['CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN', 'STAGING_URL', 'SUPABASE_ACCESS_TOKEN', 'SUPABASE_DB_PASSWORD', 'SUPABASE_SECRET_KEY'],
  pilot: ['CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN'],
  'pilot-db': ['SUPABASE_ACCESS_TOKEN', 'SUPABASE_DB_PASSWORD'],
};
// [what, is it fine, what to do]; ask(path) -> an answer of GitHub, or null
export function setupList(ask, conf) {
  const out = [],
    names = (x, k) => (x?.[k] || []).map((s) => s.name);
  for (const [env, keys] of Object.entries(SETUP)) {
    const e = ask(`environments/${env}`);
    out.push([`סביבה ${env}`, !!e, 'Settings ← Environments']);
    if (!e) continue;
    const has = names(ask(`environments/${env}/secrets?per_page=100`), 'secrets'),
      missing = keys.filter((k) => !has.includes(k));
    out.push([`סודות של ${env}`, !missing.length, `חסר: ${missing.join(', ')}`]);
    if (env !== 'staging') out.push([`אישור ידני ל-${env}`, (e.protection_rules || []).some((r) => r.type === 'required_reviewers'), 'Required reviewers. בלי זה גרסה עולה בלי אישור']);
    const only = e.deployment_branch_policy && names(ask(`environments/${env}/deployment-branch-policies`), 'branch_policies');
    out.push([`${env} רק מ-main`, !!only && only.length === 1 && only[0] === 'main', 'Deployment branches ← Selected ← main']);
  }
  out.push(['סוד PILOT_URL של המאגר', names(ask('actions/secrets?per_page=100'), 'secrets').includes('PILOT_URL'), 'Settings ← Secrets ← Actions']);
  const vars = names(ask('actions/variables?per_page=100'), 'variables');
  for (const v of ['STAGING_URL', 'PILOT_URL']) out.push([`משתנה ${v}`, vars.includes(v), 'Settings ← Variables ← Actions']);
  const checks = (ask('rules/branches/main') || []).filter((r) => r.type === 'required_status_checks').flatMap((r) => r.parameters?.required_status_checks || []).map((c) => c.context),
    old = ask('branches/main/protection/required_status_checks')?.contexts || [];
  out.push(['הגנה על main עם ci-ok', [...checks, ...old].includes('ci-ok'), 'Settings ← Rules ← Rulesets']);
  for (const t of ['staging', 'production']) out.push([`פרויקט ${t} ב-accounts.json`, !!refOf(conf[t]?.url) && /^sb_publishable_/.test(conf[t]?.key || ''), 'כתובת ומפתח publishable']);
  out.push(['שני פרויקטים שונים', !conf.staging?.url || conf.staging.url !== conf.production?.url, 'בדיקות וייצור לא יכולים להיות אותו פרויקט']);
  return out;
}
const accounts = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'accounts.json'), 'utf8'));
const soft = (ask) => (p) => {
  try {
    return ask(p);
  } catch {
    return null;
  }
};
const show = (rows) => {
  for (const [what, ok, todo] of rows) console.log(`${ok ? '✓' : '✗'} ${what}${ok ? '' : `: ${todo}`}`);
  return rows.every((r) => r[1]);
};

function doctor() {
  const node = Number(process.versions.node.split('.')[0]),
    here = [
      ['Node 22 ומעלה', node >= 22, `יש ${process.versions.node}`],
      ['Python', run('python', ['--version']).ok, 'python.org'],
      ['חבילות npm', fs.existsSync(path.join(ROOT, 'node_modules/@supabase/supabase-js')), 'npm ci'],
      ['דפדפן לבדיקות', run('python', ['-c', 'import os;from playwright.sync_api import sync_playwright as s;p=s().start();assert os.path.exists(p.chromium.executable_path)']).ok, 'pip install -r requirements-dev.txt, ואז python -m playwright install chromium'],
      ['GitHub CLI מחובר', run('gh', ['auth', 'status']).ok, 'gh auth login'],
    ];
  console.log('במחשב:');
  let ok = show(here);
  if (here.at(-1)[1]) {
    console.log('\nב-GitHub:');
    ok = show(setupList(soft(github(repo())), accounts())) && ok;
  }
  console.log(ok ? '\nהכול מוכן.' : '\nיש מה להשלים. ההסבר לכל שורה: docs/setup.md');
  process.exitCode = ok ? 0 : 1;
}
function verify() {
  const env = 'made-up project, this computer only';
  for (const [t, line] of [
    ['קוד', 'npm run lint && npm run format:check && npm run typecheck'],
    ['בדיקות יחידה', 'npm run test:unit && npm run test:build'],
    ['מסד', 'npm run test:db'],
    ['תרגומים ובנייה', 'python i18n/build.py --strict && node scripts/copy-public.mjs'],
    [`שער, ליד הגרסה שבאוויר (${env})`, `npm run release:gate -- --live ${newest(github(repo()), LIVE)}`],
  ]) {
    console.log(`\n== ${t}`);
    if (!shell(line)) throw new Stop(`נעצר ב: ${t}`);
  }
  console.log('\nהכול עבר. בדיקות הדפדפן בחמש השפות רצות ב-GitHub עם כל PR.');
}
// start a workflow on main and give back its run
async function start(name, fields) {
  const before = Date.now() - 5000;
  need('gh', ['workflow', 'run', name, '--ref', 'main', ...fields.flatMap(([k, v]) => ['-f', `${k}=${v}`])], 'ההפעלה לא הצליחה');
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const x = JSON.parse(need('gh', ['run', 'list', '--workflow', name, '--event', 'workflow_dispatch', '--limit', '5', '--json', 'databaseId,url,createdAt'], 'GitHub לא ענה')).filter((r) => Date.parse(r.createdAt) >= before);
    if (x.length) return x[0];
  }
  throw new Stop('הריצה לא נמצאה. בודקים בלשונית Actions ב-GitHub.');
}
async function preview(args) {
  const main = args.includes('--main');
  let pr = '';
  if (!main) {
    if (run('git', ['status', '--porcelain']).out) throw new Stop('יש שינויים שלא נשמרו ב-commit, והם לא ייכללו.');
    const p = JSON.parse(need('gh', ['pr', 'view', '--json', 'number,headRefOid,state'], 'אין PR לענף הזה. לבדיקה של main: npm run preview -- --main'));
    if (p.state !== 'OPEN') throw new Stop('ה-PR כבר סגור.');
    if (p.headRefOid !== run('git', ['rev-parse', 'HEAD']).out) throw new Stop('מה שבמחשב שונה ממה שב-PR. קודם git push או git pull.');
    pr = String(p.number);
  }
  const r = await start('preview.yml', [['pr', pr], ['reset', String(args.includes('--reset'))]]);
  console.log(`מעלה ${main ? 'את main' : `את PR ${pr}`} לאתר הבדיקות: ${r.url}`);
  if (!shell(`gh run watch ${r.databaseId} --exit-status --interval 10`)) throw new Stop(`לא עלה, או לא עבר את הבדיקות. מה נכשל: ${r.url}`);
  console.log(`\nאתר הבדיקות מוכן: ${address('STAGING_URL') || '(הכתובת לא שמורה: docs/setup.md)'}\nאחרי שבדקתם וממזגים: npm run release:pilot`);
}
function status() {
  const ask = github(repo()),
    live = newest(ask, LIVE),
    db = newest(ask, DB),
    main = ask('commits/main'),
    tree = main.commit.tree.sha,
    tested = !!find(ask, TESTED, (r) => r.tree === tree),
    ci = ask(`commits/${main.sha}/check-runs?check_name=ci-ok`).check_runs.at(-1)?.conclusion === 'success';
  console.log(`באוויר:        ${short(live)}\nהמסד לפי:      ${short(db)}\nmain:          ${short(main.sha)}  ${main.commit.message.split('\n')[0]}`);
  if (live === main.sha) return console.log('\nהגרסה האחרונה כבר באוויר.');
  const stop = [!ci && 'הבדיקות ב-main עוד לא עברו (ci-ok)', !tested && 'התוכן הזה לא נבדק באתר הבדיקות: npm run preview -- --main'].filter(Boolean);
  console.log(stop.length ? `\nמה מעכב:\n${stop.map((s) => `- ${s}`).join('\n')}` : '\nמוכן לפרסום: npm run release:pilot');
}
async function release() {
  const r = await start('release.yml', []);
  console.log(`הפרסום התחיל: ${r.url}\nבעוד כמה דקות יופיע שם מה עומד להשתנות. לוחצים Review deployments ואז Approve.\nשום דבר לא עולה לפני האישור. מצב: npm run release:status`);
}
async function rollback(args) {
  const ask = github(repo()),
    live = newest(ask, LIVE),
    seen = [];
  for (const x of records(ask, LIVE)) {
    if (x.sha !== live && !seen.some((y) => y.sha === x.sha)) seen.push(x);
    if (seen.length === 5) break;
  }
  if (!seen.length) throw new Stop('אין גרסה קודמת לחזור אליה.');
  const to = args[0] ? seen.find((x) => x.sha.startsWith(args[0]) && args[0].length >= 7) : seen[0];
  if (!to) throw new Stop(`אפשר לחזור אל: ${seen.map((x) => short(x.sha)).join(', ')}`);
  console.log(`באוויר: ${short(live)}\nחוזרים אל: ${short(to.sha)} (עלתה ב-${to.at.slice(0, 10)})\n\nמה קורה: האתר חוזר לגרסה ההיא. ההתקדמות, החשבונות והמסד נשארים כמו שהם.\nקודם נבדק שהגרסה עובדת עם המסד של היום. אם לא, הפעולה נעצרת.`);
  const rl = createInterface({ input: process.stdin, output: process.stdout }),
    yes = (await rl.question('\nלהמשיך? כותבים כן: ')).trim();
  rl.close();
  if (yes !== 'כן') return console.log('לא השתנה כלום.');
  const r = await start('release.yml', [['back_to', to.sha]]);
  console.log(`התחיל: ${r.url}\nמחכה לאישור שלכם שם (Review deployments ← Approve).`);
}
const COMMANDS = { doctor, verify, preview, status, release, rollback };
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [name, ...args] = process.argv.slice(2);
  try {
    if (!Object.hasOwn(COMMANDS, name)) throw new Stop(`אפשר: ${Object.keys(COMMANDS).join(', ')}`);
    await COMMANDS[name](args);
  } catch (e) {
    console.error(`\n${e instanceof Stop ? e.message : `לא הצליח: ${e.message}`}`);
    process.exitCode = 1;
  }
}
