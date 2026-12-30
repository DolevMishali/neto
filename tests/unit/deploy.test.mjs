// The automatic publish of the pilot (.github/workflows/deploy-pilot.yml) must stay tied to CI, to the tested commit, and
// away from the database.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8').replace(/\r/g, '');
const ci = read('.github/workflows/ci.yml');
const pilot = read('.github/workflows/deploy-pilot.yml');
const code = pilot.replace(/^\s*#.*$/gm, '');

test('it follows the CI workflow, by its real name, for a push to main only', () => {
  const name = ci.match(/^name: (.+)$/m)[1];
  assert.match(code, new RegExp(`^on:\\n  workflow_run:\\n    workflows: \\[${name}\\]\\n    types: \\[completed\\]\\n    branches: \\[main\\]\\n\\n`, 'm'));
  assert.match(ci, /^on:\n {2}push:\n {4}branches: \[main\]/m);
  for (const c of ["vars.PILOT_AUTO == 'on'", "conclusion == 'success'", "event == 'push'", "head_branch == 'main'", 'head_repository.full_name == github.repository']) assert.ok(code.includes(c), c);
});

test('every checkout is the commit CI tested, and main is asked again right before publishing', () => {
  assert.match(code, /SHA: \$\{\{ github\.event\.workflow_run\.head_sha \}\}/);
  const checkouts = code.match(/actions\/checkout@.*\n.*/g);
  assert.ok(checkouts.length === 2 && checkouts.every((c) => c.includes("ref: '${{ env.SHA }}'")));
  assert.ok(!/GITHUB_SHA|github\.sha/.test(code)); // in this event that is the newest main, not the tested commit
  const step = code.slice(code.indexOf('- name: Publish'));
  assert.ok(step.indexOf('commits/main') > 0 && step.indexOf('commits/main') < step.indexOf('deploy --message'));
});

test('read rights only, the token only in the guarded job, and no way to the database', () => {
  assert.match(code, /^permissions:\n {2}contents: read\n {2}deployments: read( #.*)?\n\n/m);
  assert.equal(code.match(/permissions:/g).length, 1);
  const [build, publish] = code.split('\n  publish:\n');
  assert.ok(!build.includes('secrets.') && publish.includes('environment: pilot'));
  assert.ok(!/supabase (db|functions|link|login|migration)|psql|SERVICE_ROLE|sb_secret/i.test(code));
});
