/// <reference types="node" />
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import type { ReactNode } from 'react';

import { CONTENT } from '@/content/generated';
import { ALL, getLesson, TOPICS } from '@/lib/content';
import * as E from '@/lib/lessonEngine';
import { canPlay, finishLesson, lessonStatus, topicDone, type LessonResult } from '@/lib/progress';
import { catsOrdered, heroLesson } from '@/lib/recommend';
import { normalize, search } from '@/lib/search';
import { defaultState, type AppState } from '@/lib/state';
import { loadState, STORAGE_KEY } from '@/lib/storage';
import { AppStateProvider, useApp } from '@/state/AppStateProvider';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const STOPS = CONTENT.tourStops.length;
const PAYSLIP = ['payslip-0', 'payslip-1', 'payslip-2'];
const shape = (id: string) =>
  getLesson(id)!.steps!.map((s) => (s.t === 'c' ? (s.ex ? 'c+ex' : s.tag?.he === 'תרגול' ? 'quiz' : 'c') : s.t === 'q' ? (s.peek ? 'q+peek' : 'q') : s.t));

/** Play a lesson to the end. `wrongFirst` = step keys to answer wrong on their first attempt. */
function play(id: string, wrongFirst: string[] = []) {
  const l = getLesson(id)!;
  let r = E.startRun(id, l.steps!, STOPS);
  const tries: Record<string, number> = {};
  for (let g = 0; r.phase !== 'end' && g < 300; g++) {
    const s = E.current(r)!;
    if (s.t === 'q' && r.phase === 'ans') {
      const n = (tries[s._k] = (tries[s._k] ?? 0) + 1);
      r = E.select(r, wrongFirst.includes(s._k) && n === 1 ? (s.a + 1) % s.o.length : s.a);
    }
    r = E.next(r, STOPS);
  }
  return r;
}

describe('content sync', () => {
  it('is deterministic and up to date (sync --check)', () => {
    const out = execFileSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'sync-content.mjs'), '--check'], { encoding: 'utf8' });
    expect(out).toContain('up to date');
  }, 30000);

  it('has the full catalogue and exactly 3 playable lessons', () => {
    expect(CONTENT.cats).toHaveLength(6);
    expect(CONTENT.order).toHaveLength(76);
    expect(ALL).toHaveLength(409);
    expect(new Set(ALL.map((l) => l.id)).size).toBe(409);
    expect(ALL.filter((l) => l.steps).map((l) => l.id)).toEqual(PAYSLIP);
    expect(CONTENT.migrated).toEqual(PAYSLIP);
  });

  it('payslip lessons have the structure of the source', () => {
    expect(shape('payslip-0')).toEqual(['c', 'tour', 'quiz', 'q+peek', 'q+peek', 'q+peek', 'q+peek', 'q+peek']);
    // ניכויי חובה: 3 cards (2 with an example) + 3 questions (only the last has the payslip peek)
    expect(shape('payslip-1')).toEqual(['c+ex', 'c', 'c+ex', 'quiz', 'q', 'q', 'q+peek']);
    // נקודות זיכוי וטופס 101: 4 cards (1 with an example) + 2 questions
    expect(shape('payslip-2')).toEqual(['c+ex', 'c', 'c', 'c', 'quiz', 'q', 'q']);
    expect(getLesson('payslip-2')!.name).toEqual({ he: 'נקודות זיכוי וטופס 101', en: expect.stringContaining('101') });
  });

  it('every playable string has English, every answer index is valid, figures are kept verbatim', () => {
    // strings without Hebrew (e.g. the option "242 ₪") need no translation
    const hasEn = (x: { he: string; en: string | null }) => expect(!!x.en || !/[\u0590-\u05FF]/.test(x.he)).toBe(true);
    for (const id of PAYSLIP)
      for (const s of getLesson(id)!.steps!) {
        if (s.t === 'q') {
          expect(s.a).toBeGreaterThanOrEqual(0);
          expect(s.a).toBeLessThan(s.o.length);
          [s.q, s.e, ...s.o].forEach(hasEn);
        }
        if (s.t === 'c') [s.h, s.b, s.ex?.h, s.ex?.b].forEach((x) => x && hasEn(x));
      }
    const credit = getLesson('payslip-2')!.steps![0];
    expect(credit.t === 'c' && credit.b.he).toContain('242 ₪ בחודש');
    expect(credit.t === 'c' && credit.ex!.b.he).toContain('544.50 ₪');
  });

  it('topics carry their Kol Zchut links', () => {
    expect(TOPICS.payslip.kz.map((k) => k.label.he)).toEqual(['תלוש שכר', 'נקודות זיכוי ממס הכנסה', 'טופס 101']);
    TOPICS.payslip.kz.forEach((k) => expect(k.url).toMatch(/^https:\/\/www\.kolzchut\.org\.il\//));
  });
});

