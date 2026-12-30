// The release gate (scripts/release-gate.mjs) and which commit is live (scripts/live-commit.mjs), with stand-ins.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { liveCommit } from '../../scripts/live-commit.mjs';
import { gate, guards, verdict } from '../../scripts/release-gate.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const LIVE = 'a'.repeat(40);
const result = (ran, failures = [], all = ['s1', 's2', 's3']) => `noise\nRESULT ${JSON.stringify({ all, ran, failures })}\n`;
const ok = (...ran) => ({ code: 0, out: result(ran) });

test('two versions side by side: only a whole and clean result passes', () => {
  assert.equal(verdict([ok('s1', 's3'), ok('s2')]), 3);
  const bad = [['s1', 'points', '16 instead of 26']];
  for (const [outs, re] of [
    [[{ code: 1, out: result(['s1', 's2', 's3'], bad) }], /s1 \| points \| 16/],
    [[{ code: 0, out: result(['s1', 's2', 's3'], bad) }], /s1 \| points/],
    [[ok('s1')], /not every scenario ran: s2, s3/],
    [[{ code: 0, out: result([], [], []) }], /not every/],
    [[ok('s1', 's2', 's3'), { code: 1, out: 'Traceback' }], /part 2: it did not finish/],
    [[{ code: 0, out: '' }], /did not finish/],
    [[{ code: 1, out: 'RESULT {"all": ["s1"], "ran"' }], /did not finish/],
    [[{ code: 1, out: result(['s1', 's2', 's3']) }], /exit code 1 after a clean result/],
  ]) assert.throws(() => verdict(outs), re);
});

test('another project, name or terms stop a release', () => {
  const files = { 'accounts.json': 'x', 'wrangler.jsonc': 'y', terms: "ACC_TERMS = '2027-01-01'" };
  const git = (now) => (a) => {
    if (a.startsWith('cat-file')) return a.endsWith(LIVE) ? 'commit' : '';
    const [, c, f] = a.match(/ (\w+):(.+)$/),
      all = c === 'HEAD' ? { ...files, ...now } : files;
    return all[f] ?? all.terms;
  };
  guards(git({}), LIVE);
  assert.throws(() => guards(git({}), undefined), /--live/);
  assert.throws(() => guards(git({}), '0123456'), /--live/);
  assert.throws(() => guards(git({}), 'HEAD; x'), /--live/);
  assert.throws(() => guards(git({ 'accounts.json': 'z' }), LIVE), /accounts\.json changed/);
  assert.throws(() => guards(git({ terms: "ACC_TERMS = '2028-01-01'" }), LIVE), /terms version/);
});

test('contract: the whole gate asks for every part, and any part that is not clean stops it', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'neto-gate-test-'));
  fs.mkdirSync(path.join(root, 'node_modules/@supabase/supabase-js'), { recursive: true });
  const clean = [ok('s1'), ok('s2'), ok('s3'), ok()];
  const go = async (live, { db = 'SCHEMA abc\nLIVE together\n', outs = clean, fails = '' } = {}) => {
    const asked = [];
    const use = {
      say() {},
      sh: (c) => ({ code: 0, out: c.includes('cat-file') ? 'commit' : c.includes('show') ? "ACC_TERMS = '1'" : 'same' }),
      job: async (c) => {
        asked.push(c.replace(/"[^"]+"/, 'LIVE'));
        if (fails && c.includes(fails)) return { code: 1, out: 'broken' };
        if (c.includes('schema.mjs')) return { code: 0, out: db };
        const n = c.match(/e2e_transition\.py .* (\d)\/4$/)?.[1];
        return n ? outs[n - 1] : { code: 0, out: '' };
      },
    };
    await gate(root, live, use);
    return asked;
  };
  try {
    const a = await go(LIVE);
    for (const c of ['tests/compat/state.mjs', 'e2e_upgrade.py', ...[1, 2, 3, 4].map((n) => `e2e_transition.py LIVE together ${n}/4`)]) assert.ok(a.some((x) => x.includes(c)), c);
    const b = await go(LIVE, { db: 'SCHEMA abc\nLIVE stopped\n' });
    assert.ok(b.some((x) => x.includes('LIVE stopped 1/4')) && !b.some((x) => x.includes('e2e_upgrade')));
    const none = await go('none');
    assert.ok(none.some((x) => x.includes('e2e_transition.py none none 1/4')) && !none.some((x) => x.includes('schema')));
    await assert.rejects(go(LIVE, { db: 'SCHEMA abc\n' }), /gave no result/);
    for (const f of ['schema.mjs', 'state.mjs', 'build:accounts', 'e2e_upgrade']) await assert.rejects(go(LIVE, { fails: f }), /FAILED/, f);
    await assert.rejects(go(LIVE, { outs: [clean[0], clean[1], { code: 1, out: result(['s3'], [['s3', 'lesson', 'lost']]) }, ok()] }), /s3 \| lesson/);
    await assert.rejects(go(LIVE, { outs: [clean[0], clean[1], ok(), ok()] }), /not every scenario ran: s3/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('the scenarios that once stopped a release are in the gate', () => {
  const source = fs.readFileSync(path.join(ROOT, 'tests/e2e_transition.py'), 'utf8');
  for (const n of ['eq-old', 'lost-old-eq', 'ended-minor-sent', 'reload-lost', 'reload-lost-more', 'reload-lost-minor', 'reload-unsent-minor', 'stop-next', 'stop-next-lost', 'stop-next-minor', 'stop-live']) assert.ok(source.includes(`    '${n}':`), n);
});

test('which commit is live: the last publish that succeeded, or the first one by hand; never a guess', () => {
  const states = { 3: ['failure', 'in_progress'], 2: ['success'], 1: ['inactive', 'success'] };
  const ask = (ids) => (what) => (what.startsWith('deployments?') ? ids.map((id) => ({ id, sha: `sha${id}` })) : states[what.match(/\/(\d)\//)[1]].map((state) => ({ state })));
  assert.equal(liveCommit(ask([3, 2, 1]), LIVE), 'sha2');
  assert.equal(liveCommit(ask([3]), LIVE), LIVE);
  assert.equal(liveCommit(ask([]), 'none'), 'none');
  for (const first of [undefined, '', 'main', 'abc1234']) assert.throws(() => liveCommit(ask([]), first), /PILOT_LIVE/);
  assert.throws(() => liveCommit(() => ({ message: 'no' }), LIVE), /did not say/);
});
