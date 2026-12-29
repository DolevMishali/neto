// The rules of the short game on the home page: every board can be finished, rounds change, coins are earned and get a star,
// and every line of its content is short enough, unique and tied to a real topic and figure.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { suite, test } from 'node:test';
import { loadApp } from './load.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const html = fs.readFileSync(path.join(ROOT, 'src/index.html'), 'utf8');
const FILES = [
  ...[...html.matchAll(/<script src="js\/(content\/[^"]+)"/g)].map((m) => m[1]),
  ...['rates.js', 'calc.js', 'dates.js', 'path.js', 'play.js'].map((f) => 'lib/' + f),
];
const G = loadApp(
  ['lib/play.js', 'content/play.js'],
  'PLAY,PLAY_NUM,PLAY_BOARDS,PLAY_KINDS,PLAY_GAP,playFree,playDeal,playPairs,playCards,playNums,playLines,playWorlds,playNew,playNext,playSeen,playPick,playAmounts,playMark,playWould,playPart,playPartMark,playCoins,playSlots'.split(','),
);
const all = () => true;
// a repeatable random source
const seeded = (s) => () => {
  s = (s * 1103515245 + 12345) % 2147483648;
  return s / 2147483648;
};

suite('play: boards', () => {
  test('each board has an even number of tiles, three columns, and grows with difficulty', () => {
    const sizes = Array.from(G.PLAY_BOARDS, (b) => b.length);
    assert.deepEqual(sizes, [8, 10, 14, 16, 18]);
    for (const b of G.PLAY_BOARDS) for (const [x, y] of b) assert.ok(x >= 0 && x <= 2 && y >= 0 && y <= 3);
  });
  test('any order of right moves finishes any board', () => {
    G.PLAY_BOARDS.forEach((b, t) => {
      for (let s = 1; s <= 200; s++) {
        const rnd = seeded(s * 7 + t),
          at = G.playDeal(b, rnd),
          gone = {};
        for (let left = b.length / 2; left; left--) {
          const free = Array.from(G.playFree(b, gone));
          const pairs = free.flatMap((i) => free.filter((j) => j > i && at[i][0] === at[j][0]).map((j) => [i, j]));
          assert.ok(pairs.length, `board ${t}, seed ${s}: stuck with ${left} pairs left`);
          const [i, j] = pairs[Math.floor(rnd() * pairs.length)];
          assert.notEqual(at[i][1], at[j][1]);
          gone[i] = gone[j] = true;
        }
      }
    });
  });
  test('a tile under another cannot be taken until that one is gone', () => {
    const b = G.PLAY_BOARDS[1],
      top = b.findIndex((t) => t[2] === 1);
    assert.ok(!G.playFree(b, {}).includes(0));
    assert.ok(G.playFree(b, { [top]: true }).includes(0));
  });
});

