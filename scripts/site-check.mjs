// Is it up? From the outside, as a phone sees it: the site, and the database behind it. Reads only, signs nobody in.
//   node scripts/site-check.mjs                            the site and its database answer
//   node scripts/site-check.mjs <version.json> [--wait]    and the site serves exactly that build
// SITE: the address (a secret in GitHub, as the logs of a public repository are public). It is never printed.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const get = async (use, url, o) => {
  try {
    const r = await use(url, { ...o, signal: AbortSignal.timeout(20000), cache: 'no-store' });
    return { status: r.status, text: await r.text() };
  } catch {
    return { status: 0, text: '' }; // the reason may hold the address
  }
};
const parse = (t) => {
  try {
    return JSON.parse(t);
  } catch {
    return null;
  }
};
// the problems, in words; none = all is well
export async function look(site, want, use = fetch) {
  if (!/^https?:\/\/[^/]+$/.test(site || '')) return ['SITE is not set (https://..., without / at the end)'];
  const bad = [],
    page = await get(use, `${site}/?check=${Date.now()}`),
    v = parse((await get(use, `${site}/version.json?check=${Date.now()}`)).text),
    build = page.text.match(/\bBUILD='([0-9a-f]{12})'/)?.[1];
  if (page.status !== 200 || !build) return [`the site does not answer (HTTP ${page.status})`];
  if (!v?.build || v.build !== build) bad.push('version.json does not fit the page');
  if (want && (v?.build !== want.build || v?.sha !== want.sha || v?.target !== want.target)) bad.push(`the site serves ${v?.version ?? 'another build'}, not ${want.version}`);
  // without signing in the database must answer "not allowed", which only a database that works can say
  const conf = parse((await get(use, `${site}/config.js`)).text.match(/^const ACC = (\{.*\});/)?.[1]);
  if (!conf?.url) return [...bad, 'config.js does not name a database'];
  const db = await get(use, `${conf.url}/rest/v1/rpc/load_me`, { method: 'POST', headers: { apikey: conf.key, 'content-type': 'application/json' }, body: '{}' });
  if (parse(db.text)?.code !== '42501') bad.push(`the database does not answer as it should (HTTP ${db.status}). Is the project paused?`);
  return bad;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2),
    file = args.find((a) => !a.startsWith('--')),
    want = file && JSON.parse(fs.readFileSync(file, 'utf8'));
  let bad = [];
  for (let i = args.includes('--wait') ? 9 : 1; i > 0; i--) {
    bad = await look(process.env.SITE, want);
    if (!bad.length) break;
    if (i > 1) await new Promise((r) => setTimeout(r, 10000));
  }
  bad.forEach((b) => console.error(`::error::${b}`));
  if (!bad.length) console.log(want ? `live: ${want.version}` : 'the site and the database answer');
  process.exitCode = bad.length ? 1 : 0;
}
