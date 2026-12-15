import { CONTENT } from '@/content/generated';
import { ALL, getLesson } from '@/lib/content';
import * as E from '@/lib/lessonEngine';
import { obApply, obInit, obReduce, type OB, type ObAction } from '@/lib/onboarding';
import { day, finishLesson, isOpen, normalizeStreak, yesterday } from '@/lib/progress';
import { heroLesson, recNext, recTopics } from '@/lib/recommend';
import { defaultState, sanitize, type AppState } from '@/lib/state';

const STOPS = CONTENT.tourStops.length;
const slipTour = getLesson('payslip-0')!;

function runOb(actions: ObAction[]): { ob: OB; done: boolean } {
  let ob = obInit();
  for (const a of actions) {
    const r = obReduce(ob, a);
    if ('done' in r) return { ob: r.done, done: true };
    ob = r;
  }
  return { ob, done: false };
}

/** Walk the slip tour lesson; `answer(qIndexInRun)` picks the option for each question shown. */
function playSlipTour(answer: (s: E.RunStep, attempt: number) => number) {
  let r = E.startRun(slipTour.id, slipTour.steps!, STOPS);
  const attempts: Record<string, number> = {};
  let guard = 0;
  while (r.phase !== 'end' && guard++ < 200) {
    const s = E.current(r)!;
    if (s.t === 'q' && r.phase === 'ans') {
      const n = (attempts[s._k] = (attempts[s._k] ?? 0) + 1);
      r = E.select(r, answer(s, n));
    }
    r = E.next(r, STOPS);
  }
  return r;
}

describe('content sync', () => {
  it('has the slip tour with its exact structure', () => {
    expect(slipTour.name.he).toBe('סיור בתלוש');
    expect(slipTour.steps!.map((s) => s.t)).toEqual(['c', 'tour', 'c', 'q', 'q', 'q', 'q', 'q']);
    expect(CONTENT.slip.sections.map((s) => s.key)).toEqual(CONTENT.tourStops.map((s) => s.key));
    expect(ALL).toHaveLength(409);
  });
  it('has English for every slip tour string', () => {
    const missing: string[] = [];
    const walk = (x: unknown) => {
      if (x && typeof x === 'object') {
        const o = x as Record<string, unknown>;
        if (typeof o.he === 'string' && 'en' in o) {
          if (!o.en && /[֐-׿]/.test(o.he)) missing.push(o.he);
          return;
        }
        Object.values(o).forEach(walk);
      }
    };
    walk([slipTour, CONTENT.tourStops, CONTENT.slip]);
    expect(missing).toEqual([]);
  });
});

describe('onboarding', () => {
  it('skipping all three steps finishes onboarding with an empty profile', () => {
    const { ob, done } = runOb([{ type: 'skip' }, { type: 'skip' }, { type: 'skip' }]);
    expect(done).toBe(true);
    const s = obApply(defaultState(), ob);
    expect(s.onboarded).toBe(true);
    expect(s.profile).toEqual({ age: null, status: [], ints: [] });
  });
  it('keeps several statuses (employee + student)', () => {
    const { ob, done } = runOb([
      { type: 'age', value: '22' },
      { type: 'next' },
      { type: 'toggleStatus', id: 'emp' },
      { type: 'toggleStatus', id: 'student' },
      { type: 'next' },
      { type: 'next' },
    ]);
    expect(done).toBe(true);
    expect(obApply(defaultState(), ob).profile).toEqual({ age: 22, status: ['emp', 'student'], ints: [] });
  });
  it('rejects an out-of-range age on next, but skip moves on', () => {
    let r = runOb([{ type: 'age', value: '7' }, { type: 'next' }]);
    expect(r.ob.step).toBe(0);
    expect(r.ob.err).toBe(true);
    r = runOb([{ type: 'age', value: '7' }, { type: 'skip' }]);
    expect(r.ob.step).toBe(1);
    expect(obApply(defaultState(), r.ob).profile.age).toBeNull();
  });
  it('toggles a status off again', () => {
    const { ob } = runOb([{ type: 'skip' }, { type: 'toggleStatus', id: 'emp' }, { type: 'toggleStatus', id: 'emp' }]);
    expect(ob.st).toEqual([]);
  });
});

