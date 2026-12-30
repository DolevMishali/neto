// The feature switches kept in the database must be the app's own routes: a renamed route would leave a dead switch.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

test('every tool in the router has a feature switch, and every switch has a screen', () => {
  const sql = readdirSync(new URL('../../supabase/migrations/', import.meta.url)).sort().map((f) => read('supabase/migrations/' + f)).join('\n');
  const keys = [...sql.matchAll(/insert into public\.features[^;]*;/g)].flatMap((s) => [...s[0].matchAll(/^\s*\('([\w-]+)'/gm)].map((m) => m[1]));
  const tools = [...read('src/js/app/router.js').matchAll(/'(tool-\w+)':/g)].map((m) => m[1]);
  assert.ok(tools.length > 10);
  assert.deepEqual([...keys].sort(), [...tools, 'reels', 'class'].sort());
});

test('the app and the admin function store user names and passwords the same way', async () => {
  const { DOMAIN, PASS } = await import('../../supabase/functions/admin/handler.js');
  const client = read('src/js/account/client.js');
  assert.ok(client.includes(`ACC_DOMAIN = '${DOMAIN}'`) && client.includes(`ACC_PASS = '${PASS}'`));
});
