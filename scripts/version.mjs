// version.json: what exactly this build is. Written next to index.html by scripts/copy-public.mjs; the page "about" shows it,
// and a publish is checked by it from the outside (scripts/site-check.mjs). Nothing personal, and no address.
// The number is the day of the commit and the beginning of its tree (all the files): the same content has the same ending,
// also when a merge gave it another commit.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export function versionOf(root, now = new Date()) {
  const git = (...a) => {
    const r = spawnSync('git', a, { cwd: root, encoding: 'utf8' });
    return r.status === 0 ? r.stdout.trim() : '';
  };
  // a copy without its own history (the gate unpacks one) must not take the name of a repository around it
  const sha = fs.existsSync(path.join(root, '.git')) ? git('rev-parse', 'HEAD') : '';
  if (!sha) return { version: 'local', sha: null, tree: null, at: now.toISOString() };
  const tree = git('rev-parse', 'HEAD^{tree}'),
    day = new Date(git('show', '-s', '--format=%cI', 'HEAD')).toISOString().slice(0, 10).replaceAll('-', '.'),
    changed = git('status', '--porcelain') !== '';
  return { version: `${day}-${tree.slice(0, 7)}${changed ? '-local' : ''}`, sha, tree, at: now.toISOString() };
}
export function writeVersion(root, dist, target, now) {
  const build = fs.readFileSync(path.join(dist, 'index.html'), 'utf8').match(/\bBUILD='([0-9a-f]{12})'/)?.[1] ?? null;
  const v = { ...versionOf(root, now), build, target };
  fs.writeFileSync(path.join(dist, 'version.json'), JSON.stringify(v, null, 2) + '\n');
  return v;
}
