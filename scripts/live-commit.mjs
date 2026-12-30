// Which commit of the pilot is live: prints it, for the workflows. GitHub notes every run of the job that publishes (its
// environment is "pilot"), so nobody has to write it down. Until the first one: the repository variable PILOT_LIVE, a commit or
// "none". Without an answer it stops (exit 1): a version is never compared with a guess.
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export function liveCommit(ask, first) {
  const list = ask('deployments?environment=pilot&per_page=100'); // newest first
  if (!Array.isArray(list)) throw new Error('GitHub did not say what was published');
  for (const d of list) {
    // a deployment that a newer one replaced is "inactive"; one that failed or was not approved was never a success
    const states = ask(`deployments/${d.id}/statuses?per_page=100`);
    if (!Array.isArray(states)) throw new Error('GitHub did not say how a publish ended');
    if (states[0]?.state === 'success') return d.sha;
  }
  if (list.length === 100 || !/^([0-9a-f]{40}|none)$/.test(first || '')) throw new Error('Nothing was published from here yet: set the variable PILOT_LIVE to the full commit that is live, or to none');
  return first;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const ask = (what) => {
    const r = spawnSync('gh', ['api', `repos/${process.env.GITHUB_REPOSITORY}/${what}`], { encoding: 'utf8' });
    if (r.status) throw new Error(`gh: ${r.stderr}`);
    return JSON.parse(r.stdout);
  };
  try {
    console.log(liveCommit(ask, process.env.PILOT_LIVE));
  } catch (e) {
    console.error(`::error::${e.message}`);
    process.exitCode = 1;
  }
}