describe('lesson engine + scoring', () => {
  const now = new Date(2026, 11, 12, 10);

  it('all answers right: 100%, +15 on first completion', () => {
    const r = playSlipTour((s) => (s as E.RunStep & { a: number }).a);
    expect(r.phase).toBe('end');
    expect(r.result).toMatchObject({ qs: 5, firstWrong: 0 });
    const out = finishLesson(defaultState(), r.result!, now);
    expect(out).toMatchObject({ score: 100, gain: 15, first: true });
    expect(out.state.progress.done['payslip-0']).toBe(100);
    expect(out.state.progress.streak).toBe(1);
  });

  it('a wrong first answer comes back at the end and lowers the score once', () => {
    const r = playSlipTour((s, attempt) => {
      const q = s as E.RunStep & { a: number; o: unknown[] };
      if (s._k === 'payslip-0:3' && attempt === 1) return (q.a + 1) % q.o.length;
      return q.a;
    });
    expect(r.steps).toHaveLength(9); // 8 + one retry
    expect(r.steps[8]).toMatchObject({ _k: 'payslip-0:3', retry: true });
    expect(r.result).toMatchObject({ qs: 5, firstWrong: 1, missAdd: ['payslip-0:3'] });
    const out = finishLesson(defaultState(), r.result!, now);
    expect(out).toMatchObject({ score: 80, gain: 10 });
    expect(out.state.progress.miss).toEqual({ 'payslip-0:3': 1 });
  });

  it('a wrong retry is not re-queued again', () => {
    const r = playSlipTour((s, attempt) => {
      const q = s as E.RunStep & { a: number; o: unknown[] };
      return s._k === 'payslip-0:4' && attempt <= 2 ? (q.a + 1) % q.o.length : q.a;
    });
    expect(r.steps).toHaveLength(9);
    expect(r.result!.firstWrong).toBe(1);
  });

  it('an ended run ignores further actions (no double finish)', () => {
    const r = playSlipTour((s) => (s as E.RunStep & { a: number }).a);
    expect(E.next(r, STOPS)).toBe(r);
    expect(E.check(r)).toBe(r);
  });

  it('repeating a lesson gives +3 and keeps the best score', () => {
    const first = finishLesson(defaultState(), { lessonId: 'payslip-0', qs: 5, firstWrong: 0, missAdd: [], missRemove: [] }, now);
    const again = finishLesson(first.state, { lessonId: 'payslip-0', qs: 5, firstWrong: 2, missAdd: [], missRemove: [] }, now);
    expect(again).toMatchObject({ first: false, gain: 3, score: 60 });
    expect(again.state.progress.done['payslip-0']).toBe(100);
    expect(again.state.progress.xp).toBe(18);
    expect(again.state.progress.streak).toBe(1); // same day: no extra streak
  });

  it('streak: +1 after yesterday, reset after a gap', () => {
    const base = defaultState();
    const y = { ...base, progress: { ...base.progress, last: yesterday(now), streak: 4 } };
    expect(finishLesson(y, { lessonId: 'tax-0', qs: 0, firstWrong: 0, missAdd: [], missRemove: [] }, now).state.progress.streak).toBe(5);
    const old = { ...base, progress: { ...base.progress, last: '2026-12-01', streak: 4 } };
    expect(normalizeStreak(old, now).progress.streak).toBe(0);
    expect(day(now)).toBe('2026-12-12');
  });

  it('tour: prev/next walk the stops, prev does nothing on the first stop', () => {
    let r = E.startRun(slipTour.id, slipTour.steps!, STOPS);
    r = E.next(r, STOPS); // card -> tour
    expect(E.current(r)!.t).toBe('tour');
    expect(E.prev(r)).toBe(r);
    r = E.next(r, STOPS);
    expect(r.k).toBe(1);
    r = E.tourGoto(r, STOPS - 1, STOPS);
    r = E.next(r, STOPS); // last stop -> next step
    expect(E.current(r)!.t).toBe('c');
  });
});

describe('recommendations (dummy profiles)', () => {
  const withProfile = (p: Partial<AppState['profile']>): AppState => ({ ...defaultState(), onboarded: true, profile: { ...defaultState().profile, ...p } });

  it('full skip: fallback list, and the first lesson is reachable', () => {
    const s = withProfile({});
    expect(recTopics(s.profile)).toEqual(['payslip', 'compound', 'bank', 'rent1', 'tax']);
    expect(recNext(s)!.id).toBe('payslip-0');
    expect(heroLesson(s)).toMatchObject({ kind: 'next', lesson: { id: 'payslip-0' } });
  });

  it('student who works as an employee (age 22): statuses interleaved, then age profile', () => {
    const s = withProfile({ age: 22, status: ['emp', 'student'] });
    expect(recTopics(s.profile).slice(0, 6)).toEqual(['payslip', 'budget', 'tax', 'rent1', 'newjob', 'bank']);
    expect(heroLesson(s)!.lesson.id).toBe('payslip-0');
  });

  it('student only: web next lesson is not migrated, so the hero falls back to the slip tour', () => {
    const s = withProfile({ status: ['student'] });
    const h = heroLesson(s)!;
    expect(h).toMatchObject({ kind: 'next', lesson: { id: 'payslip-0' }, webNext: { id: 'budget-0' } });
  });

  it('after the slip tour the hero moves to lesson 2 (migrated in phase 2), never to a dead lesson', () => {
    const s = withProfile({});
    s.progress.done['payslip-0'] = 100;
    expect(heroLesson(s)).toMatchObject({ kind: 'next', lesson: { id: 'payslip-1' } });
    expect(isOpen(s, getLesson('payslip-1')!)).toBe(true);
    s.progress.done['payslip-1'] = 100;
    s.progress.done['payslip-2'] = 100;
    expect(heroLesson(s)).toMatchObject({ kind: 'replay', lesson: { id: 'payslip-0' } });
  });
});

describe('state sanitize', () => {
  it('rejects other versions and broken fields', () => {
    expect(sanitize({ v: 2 })).toEqual(defaultState());
    const s = sanitize({ v: 1, onboarded: true, profile: { age: 500, status: ['emp', 3] }, progress: { done: { a: 'x', b: 50 } }, prefs: { lang: 'en' } });
    expect(s.onboarded).toBe(true);
    expect(s.profile).toEqual({ age: null, status: ['emp'], ints: [] });
    expect(s.progress.done).toEqual({ b: 50 });
    expect(s.prefs).toEqual({ lang: 'en', theme: 'dark' });
  });
});