describe('search', () => {
  it('normalizes spaces and case', () => {
    expect(normalize('  PAY   slip ')).toBe('pay slip');
  });
  it('"תלוש" finds the payslip topic and its lessons', () => {
    const hits = search('תלוש', 'he');
    expect(hits[0]).toEqual({ kind: 'topic', topicId: 'payslip' });
    expect(hits.filter((h) => h.kind === 'lesson').map((h) => (h.kind === 'lesson' ? h.lesson.id : ''))).toContain('payslip-0');
  });
  it('"101" finds the locked lesson, but the lock still holds', () => {
    const hits = search(' 101 ', 'he');
    const h = hits.find((x) => x.kind === 'lesson' && x.lesson.id === 'payslip-2');
    expect(h).toBeTruthy();
    const st = lessonStatus(defaultState(), getLesson('payslip-2')!);
    expect(st).toBe('needsPrev');
    expect(canPlay(st)).toBe(false);
  });
  it('searches the active language (English, any case)', () => {
    expect(search('  PAYSLIP ', 'en').some((h) => h.kind === 'topic' && h.topicId === 'payslip')).toBe(true);
    expect(search('תלוש', 'en')).toEqual([]);
  });
  it('no results for nonsense', () => {
    expect(search('zzqx', 'he')).toEqual([]);
    expect(search('   ', 'he')).toEqual([]);
  });
});

describe('status, unlock and catalogue order', () => {
  it('statuses: available / needsPrev / soon / done', () => {
    const s = defaultState();
    expect(PAYSLIP.map((id) => lessonStatus(s, getLesson(id)!))).toEqual(['available', 'needsPrev', 'needsPrev']);
    expect(lessonStatus(s, getLesson('tax-0')!)).toBe('soon');
    s.progress.done['payslip-0'] = 100;
    expect(PAYSLIP.map((id) => lessonStatus(s, getLesson(id)!))).toEqual(['done', 'available', 'needsPrev']);
  });
  it('categories follow the age profile like the web (catsOrdered)', () => {
    expect(catsOrdered(null).map((c) => c.id)).toEqual(['work', 'save', 'home', 'daily', 'teen', 'rights']);
    expect(catsOrdered(30).map((c) => c.id)).toEqual(['home', 'save', 'work', 'daily', 'rights', 'teen']);
  });
});

describe('engine on the new lessons', () => {
  it('a card with an example is one step; next moves past it once', () => {
    const l = getLesson('payslip-1')!;
    let r = E.startRun(l.id, l.steps!, STOPS);
    expect(E.current(r)!.t === 'c' && !!(E.current(r) as { ex: unknown }).ex).toBe(true);
    r = E.next(r, STOPS);
    expect(r.i).toBe(1);
    expect(E.prev(r).i).toBe(0); // back to the previous card is allowed
  });
  it('perfect run: 3 questions, 100%', () => {
    const r = play('payslip-1');
    expect(r.result).toMatchObject({ qs: 3, firstWrong: 0 });
  });
  it('wrong answer without the peek flag is retried and counted once', () => {
    const r = play('payslip-1', ['payslip-1:4']);
    expect(r.steps.at(-1)).toMatchObject({ _k: 'payslip-1:4', retry: true, peek: false });
    expect(r.result).toMatchObject({ qs: 3, firstWrong: 1, missAdd: ['payslip-1:4'] });
    expect(finishLesson(defaultState(), r.result!).score).toBe(67);
  });
  it('wrong answer on the peek question keeps its peek on the retry', () => {
    const r = play('payslip-1', ['payslip-1:6']);
    expect(r.steps.at(-1)).toMatchObject({ _k: 'payslip-1:6', retry: true, peek: true });
  });
  it('lesson 3: two questions, one wrong -> 50%', () => {
    const r = play('payslip-2', ['payslip-2:6']);
    expect(finishLesson(defaultState(), r.result!).score).toBe(50);
  });
});

