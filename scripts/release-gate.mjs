// Can this version go up next to the one that is live? (docs/release.md)
//   npm run release:gate -- --live <commit>     the commit that is live
//   npm run release:gate -- --live none         nothing to compare with: only this version next to a copy of itself
// Two answers only: it passes (exit 0) or it stops (exit 1). There is no list of failures that are let through, and nobody can
// confirm one away. A live version that can't live with this one is stopped in the database instead (private.client.min_v).
// Made-up people on this computer only; nothing is sent or published. Leaves a build for the made-up project in dist-accounts/.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export class Stop extends Error {}
const PARTS = 4;
const MOCK = { NETO_SUPABASE_URL: 'https://neto-test.supabase.co', NETO_SUPABASE_KEY: 'sb_publishable_test' };
// another project or name signs everybody out (the test site's project may change)
const FIXED = { 'accounts.json': (t) => JSON.stringify(JSON.parse(t).production), 'wrangler.jsonc': (t) => t };
const termsOf = (text) => text.match(/ACC_TERMS = '([^']+)'/)?.[1];

// io: sh(command, {cwd}) -> {code, out}; job(command, {cwd, env}) -> the same, later; say(text). Stand-ins in the tests.
const io = {
  say: (t) => console.log(t),
  sh(cmd, { cwd } = {}) {
    const r = spawnSync(cmd, { cwd, shell: true, encoding: 'utf8', maxBuffer: 1 << 28 });
    return { code: r.status ?? 1, out: r.status ? (r.stdout || '') + (r.stderr || '') : r.stdout };
  },
  job: (cmd, { cwd, env } = {}) =>
    new Promise((done) => {
      const p = spawn(cmd, { cwd, env: { ...process.env, PYTHONIOENCODING: 'utf-8', ...env }, shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
      let out = '';
      for (const s of [p.stdout, p.stderr]) s.setEncoding('utf8').on('data', (x) => (out += x));
      p.on('error', (e) => done({ code: 1, out: e.message })).on('close', (code) => done({ code: code ?? 1, out }));
    }),
};

export function guards(git, live) {
  const show = (c, f) => git(`show ${c}:${f}`);
  if (!/^[0-9a-f]{7,40}$/.test(live || '') || git(`cat-file -t ${live}`, true) !== 'commit') throw new Stop('Which commit is live? --live <commit>');
  for (const [f, part] of Object.entries(FIXED))
    if (part(show(live, f)) !== part(show('HEAD', f))) throw new Stop(`${f} changed. That can sign everybody out: it needs a plan of its own, not a release.`);
  const [was, now] = [live, 'HEAD'].map((c) => termsOf(show(c, 'src/js/account/client.js')));
  if (!now || was !== now) throw new Stop(`The terms version changed (${was} -> ${now}), so everybody would be asked again. That needs a plan of its own.`);
}
// Every scenario ran, none failed, and the exit codes say the same. Anything else stops.
export function verdict(outs) {
  const res = outs.map((o, i) => {
    try {
      return JSON.parse(o.out.match(/^RESULT (.+)$/m)[1]);
    } catch {
      throw new Stop(`Two versions side by side, part ${i + 1}: it did not finish\n${o.out.trim().slice(-1500)}`);
    }
  });
  const bad = res.flatMap((x) => x.failures);
  if (bad.length) throw new Stop(`Two versions side by side:\n  ${bad.map((x) => x.join(' | ')).join('\n  ')}`);
  const ran = new Set(res.flatMap((x) => x.ran)),
    all = res[0].all,
    missing = all.filter((x) => !ran.has(x));
  if (!all.length || missing.length) throw new Stop(`Two versions side by side: not every scenario ran: ${missing.join(', ')}`);
  const i = outs.findIndex((o) => o.code !== 0);
  if (i >= 0) throw new Stop(`Two versions side by side, part ${i + 1}: exit code ${outs[i].code} after a clean result\n${outs[i].out.trim().slice(-800)}`);
  return all.length;
}
export async function gate(root, live, use = io) {
  const git = (args, soft) => {
    const r = use.sh('git ' + args, { cwd: root });
    if (r.code && !soft) throw new Stop(`git ${args.split(' ')[0]} failed:\n${r.out.trim().slice(-600)}`);
    return r.out.trim();
  };
  const run = async (cmd, env, cwd = root) => {
    const t = Date.now(),
      x = await use.job(cmd, { cwd, env });
    if (x.code) throw new Stop(`FAILED (exit ${x.code}): ${cmd}\n${x.out.trim().slice(-1500)}`);
    use.say(`  ok ${Math.round((Date.now() - t) / 1000)}s  ${cmd}`);
    return x.out;
  };
  // all are let finish, so no process is left behind
  const together = async (jobs) => {
    const done = await Promise.allSettled(jobs),
      bad = done.filter((x) => x.status === 'rejected');
    if (bad.length) throw new Stop(bad.map((x) => x.reason.message).join('\n\n'));
    return done.map((x) => x.value);
  };
  const none = live === 'none';
  if (!none) guards(git, live);
  const old = none ? null : fs.mkdtempSync(path.join(os.tmpdir(), 'neto-live-'));
  try {
    let mode = 'none';
    if (old) {
      git(`archive --format=tar -o "${path.join(old, 'live.tar')}" ${live} i18n src scripts public accounts.json supabase`);
      await run('tar -xf live.tar', undefined, old);
      const [db] = await together([run(`node tests/compat/schema.mjs "${old}"`), run(`node tests/compat/state.mjs "${old}"`)]);
      mode = db.match(/^LIVE (together|stopped)$/m)?.[1];
      if (!mode) throw new Stop('The database check gave no result');
      use.say(`  ${db.match(/^SCHEMA \w+$/m)?.[0]}\n  the live version ${mode === 'stopped' ? 'can no longer save once the new migration is in: it is asked to reload' : 'goes on next to this one'}`);
      fs.cpSync(path.join(root, 'node_modules/@supabase/supabase-js'), path.join(old, 'node_modules/@supabase/supabase-js'), { recursive: true });
      await run('python i18n/build.py --accounts && node scripts/copy-public.mjs --accounts', MOCK, old);
    }
    fs.rmSync(path.join(root, 'dist-accounts'), { recursive: true, force: true });
    await run('npm run build:accounts', MOCK);
    const dist = old ? `"${path.join(old, 'dist-accounts')}"` : 'none',
      t = Date.now();
    const [outs] = await together([
      Promise.all(Array.from({ length: PARTS }, (_, i) => use.job(`python tests/e2e_transition.py ${dist} ${mode} ${i + 1}/${PARTS}`, { cwd: root }))),
      // there and back again: only for two versions that can live together
      ...(mode === 'together' ? [run(`python tests/e2e_upgrade.py ${dist}`)] : []),
    ]);
    const n = verdict(outs);
    use.say(`  ok ${Math.round((Date.now() - t) / 1000)}s  ${n} scenarios of two versions side by side\n\nPASSED${none ? ' (not compared with a live version)' : ` next to ${live.slice(0, 7)}`}`);
  } finally {
    if (old) fs.rmSync(old, { recursive: true, force: true });
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [flag, live, ...more] = process.argv.slice(2);
  try {
    if (flag !== '--live' || !live || more.length) throw new Stop('Use: npm run release:gate -- --live <commit that is live, or none>');
    await gate(path.dirname(import.meta.dirname), live);
  } catch (e) {
    console.error(e instanceof Stop ? `\nSTOPPED. ${e.message}` : e);
    process.exitCode = 1;
  }
}
