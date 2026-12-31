// How a version reaches the test site and the live one: the workflows stay tied to what was tested, each key stays in its own
// place, and the scripts they use (records in GitHub, the plan of a release, database history, a look from the outside).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { problems } from '../../scripts/check-pilot.mjs';
import { checksum } from '../../scripts/checksum.mjs';
import { pending, refOf } from '../../scripts/db-history.mjs';
import { SETUP, setupList } from '../../scripts/neto.mjs';
import { page, plan } from '../../scripts/release-plan.mjs';
import { DB, LIVE, TESTED, find, newest, record } from '../../scripts/releases.mjs';
import { look } from '../../scripts/site-check.mjs';
import { versionOf } from '../../scripts/version.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r/g, '');
const flow = (f) => read(`.github/workflows/${f}`).replace(/^\s*#.*$|(?<=\s)#[^'"\n]*$/gm, '');
const jobsOf = (t) => Object.fromEntries(t.split('\njobs:\n')[1].split(/\n(?= {2}[\w-]+:\n)/).map((j) => [j.match(/^ {2}([\w-]+):/m)[1], j]));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'neto-deploy-'));
after(() => fs.rmSync(TMP, { recursive: true, force: true }));
const sha = (c) => c.repeat(40);

/* ---------- the workflows ---------- */
const release = flow('release.yml'),
  preview = flow('preview.yml');
const R = jobsOf(release),
  P = jobsOf(preview);