describe('progress across the three lessons', () => {
  const day1 = new Date(2026, 11, 11, 21);
  const day2 = new Date(2026, 11, 12, 9);

  it('3/3 after all lessons; streak grows once per day, never twice', () => {
    let s: AppState = { ...defaultState(), onboarded: true };
    s = finishLesson(s, play('payslip-0').result!, day1).state;
    expect(s.progress.streak).toBe(1);
    s = finishLesson(s, play('payslip-1').result!, day2).state;
    expect(s.progress.streak).toBe(2);
    s = finishLesson(s, play('payslip-2').result!, day2).state;
    expect(s.progress.streak).toBe(2); // same day: no second increment
    expect(topicDone(s, 'payslip')).toBe(3);
    expect(s.progress.xp).toBe(45);
    expect(heroLesson(s)).toMatchObject({ kind: 'replay' });
    expect(PAYSLIP.map((id) => lessonStatus(s, getLesson(id)!))).toEqual(['done', 'done', 'done']);
  });

  it('round-1 saved progress loads and continues to lesson 2', async () => {
    // exactly what round 1 wrote after finishing the slip tour with one mistake
    const round1 = {
      v: 1,
      onboarded: true,
      profile: { age: 22, status: ['emp', 'student'], ints: [] },
      progress: { done: { 'payslip-0': 80 }, xp: 10, streak: 1, last: '2026-12-12', days: ['2026-12-12'], miss: { 'payslip-0:4': 1 } },
      prefs: { lang: 'he', theme: 'dark' },
    };
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(round1));
    const { state, status } = await loadState();
    expect(status).toBe('ok');
    expect(state.progress).toEqual(round1.progress);
    expect(heroLesson(state)).toMatchObject({ kind: 'next', lesson: { id: 'payslip-1' } });
    expect(lessonStatus(state, getLesson('payslip-1')!)).toBe('available');
    // loading never rewrote the stored value
    expect(JSON.parse((await AsyncStorage.getItem(STORAGE_KEY))!)).toEqual(round1);
  });
});

describe('provider: points are granted once per run', () => {
  const wrapper = ({ children }: { children: ReactNode }) => <AppStateProvider>{children}</AppStateProvider>;
  beforeEach(() => AsyncStorage.clear());

  it('two completions with the same run token add XP once; a new run counts as a repeat', async () => {
    const { result } = await renderHook(() => useApp(), { wrapper });
    await waitFor(() => expect(result.current.ready).toBe(true));
    const r: LessonResult = { lessonId: 'payslip-0', qs: 5, firstWrong: 0, missAdd: [], missRemove: [] };
    let a!: ReturnType<typeof result.current.completeLesson>, b!: typeof a;
    await act(() => {
      a = result.current.completeLesson('run-1', r);
      b = result.current.completeLesson('run-1', r); // double tap
    });
    expect(b).toBe(a);
    expect(result.current.state.progress.xp).toBe(15);
    await act(() => {
      result.current.completeLesson('run-2', r); // replay later: +3 (source policy)
    });
    expect(result.current.state.progress.xp).toBe(18);
    await waitFor(async () => expect(JSON.parse((await AsyncStorage.getItem(STORAGE_KEY))!).progress.xp).toBe(18));
  });
});