suite('play: which round is next', () => {
  const worlds = () => ['work', 'save', 'home'],
    T = 1.8e12;
  test('the first round of all is the easiest pairs board', () => {
    const n = G.playNext(G.playNew(), worlds, T, false);
    assert.deepEqual([n.kind, n.tier, n.w, n.visit], ['pairs', 0, 'work', true]);
  });
  test('rounds of one visit change game and get harder, up to a limit', () => {
    const g = { ...G.playNew(), v: 1, at: T },
      seen = [];
    for (let run = 1; run < 8; run++) seen.push(G.playNext({ ...g, run }, worlds, T + 60e3, true));
    assert.deepEqual(seen.map((n) => n.kind).slice(0, 4), ['pairs', 'sort', 'order', 'pairs']);
    assert.ok(seen.every((n, i) => n.tier <= 4 && (!i || n.tier >= seen[i - 1].tier) && !n.visit));
    assert.ok(seen.filter((n) => n.kind === 'order').every((n) => n.w === 'num'));
  });
  test('coming back, after a while or in another part of the day, opens with another game', () => {
    let g = { ...G.playNew(), v: 1, run: 3, at: T };
    const first = G.playNext(G.playNew(), worlds, T, false).kind,
      later = G.playNext(g, worlds, T + G.PLAY_GAP + 1, true),
      evening = G.playNext(g, worlds, T + 60e3, false);
    assert.ok(later.visit && evening.visit);
    assert.notEqual(later.kind, first);
    assert.equal(evening.kind, later.kind);
    g = { ...g, v: later.v, run: 1, at: T };
    assert.notEqual(G.playNext(g, worlds, T + G.PLAY_GAP + 1, true).kind, later.kind);
  });
  test('the player can choose any game at any time; one never played before stays easier', () => {
    const g = { ...G.playNew(), v: 1, run: 6, at: T };
    G.playPairs('work', () => true).forEach((x) => G.playMark(g, x.k, true, '2026-12-28'));
    assert.deepEqual(Array.from(G.PLAY_KINDS, (k) => G.playSeen(g, k)), [true, false, false]);
    for (const k of G.PLAY_KINDS)
      for (const part of [true, false]) {
        const n = G.playNext(g, worlds, T + 60e3, part, k);
        assert.equal(n.kind, k);
        assert.equal(n.w, k === 'order' ? 'num' : 'work');
        assert.equal(n.tier, !part ? 1 : k === 'pairs' ? 4 : 2);
      }
    G.playMark(g, 'num:n0', false, '2026-12-28');
    G.playMark(g, 'work:s1', true, '2026-12-28');
    assert.ok(G.playSeen(g, 'order') && G.playSeen(g, 'sort'));
  });
  test('the parts of the day, and the first round of each', () => {
    assert.deepEqual([4, 5, 11, 12, 16, 17, 23, 0].map(G.playPart), [2, 0, 0, 1, 1, 2, 2, 2]);
    const g = G.playNew();
    assert.equal(G.playPartMark(g, '2026-12-28', 0), true);
    assert.equal(G.playPartMark(g, '2026-12-28', 0), false);
    assert.equal(G.playPartMark(g, '2026-12-28', 2), true);
    assert.equal(g.pm, 5);
    assert.equal(G.playPartMark(g, '2026-12-29', 2), true);
    assert.equal(g.pm, 4);
  });
});

suite('play: what was learned', () => {
  test('a coin is earned on a right first time, and gets its star only on another day', () => {
    const g = G.playNew();
    assert.equal(G.playMark(g, 'work:p0', false, '2026-12-28'), 0);
    assert.equal(g.miss['work:p0'], 1);
    assert.equal(G.playWould(g, 'work:p0', '2026-12-28'), 1);
    assert.equal(G.playMark(g, 'work:p0', true, '2026-12-28'), 1);
    assert.equal(g.miss['work:p0'], undefined);
    assert.equal(G.playMark(g, 'work:p0', true, '2026-12-28'), 0);
    assert.equal(G.playMark(g, 'work:p0', true, '2026-12-29'), 2);
    assert.equal(G.playMark(g, 'work:p0', true, '2026-12-30'), 0);
    assert.equal(G.playCoins(g, 'work', all)[0], 2);
  });
  test('in the jar a place never goes back as more is learned, so whoever has coins keeps every one of them', () => {
    const g = G.playNew(),
      rnd = seeded(5),
      lines = G.playLines('work', all);
    let was = Array.from(G.playSlots(G.playCoins(g, 'work', all)));
    for (let i = 0; i < 120; i++) {
      const x = lines[Math.floor(rnd() * lines.length)];
      G.playMark(g, x.k, rnd() > 0.2, `2026-12-${String(1 + Math.floor(i / 10)).padStart(2, '0')}`);
      const now = Array.from(G.playSlots(G.playCoins(g, 'work', all)));
      assert.ok(now.every((v, j) => v >= was[j]) && now.length === lines.length);
      assert.equal(now.filter(Boolean).length, Object.keys(g.k).length);
      was = now;
    }
    assert.ok(was.includes(2));
  });
  test('missed lines come back first, then new ones, then those that can get a star', () => {
    const g = G.playNew(),
      lines = G.playPairs('work', all);
    lines.forEach((x) => G.playMark(g, x.k, true, '2026-12-27'));
    delete g.k['work:p4'];
    g.miss['work:p7'] = 1;
    G.playMark(g, 'work:p1', true, '2026-12-28');
    const got = Array.from(G.playPick(lines, 9, g, '2026-12-28', seeded(3)), (x) => x.k);
    assert.deepEqual(got.slice(0, 2), ['work:p7', 'work:p4']);
    assert.ok(!got.includes('work:p1'), 'a line that is starred today comes last');
  });
});