test('nothing is published by itself: both are started by hand, on main only', () => {
  for (const [t, first] of [[release, R.check], [preview, P.build]]) {
    assert.match(t, /^on:\n {2}workflow_dispatch:/m);
    assert.ok(!/^ {2}(push|pull_request|pull_request_target|workflow_run|schedule):/m.test(t));
    assert.match(first, /if: github\.ref == 'refs\/heads\/main'/);
    assert.match(t, /^permissions:\n {2}contents: read\n\n/m);
  }
  assert.ok(!fs.existsSync(path.join(ROOT, '.github/workflows/deploy-pilot.yml')));
});
test('each key is in one job, and that job has an environment that asks', () => {
  const keys = (j) => [...new Set([...j.matchAll(/secrets\.(\w+)/g)].map((m) => m[1]))].sort();
  assert.deepEqual([keys(R.check), keys(R.build), keys(P.build)], [[], [], []]);
  assert.deepEqual(keys(R.database), SETUP['pilot-db']);
  assert.deepEqual(keys(R.publish), [...SETUP.pilot, 'PILOT_URL'].sort());
  assert.deepEqual(keys(P.publish), SETUP.staging);
  assert.match(R.database, /environment: pilot-db\b/);
  assert.match(R.publish, /environment: pilot\b(?!-)/);
  assert.match(P.publish, /environment: staging\b/);
  assert.ok(!/production/.test(P.publish) && !/staging/.test(R.database + R.publish));
});
test('the order: database, admin function, site, a look from the outside, and only then the record', () => {
  const order = (j, ...xs) => {
    const at = xs.map((x) => j.indexOf(x));
    assert.ok(at.every((n, i) => n >= 0 && (!i || n > at[i - 1])), `${xs} -> ${at}`);
  };
  order(R.database, 'commits/main', 'db-history.mjs production\n', 'db push --dry-run', 'db push --remote', '--done', 'functions deploy', 'record pilot-db-live');
  order(R.publish, 'checksum.mjs', 'commits/main', 'deploy --message', 'site-check.mjs dist-accounts/version.json', 'record pilot-live');
  order(P.publish, 'db push', '--done', 'functions deploy', 'deploy --name neto-staging', 'site-check.mjs', 'e2e_smoke.py', 'record staging-tested');
  assert.match(R.publish, /needs\.database\.result == 'success' \|\| \(needs\.database\.result == 'skipped' && needs\.check\.outputs\.db == 'false'\)/);
  assert.match(R.database, /if: needs\.check\.outputs\.db == 'true'/);
  assert.ok(!release.includes('db reset') && !/continue-on-error|\|\| true/.test(release + preview));
});
test('preview links staging before database commands', () => {
  const p = P.publish;
  const ref = p.indexOf('ref=$(node scripts/project-ref.mjs staging)');
  const link = p.indexOf('supabase link "$ref"');
  const reset = p.indexOf('if [ "$RESET" = true ]; then supabase db reset --remote --no-seed --yes; fi');
  const push = p.indexOf('supabase db push --remote --yes');
  assert.ok(ref >= 0 && link > ref && reset > link && push > reset);
});
test('release links production before database commands', () => {
  const at = ['ref=$(node scripts/project-ref.mjs production)', 'supabase link "$ref"', 'supabase db push --dry-run --remote\n', 'supabase db push --remote --yes'].map((x) => R.database.indexOf(x));
  assert.ok(at[0] >= 0 && at.every((x, i) => !i || x > at[i - 1]), String(at));
});
test('what a person typed never becomes part of a command', () => {
  for (const t of [release, preview]) for (const m of t.matchAll(/run: (?:\|\n((?: {10}.*\n)+)|(.*))/g)) assert.ok(!/\$\{\{\s*(inputs|github\.event)/.test(m[1] || m[2]), m[0]);
});

/* ---------- records ---------- */
const bot = { login: 'github-actions[bot]' };
function github(all, more = {}) {
  return (what) => {
    const env = what.match(/^deployments\?environment=([\w-]+)&/)?.[1];
    if (env) return all.filter((d) => d.env === env).map((d) => ({ id: d.id, sha: d.sha, creator: d.by || bot, payload: { tree: d.tree }, created_at: '2027-01-01T00:00:00Z' }));
    const id = what.match(/^deployments\/(\d+)\/statuses/)?.[1];
    if (id) return all.find((d) => d.id === Number(id)).states.map((state) => ({ state }));
    return more[what] ?? null;
  };
}
test('what is live: the newest record that ended well and that a workflow wrote; never a guess', () => {
  const all = [
    { id: 4, env: LIVE, sha: sha('d'), states: ['success'], by: { login: 'someone' } },
    { id: 3, env: LIVE, sha: sha('c'), states: ['failure', 'in_progress'] },
    { id: 2, env: LIVE, sha: sha('b'), states: ['success'] },
    { id: 1, env: LIVE, sha: sha('a'), states: ['inactive', 'success'] },
  ];
  assert.equal(newest(github(all), LIVE), sha('b'));
  assert.equal(newest(github([]), LIVE), 'none');
  assert.equal(find(github(all), LIVE, (r) => r.sha === sha('a')).sha, sha('a')); // was live once
  assert.equal(find(github(all), LIVE, (r) => r.sha === sha('c')), null);
  assert.throws(() => newest(() => ({ message: 'no' }), LIVE), /did not say/);
  const many = Array.from({ length: 100 }, (_, i) => ({ id: i + 1, env: LIVE, sha: sha('a'), states: ['failure'] }));
  assert.throws(() => newest(github(many), LIVE), /last 100/);
});
test('a record is written whole, and only under the known names', () => {
  const sent = [];
  record((w, b) => (sent.push([w, b]), w === 'deployments' ? { id: 9 } : { state: 'success' }), TESTED, sha('a'), 't');
  assert.deepEqual(sent.map((s) => s[0]), ['deployments', 'deployments/9/statuses']);
  assert.deepEqual(sent[0][1].payload, { tree: 't' });
  assert.throws(() => record(() => ({}), LIVE, sha('a')), /did not take/);
  assert.throws(() => record(() => ({ id: 1 }), 'pilot', sha('a')));
  assert.throws(() => record(() => ({ id: 1 }), LIVE, 'main'));
});

/* ---------- may it go up ---------- */
const head = sha('e');
const git = (diff = {}) => (...a) => ({ code: 0, out: a[0] === 'rev-parse' ? 'tree1' : a[0] === 'log' ? 'one\ntwo' : a[0] === 'ls-tree' ? `${a.at(-1)}/first` : (diff[a.at(-1)] || []).join('\n') });
const good = [
  { id: 1, env: LIVE, sha: sha('a'), states: ['success'] },
  { id: 2, env: DB, sha: sha('a'), states: ['success'] },
  { id: 3, env: TESTED, sha: sha('0'), tree: 'tree1', states: ['success'] },
];
const CI = (conclusion, slug = 'github-actions') => ({ 'commits/main': { sha: head }, [`commits/${head}/check-runs?check_name=ci-ok`]: { check_runs: [{ conclusion, app: { slug }, started_at: '1' }] } });

test('a release: main, after CI, with the content that was tested; the database only when it changed', () => {
  const p = plan(github(good, CI('success')), git(), head);
  assert.deepEqual([p.sha, p.live, p.db], [head, sha('a'), false]);
  assert.match(page(p), /אין שינוי במסד/);
  const q = plan(github(good, CI('success')), git({ 'supabase/migrations': ['supabase/migrations/2.sql'] }), head);
  assert.equal(q.db, true);
  assert.match(page(q), /שני אישורים[\s\S]*2\.sql/);
  assert.equal(plan(github(good, CI('success')), git({ 'supabase/functions': ['x'] }), head).db, true);
  assert.equal(plan(github(good.slice(2), CI('success')), git(), head).db, true); // the first time
  for (const [all, more, re] of [
    [good.slice(0, 2), CI('success'), /was not tested/],
    [[...good.slice(0, 2), { ...good[2], tree: 'another' }], CI('success'), /was not tested/],
    [[...good.slice(0, 2), { ...good[2], states: ['failure'] }], CI('success'), /was not tested/],
    [good, CI('failure'), /ci-ok/],
    [good, CI('success', 'another-app'), /ci-ok/],
    [good, { ...CI('success'), 'commits/main': { sha: sha('f') } }, /moved on/],
    [[{ ...good[0], sha: head }, ...good.slice(1)], CI('success'), /live already/],
  ]) assert.throws(() => plan(github(all, more), git(), head), re);
});
test('going back: only to a version that was live, and never touching the database', () => {
  const all = [{ id: 9, env: LIVE, sha: sha('b'), states: ['success'] }, ...good.map((d) => ({ ...d, states: ['inactive', 'success'] }))];
  const p = plan(github(all, CI('success')), git({ 'supabase/migrations': ['x'] }), head, sha('a'));
  assert.deepEqual([p.sha, p.live, p.db], [sha('a'), sha('b'), false]);
  for (const [to, re] of [[sha('b'), /live now/], [sha('c'), /never live/], ['abc', /40/]]) assert.throws(() => plan(github(all, CI('success')), git(), head, to), re);
});

/* ---------- the database's own history ---------- */
test('migrations: what is left to run; an unknown one or a gap stops', () => {
  const f = ['1_a.sql', '2_b.sql', '3_c.sql'];
  assert.deepEqual(pending(f, []), f);
  assert.deepEqual(pending(f, ['1', '2']), ['3_c.sql']);
  assert.deepEqual(pending(f, ['1', '2', '3']), []);
  assert.throws(() => pending(f, ['1', '9']), /not in this version: 9/);
  assert.throws(() => pending(f, ['2']), /comes before/);
  assert.equal(refOf(`https://${'a'.repeat(20)}.supabase.co`), 'a'.repeat(20));
  assert.equal(refOf('https://neto-test.supabase.co'), undefined);
});

/* ---------- from the outside ---------- */
test('the look from the outside: this build, and a database that answers', async () => {
  const v = { version: '1', build: '0123456789ab', sha: sha('a'), target: 'production' };
  const site = (over = {}) => async (url) => {
    const k = ['version.json', 'config.js', 'load_me'].find((x) => url.includes(x)) || 'page';
    const [status, text] = over[k] ?? { page: [200, "BUILD='0123456789ab'"], 'version.json': [200, JSON.stringify(v)], 'config.js': [200, 'const ACC = {"url":"https://p","key":"k"};'], load_me: [401, '{"code":"42501"}'] }[k];
    return { status, text: async () => text };
  };
  const go = (over, want = v) => look('https://x', want, site(over));
  assert.deepEqual(await go(), []);
  assert.match((await go({}, { ...v, sha: sha('b') })).join(), /not 1/);
  assert.match((await go({ page: [200, "BUILD='ffffffffffff'"] })).join(), /does not fit/);
  assert.match((await go({ page: [522, ''] })).join(), /HTTP 522/);
  assert.match((await go({ load_me: [540, 'paused'] })).join(), /database.*540/);
  assert.match((await go({ load_me: [200, 'null'] })).join(), /database/);
  assert.match((await look('', v)).join(), /SITE/);
  const down = await look('https://secret-name', v, async () => { throw new Error('secret-name'); });
  assert.ok(down.length && !down.join().includes('secret-name'));
});

/* ---------- the files ---------- */
const url = (c) => `https://${c.repeat(20)}.supabase.co`;
function dist(change = () => {}) {
  const root = fs.mkdtempSync(path.join(TMP, 'd')),
    put = (f, text) => {
      fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
      fs.writeFileSync(path.join(root, f), text);
    },
    d = (f, text = '') => put('dist-accounts/' + f, text);
  put('accounts.json', JSON.stringify({ production: { url: url('p') }, staging: { url: url('s') } }));
  put('wrangler.jsonc', '// x\n{"name": "neto-pilot"}');
  for (const f of ['admin.html', 'admin.css', 'admin.js', 'recovery.html', 'recovery.js', 'styles.css', 'fonts.css', 'vendor/supabase.js', 'vendor/pdfjs/a.js', 'fonts/a', 'reels/a.mp4']) d(f);
  for (const f of ['config.js', '_headers']) d(f, url('p'));
  d('index.html', `BUILD='0123456789ab' ${url('p')}`);
  d('app.js', "0123456789ab 'neto-session' 'neto-u-' 'neto-m-' 'neto-dev'");
  for (const l of ['he', 'en', 'ar', 'ru', 'am']) d(`lang/${l}.js`, '0123456789ab');
  d('version.json', JSON.stringify({ version: '1', build: '0123456789ab', sha: sha('a'), target: 'production' }));
  change(d, root, put);
  return root;
}
test('before a publish: a missing or big file, the wrong project and a secret are found', () => {
  assert.deepEqual(problems(dist(), 'production'), []);
  for (const [change, re] of [
    [(d, r) => fs.rmSync(path.join(r, 'dist-accounts/lang/am.js')), /missing: lang\/am\.js/],
    [(d) => d('config.js', url('s')), /config\.js is not built for the production/],
    [(d) => d('config.js', url('s') + url('p')), /names the project of the other site/],
    [(d) => d('lang/ru.js', 'ffffffffffff'), /ru\.js is from another build/],
    [(d) => d('reels/big.mp4', Buffer.alloc(25 * 1024 * 1024 + 1)), /big\.mp4 is 25\.0 MiB/],
    [(d) => d('x.js', 'sb_' + 'secret_abcdefghijkl'), /x\.js holds what looks like a secret/],
    [(d) => d('version.json', JSON.stringify({ version: '1-local', build: '0123456789ab', sha: sha('a'), target: 'production' })), /not committed/],
    [(d, r, put) => put('accounts.json', JSON.stringify({ production: { url: url('p') }, staging: { url: url('p') } })), /the same project/],
    [(d, r, put) => put('accounts.json', '{"production":{"url":""}}'), /no project for "production"/],
    [(d) => d('app.js', "0123456789ab 'neto-u-' 'neto-m-' 'neto-dev'"), /'neto-session'/],
  ]) assert.match(problems(dist(change), 'production').join('\n'), re);
  assert.match(problems(dist(), 'staging').join('\n'), /not built for the staging/);
});
test('the checksum sees every byte and every name', () => {
  const a = dist(),
    was = checksum(a);
  assert.equal(checksum(a), was);
  fs.renameSync(path.join(a, 'accounts.json'), path.join(a, 'b.json'));
  assert.notEqual(checksum(a), was);
});
test('the version of a folder without its own history is not that of a repository around it', () => {
  assert.deepEqual([versionOf(path.join(ROOT, 'src')).version, versionOf(path.join(ROOT, 'src')).sha], ['local', null]);
  assert.match(versionOf(ROOT).version, /^\d{4}\.\d\d\.\d\d-[0-9a-f]{7}(-local)?$/);
});

/* ---------- doctor ---------- */
test('doctor: finds what is missing, by names only', () => {
  const conf = { production: { url: url('p'), key: 'sb_publishable_x' }, staging: { url: url('s'), key: 'sb_publishable_y' } };
  const answer = (drop = '') => (p) => {
    if (drop && p === drop) return null;
    const env = p.match(/^environments\/([\w-]+)/)?.[1];
    if (p.includes('/secrets')) return { secrets: (env ? SETUP[env] : ['PILOT_URL']).map((name) => ({ name })) };
    if (p.includes('branch-policies')) return { branch_policies: [{ name: 'main' }] };
    if (env) return { protection_rules: [{ type: 'required_reviewers' }], deployment_branch_policy: {} };
    if (p === 'actions/secrets?per_page=100') return { secrets: [{ name: 'PILOT_URL' }] };
    if (p.startsWith('actions/variables')) return { variables: [{ name: 'PILOT_URL' }, { name: 'STAGING_URL' }] };
    if (p === 'rules/branches/main') return [{ type: 'required_status_checks', parameters: { required_status_checks: [{ context: 'ci-ok' }] } }];
    return null;
  };
  const bad = (ask, c = conf) => setupList(ask, c).filter((r) => !r[1]).map((r) => r[0]);
  assert.deepEqual(bad(answer()), []);
  assert.deepEqual(bad(answer('environments/pilot')), ['סביבה pilot']);
  assert.ok(bad(answer('environments/pilot-db/secrets?per_page=100')).includes('סודות של pilot-db'));
  assert.ok(bad((p) => (p === 'environments/pilot' ? { protection_rules: [], deployment_branch_policy: null } : answer()(p))).includes('אישור ידני ל-pilot'));
  assert.ok(bad(answer(), { ...conf, production: conf.staging }).includes('שני פרויקטים שונים'));
  assert.ok(bad(() => null, { production: {}, staging: {} }).length > 5);
});
// next to a package.json Deno looks only in node_modules, and there is none on Supabase: the function did not start (BOOT_ERROR)
test('every edge function gets its packages from npm', () => {
  const dir = path.join(ROOT, 'supabase/functions');
  for (const f of fs.readdirSync(dir)) {
    assert.ok(!fs.existsSync(path.join(dir, f, 'package.json')), f);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, f, 'deno.json'), 'utf8')).nodeModulesDir, 'none', f);
  }
});
