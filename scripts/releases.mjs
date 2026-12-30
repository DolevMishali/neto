// What was tested and what is live, as GitHub remembers it. The workflows write a record (a GitHub "deployment") only after
// the check from the outside passed, so nobody has to write anything down, and a failed publish leaves no record:
//   staging-tested  this content (tree) went up on the test site and passed there
//   pilot-live      this commit is the live site; the newest one counts, also after going back
//   pilot-db-live   the database and the admin function are those of this commit
// Records are read only if a workflow wrote them. Without an answer from GitHub everything stops: never a guess.
//   node scripts/releases.mjs live|db                 prints the commit, or none
//   node scripts/releases.mjs tested <tree>           exit 1 = this content was not tested
//   node scripts/releases.mjs was-live <commit>       exit 1 = it was never live
//   node scripts/releases.mjs record <name> <commit> [tree]
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const TESTED = 'staging-tested',
  LIVE = 'pilot-live',
  DB = 'pilot-db-live';
const NAMES = [TESTED, LIVE, DB];

// ask(path) -> parsed answer of GitHub. Records that ended well, newest first; one replaced by a newer is "inactive".
export function records(ask, name) {
  const list = ask(`deployments?environment=${name}&per_page=100`);
  if (!Array.isArray(list)) throw new Error('GitHub did not say what was published');
  return {
    whole: list.length < 100,
    // read one by one, as each costs a request
    *[Symbol.iterator]() {
      for (const d of list) {
        if (d.creator?.login !== 'github-actions[bot]') continue;
        const states = ask(`deployments/${d.id}/statuses?per_page=100`);
        if (!Array.isArray(states)) throw new Error('GitHub did not say how a publish ended');
        const payload = typeof d.payload === 'string' && d.payload ? JSON.parse(d.payload) : d.payload || {};
        if (states.some((s) => s.state === 'success')) yield { sha: d.sha, tree: payload.tree, at: d.created_at };
      }
    },
  };
}
export function newest(ask, name) {
  const all = records(ask, name);
  for (const r of all) return r.sha;
  if (!all.whole) throw new Error(`No good record among the last 100 of ${name}`);
  return 'none';
}
export const find = (ask, name, ok) => {
  for (const r of records(ask, name)) if (ok(r)) return r;
  return null;
};
export function record(ask, name, sha, tree) {
  if (!NAMES.includes(name) || !/^[0-9a-f]{40}$/.test(sha || '')) throw new Error('record <name> <full commit> [tree]');
  const d = ask('deployments', { ref: sha, environment: name, auto_merge: false, required_contexts: [], production_environment: name !== TESTED, payload: tree ? { tree } : {} });
  if (!d?.id) throw new Error('GitHub did not take the record');
  const s = ask(`deployments/${d.id}/statuses`, { state: 'success', auto_inactive: true });
  if (s?.state !== 'success') throw new Error('GitHub did not take the record');
}
export const github = (repo) => (what, body) => {
  const r = spawnSync('gh', ['api', `repos/${repo}/${what}`, ...(body ? ['--method', 'POST', '--input', '-'] : [])], { encoding: 'utf8', input: body && JSON.stringify(body) });
  if (r.status) throw new Error(`gh: ${(r.stderr || '').trim() || 'not available'}`);
  return JSON.parse(r.stdout);
};
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [what, a, b, c] = process.argv.slice(2),
    ask = github(process.env.GITHUB_REPOSITORY);
  try {
    if (what === 'live') console.log(newest(ask, LIVE));
    else if (what === 'db') console.log(newest(ask, DB));
    else if (what === 'tested') {
      if (!a || !find(ask, TESTED, (r) => r.tree === a)) throw new Error('This content was not tested on the test site: npm run preview');
    } else if (what === 'was-live') {
      if (!a || !find(ask, LIVE, (r) => r.sha === a)) throw new Error('This commit was never live');
    } else if (what === 'record') record(ask, a, b, c);
    else throw new Error('live | db | tested <tree> | was-live <commit> | record <name> <commit> [tree]');
  } catch (e) {
    console.error(`::error::${e.message}`);
    process.exitCode = 1;
  }
}
