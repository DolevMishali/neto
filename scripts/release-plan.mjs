// The first job of a release (.github/workflows/release.yml): may this go up, and what would change? Changes nothing.
// Writes sha, live and db for the next jobs, and a page in Hebrew for the one who approves.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { DB, LIVE, TESTED, find, github, newest } from './releases.mjs';

// ask: GitHub; git(...args) -> {code, out}; head: the commit of main this run began with; back: the version to go back to
export function plan(ask, git, head, back) {
  const out = (...a) => {
    const r = git(...a);
    if (r.code) throw new Error(`git ${a[0]} failed`);
    return r.out.trim();
  };
  if (ask('commits/main').sha !== head) throw new Error('main has moved on: start again');
  const live = newest(ask, LIVE),
    dbAt = newest(ask, DB);
  if (back) {
    if (!/^[0-9a-f]{40}$/.test(back)) throw new Error('back_to: the full commit, 40 characters');
    if (back === live) throw new Error('This version is live now');
    if (!find(ask, LIVE, (r) => r.sha === back)) throw new Error('This commit was never live');
    return { sha: back, live, db: false, back: true, commits: out('log', '--format=%s', `${back}..${live}`).split('\n').filter(Boolean), migrations: [], fn: false };
  }
  const ci = ask(`commits/${head}/check-runs?check_name=ci-ok`).check_runs.filter((c) => c.app?.slug === 'github-actions').sort((a, b) => a.started_at.localeCompare(b.started_at)).at(-1);
  if (ci?.conclusion !== 'success') throw new Error('ci-ok has not passed on main yet');
  const tree = out('rev-parse', `${head}^{tree}`);
  if (!find(ask, TESTED, (r) => r.tree === tree)) throw new Error('This content was not tested on the test site: npm run preview');
  if (live === head) throw new Error('This version is live already');
  const changed = (p) => (dbAt === 'none' ? out('ls-tree', '-r', '--name-only', head, p) : out('diff', '--name-only', dbAt, head, '--', p)).split('\n').filter(Boolean);
  const migrations = changed('supabase/migrations'),
    fn = changed('supabase/functions').length > 0;
  return {
    sha: head, live, db: migrations.length > 0 || fn, back: false, migrations, fn,
    commits: live === 'none' ? [] : out('log', '--format=%s', `${live}..${head}`).split('\n').filter(Boolean),
  };
}
export function page(p) {
  const list = (xs) => xs.map((x) => `- ${x}`).join('\n');
  return [
    p.back ? '## חזרה לגרסה קודמת' : '## גרסה חדשה לפיילוט',
    p.live === 'none' ? 'זו הגרסה הראשונה שעולה מכאן.' : `באוויר עכשיו: \`${p.live.slice(0, 7)}\`. יעלה: \`${p.sha.slice(0, 7)}\`.`,
    p.commits.length ? `### ${p.back ? 'מה יורד מהאוויר' : 'מה חדש'}\n${list(p.commits)}` : '',
    p.db
      ? `### יש שינוי במסד הנתונים\nיש שני אישורים: קודם המסד, אחר כך האתר. אחרי שהמסד השתנה מתקנים קדימה.\n${list([...p.migrations.map((m) => `\`${m}\``), ...(p.fn ? ['פונקציית הניהול'] : [])])}`
      : '### אין שינוי במסד הנתונים\nאישור אחד. ההתקדמות והחשבונות לא משתנים.',
    p.back ? 'מה שנשמר במסד נשאר כמו שהוא. לפני האישור נבדק שהגרסה הישנה עובדת עם המסד של היום.' : '',
  ].filter(Boolean).join('\n\n') + '\n';
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const git = (...a) => {
      const r = spawnSync('git', a, { encoding: 'utf8' });
      return { code: r.status ?? 1, out: r.stdout || '' };
    };
    const p = plan(github(process.env.GITHUB_REPOSITORY), git, process.env.GITHUB_SHA, process.env.BACK_TO);
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `sha=${p.sha}\nlive=${p.live}\ndb=${p.db}\n`);
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, page(p));
    console.log(page(p));
  } catch (e) {
    console.error(`::error::${e.message}`);
    process.exitCode = 1;
  }
}
