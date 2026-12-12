/**
 * A tiny reader for the *data* part of src/index.html. It never executes code (no eval, no vm):
 * it tokenizes the text and interprets only literals (objects, arrays, strings, numbers,
 * booleans) and calls to a fixed set of known content helpers. Anything else is an error
 * with a line number, so a new kind of construct in the source can't be silently skipped.
 */

// ---------------------------------------------------------------- tokenizer
function tokenize(src, baseLine = 1) {
  const toks = [];
  let i = 0;
  let line = baseLine;
  const n = src.length;
  const push = (type, value) => toks.push({ type, value, line });
  while (i < n) {
    const c = src[i];
    if (c === '\n') { line++; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (c === '/' && src[i + 1] === '*') {
      const j = src.indexOf('*/', i + 2);
      if (j < 0) throw new Error(`jsdata: unterminated comment at line ${line}`);
      line += (src.slice(i, j).match(/\n/g) || []).length;
      i = j + 2;
      continue;
    }
    if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === "'" || c === '"') {
      let s = '';
      i++;
      while (i < n && src[i] !== c) {
        if (src[i] === '\n') throw new Error(`jsdata: newline in string at line ${line}`);
        if (src[i] === '\\') {
          const e = src[i + 1];
          if (e === 'n') s += '\n';
          else if (e === 't') s += '\t';
          else if (e === 'u') {
            const m = src.slice(i + 2).match(/^\{([0-9a-fA-F]+)\}|^([0-9a-fA-F]{4})/);
            if (!m) throw new Error(`jsdata: bad \\u escape at line ${line}`);
            s += String.fromCodePoint(parseInt(m[1] || m[2], 16));
            i += m[0].length;
          } else s += e;
          i += 2;
          continue;
        }
        s += src[i++];
      }
      if (i >= n) throw new Error(`jsdata: unterminated string at line ${line}`);
      i++;
      push('str', s);
      continue;
    }
    if (c === '`') {
      let s = '';
      i++;
      while (i < n && src[i] !== '`') {
        if (src[i] === '$' && src[i + 1] === '{') throw new Error(`jsdata: template expression at line ${line} is not supported`);
        if (src[i] === '\\') { s += src[i + 1]; i += 2; continue; }
        if (src[i] === '\n') line++;
        s += src[i++];
      }
      i++;
      push('str', s);
      continue;
    }
    const num = src.slice(i).match(/^\d+(\.\d+)?/);
    if (num) { push('num', Number(num[0])); i += num[0].length; continue; }
    const id = src.slice(i).match(/^[A-Za-z_$][\w$]*/);
    if (id) { push('id', id[0]); i += id[0].length; continue; }
    if (src.startsWith('=>', i)) { push('punct', '=>'); i += 2; continue; }
    push('punct', c);
    i++;
  }
  push('eof', null);
  return toks;
}

// ---------------------------------------------------------------- parser / interpreter
export function readData(src, { helpers, baseLine = 1 }) {
  const t = tokenize(src, baseLine);
  let p = 0;
  const peek = () => t[p];
  const next = () => t[p++];
  const fail = (msg, tok = peek()) => { throw new Error(`jsdata: ${msg} at line ${tok.line} (got ${tok.type} ${JSON.stringify(tok.value)})`); };
  const expect = (v) => { const k = next(); if (k.value !== v) fail(`expected "${v}"`, k); return k; };
  const isP = (v) => peek().type === 'punct' && peek().value === v;

  function value() {
    const k = peek();
    if (k.type === 'punct' && k.value === '-' && t[p + 1].type === 'num') { next(); return -next().value; }
    if (k.type === 'str' || k.type === 'num') return next().value;
    if (k.type === 'punct' && k.value === '[') return array();
    if (k.type === 'punct' && k.value === '{') return object();
    if (k.type === 'id') {
      if (k.value === 'true') { next(); return true; }
      if (k.value === 'false') { next(); return false; }
      if (k.value === 'null') { next(); return null; }
      next();
      if (!isP('(')) fail(`unknown identifier "${k.value}"`, k);
      const fn = helpers[k.value];
      if (!fn) fail(`unknown function "${k.value}"`, k);
      next();
      const args = [];
      while (!isP(')')) { args.push(value()); if (isP(',')) next(); }
      next();
      return fn(...args);
    }
    return fail('unexpected token');
  }
  function array() {
    expect('[');
    const a = [];
    while (!isP(']')) { a.push(value()); if (isP(',')) next(); }
    next();
    return a;
  }
  function object() {
    expect('{');
    const o = {};
    while (!isP('}')) {
      const k = next();
      if (k.type !== 'id' && k.type !== 'str') fail('object key expected', k);
      expect(':');
      o[k.value] = value();
      if (isP(',')) next();
    }
    next();
    return o;
  }
  /** skip one statement (balanced brackets) up to ';' or a newline-level end */
  function skipStatement() {
    let depth = 0;
    while (peek().type !== 'eof') {
      const k = next();
      if (k.type === 'punct' && '([{'.includes(k.value)) depth++;
      if (k.type === 'punct' && ')]}'.includes(k.value)) depth--;
      if (depth === 0 && k.type === 'punct' && k.value === ';') return;
    }
  }

  const decls = {};
  const statements = [];
  while (peek().type !== 'eof') {
    const k = peek();
    if (k.type === 'id' && k.value === 'const') {
      next();
      const name = next().value;
      expect('=');
      if (name in helpers) { statements.push(`helper ${name}`); skipStatement(); continue; }
      decls[name] = value();
      if (isP(';')) next();
      statements.push(`const ${name}`);
      continue;
    }
    if (k.type === 'id' && k.value === 'Object' && t[p + 1].value === '.' && t[p + 2].value === 'assign') {
      p += 3;
      expect('(');
      const target = next().value;
      if (!(target in decls)) fail(`Object.assign target "${target}" not declared`);
      expect(',');
      Object.assign(decls[target], value());
      expect(')');
      if (isP(';')) next();
      statements.push(`assign ${target}`);
      continue;
    }
    if (k.type === 'id' && t[p + 1].value === '.' && t[p + 2].value === 'forEach') {
      statements.push(`skip ${k.value}.forEach`);
      skipStatement();
      continue;
    }
    fail('unsupported statement');
  }
  return { decls, statements };
}
