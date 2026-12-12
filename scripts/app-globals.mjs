// Top-level names declared across the web app's script files (src/js/**), for ESLint.
// The build joins those files into one block scope, so each file may use the others' names.
import fs from 'node:fs';
import path from 'node:path';
import * as espree from 'espree';

/** Names bound by a declaration pattern: a, {a, b: c}, [d, ...e] */
function bound(p, out) {
  if (!p) return;
  if (p.type === 'Identifier') out.push(p.name);
  else if (p.type === 'ObjectPattern') p.properties.forEach((q) => bound(q.type === 'RestElement' ? q.argument : q.value, out));
  else if (p.type === 'ArrayPattern') p.elements.forEach((q) => bound(q, out));
  else if (p.type === 'RestElement') bound(p.argument, out);
  else if (p.type === 'AssignmentPattern') bound(p.left, out);
}

/** @param {string} root repo root @returns {Record<string, 'writable'>} */
export function appGlobals(root) {
  const names = {};
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (!e.name.endsWith('.js')) continue;
      const ast = espree.parse(fs.readFileSync(p, 'utf8'), { ecmaVersion: 2023, sourceType: 'script' });
      const out = [];
      for (const n of ast.body) {
        if (n.type === 'VariableDeclaration') n.declarations.forEach((d) => bound(d.id, out));
        else if ((n.type === 'FunctionDeclaration' || n.type === 'ClassDeclaration') && n.id) out.push(n.id.name);
      }
      for (const name of out) names[name] = 'writable';
    }
  };
  walk(path.join(root, 'src', 'js'));
  return names;
}