suite('play: style', () => {
  const css = fs.readFileSync(path.join(ROOT, 'src/styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  test('every rule of the game starts with .play or a name of its own, so none reaches another screen (the splash once got a card behind its logo)', () => {
    // the game's own classes: those its scripts put in markup or toggle, and no other script has
    const files = [...html.matchAll(/<script src="js\/([^"]+)"/g)].map((m) => m[1]);
    const code = (own) => files.filter((f) => f.startsWith('play/') === own).map((f) => fs.readFileSync(path.join(ROOT, 'src/js', f), 'utf8')).join('\n');
    const start = css.indexOf('.play{'),
      end = css.indexOf('.langw{');
    assert.ok(start > 0 && end > start);
    const rules = css.slice(css.lastIndexOf('}', start) + 1, end).replace(/@keyframes [\w-]+\{(?:[^{}]*\{[^{}]*\})*\}/g, '');
    const loose = [...rules.matchAll(/([^{}]+)\{[^{}]*\}/g)]
      .flatMap((m) => m[1].split(','))
      .map((s) => s.trim())
      .filter((s) => !/^(html\[dir=ltr\] )?\.(play|jar|gobtn|tbend)\b/.test(s));
    assert.deepEqual(loose, []);
    // and no rule for one of its card classes stands outside that block
    const outside = css.slice(0, start) + css.slice(end);
    for (const c of ['pt', 'sc', 'bin', 'deck', 'amt', 'pile']) assert.ok(!new RegExp(`(^|[},])\\s*\\.${c}[{,. :]`).test(outside), c);
    assert.ok(code(true).includes('class="sc"'));
  });
  test('no animation name is used twice', () => {
    const names = [...css.matchAll(/@keyframes ([\w-]+)/g)].map((m) => m[1]);
    assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), []);
  });
});

suite('play: content', () => {
  const R = loadApp(FILES, ['RATES', 'TOPICS', 'CATS', 'topicFits', 'playWorlds', 'playNums'], { S: {}, LANG: 'he' });
  test('every area has 10 terms and 8 cards, 4 on each side, all short, unique and of a real topic', () => {
    assert.deepEqual(Object.keys(G.PLAY).sort(), Array.from(R.CATS, (c) => c.id).sort());
    for (const [w, { p, s }] of Object.entries(G.PLAY)) {
      assert.equal(p.length, 10, w);
      assert.equal(new Set(p.flatMap((x) => [x[0], x[1]])).size, 20, `${w}: a term or a meaning appears twice`);
      assert.deepEqual([0, 1].map((side) => s[2].filter((x) => x[1] === side).length), [4, 4], w);
      for (const [a, b, t] of p) {
        assert.ok(a.length <= 18 && b.length <= 34, `${a}: too long for a tile`);
        assert.ok(R.TOPICS[t], `${a}: no topic ${t}`);
      }
      for (const [a, , why, t] of s[2]) {
        assert.ok(a.length <= 42 && why, a);
        assert.ok(R.TOPICS[t], `${a}: no topic ${t}`);
      }
    }
  });
  test('the amounts are all in RATES, and each difficulty finds enough that are clearly apart', () => {
    const val = (x) => +String(R.RATES[G.PLAY_NUM[x.i][1]].v).replace(/,/g, '');
    for (const [t, k, topic] of G.PLAY_NUM) {
      assert.ok(R.RATES[k] && R.TOPICS[topic], t);
      assert.ok(val({ i: G.PLAY_NUM.findIndex((x) => x[1] === k) }) > 0, t);
    }
    [
      [4, 2],
      [5, 1.7],
      [5, 1.5],
      [6, 1.35],
      [6, 1.25],
    ].forEach(([n, gap]) => {
      for (let s = 1; s < 60; s++) {
        const got = Array.from(G.playAmounts(G.playNums(all), n, gap, val, G.playNew(), '2026-12-28', seeded(s)), val).sort((a, b) => a - b);
        assert.equal(got.length, n);
        assert.ok(got.every((v, i) => !i || v / got[i - 1] >= gap));
      }
    });
  });
  test('every age has at least three areas to play, and the teen area opens for the young', () => {
    for (const age of [0, 12, 13, 14, 15, 16, 17, 18, 22, 30, 42, 58, 68, 90]) {
      const fits = (t) => R.topicFits(t, age),
        w = Array.from(R.playWorlds('pairs', fits, age));
      for (const kind of ['pairs', 'sort']) assert.ok(R.playWorlds(kind, fits, age).length >= 3, `${age}: ${kind}`);
      // at 12 only two of the teen area's topics fit, too few for a board
      assert.equal(w.indexOf('teen'), age > 12 && age <= 18 ? 0 : -1, `${age}: ${w}`);
      assert.ok(R.playNums(fits).length >= 6, `${age}: ${R.playNums(fits).length} amounts`);
    }
  });
});
