/**
 * The web app's script as one text: the files src/index.html lists in <script src> tags,
 * concatenated in load order. Mirrors i18n/srcload.py (the web build); keep the two in step.
 */
import fs from 'node:fs';
import path from 'node:path';

const read = (p) => {
  const t = fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
  return t.endsWith('\n') ? t : t + '\n';
};

/** @param {string} root repo root  @returns {{files: string[], text: string}} */
export function loadScript(root) {
  const src = path.join(root, 'src');
  const html = read(path.join(src, 'index.html'));
  const files = [...html.matchAll(/<script src="([\w./-]+\.js)"><\/script>/g)].map((m) => m[1]);
  if (!files.length) throw new Error('srcload: no <script src> tags in src/index.html');
  return { files, text: files.map((f) => read(path.join(src, f))).join('') };
}
