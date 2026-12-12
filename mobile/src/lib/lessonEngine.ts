import type { QuestionStep, Step } from '@/content/types';
import type { LessonResult } from './progress';

/**
 * Lesson player state machine, ported from the web app (`openLesson / step / check / finish`).
 * Pure functions only: the screen keeps a `Run` in state and renders it.
 *
 * - card ('c'): next advances; prev goes back only to a previous card (as on the web).
 * - tour: walks through `stops` stops; next on the last stop advances to the next step.
 * - question ('q'): select -> check (feedback) -> next. A question answered wrong for the
 *   first time is appended again at the end ("it will come back at the end").
 * - When the steps run out the run moves to phase 'end' exactly once and carries `result`;
 *   any further action on an ended run is a no-op, so the score can never be granted twice.
 */
export type RunStep = Step & { _k: string; retry?: boolean };
export type Phase = 'ans' | 'fb' | 'end';

export type Run = {
  lessonId: string;
  steps: RunStep[];
  i: number;
  /** tour stop index */
  k: number;
  sel: number | null;
  phase: Phase;
  /** last check result, for feedback */
  ok: boolean | null;
  firstWrong: string[];
  qs: number;
  missAdd: string[];
  missRemove: string[];
  /** set once, when the run reaches the end */
  result: LessonResult | null;
};

export function startRun(lessonId: string, steps: Step[], tourStops: number): Run {
  if (!steps.length) throw new Error('lesson has no steps');
  if (steps.some((s) => s.t === 'tour') && tourStops < 1) throw new Error('tour without stops');
  return {
    lessonId,
    steps: steps.map((s, i) => ({ ...s, _k: `${lessonId}:${i}` })),
    i: 0,
    k: 0,
    sel: null,
    phase: 'ans',
    ok: null,
    firstWrong: [],
    qs: steps.filter((s) => s.t === 'q').length,
    missAdd: [],
    missRemove: [],
    result: null,
  };
}

export const current = (r: Run): RunStep | undefined => r.steps[r.i];

/** Overall progress 0..1, the tour counting as one step split into its stops. */
export function progress(r: Run, tourStops: number): number {
  if (r.phase === 'end') return 1;
  const s = current(r);
  const within = s?.t === 'tour' ? r.k / tourStops : 0;
  return (r.i + within) / r.steps.length;
}

function advance(r: Run): Run {
  const i = r.i + 1;
  if (i < r.steps.length) return { ...r, i, k: 0, sel: null, phase: 'ans', ok: null };
  return {
    ...r,
    sel: null,
    ok: null,
    phase: 'end',
    result: { lessonId: r.lessonId, qs: r.qs, firstWrong: r.firstWrong.length, missAdd: r.missAdd, missRemove: r.missRemove },
  };
}

/** Main action ("next" / "check" / "continue"). */
export function next(r: Run, tourStops: number): Run {
  if (r.phase === 'end') return r;
  const s = current(r);
  if (!s) return r;
  if (s.t === 'tour') return r.k < tourStops - 1 ? { ...r, k: r.k + 1 } : advance(r);
  if (s.t === 'c') return advance(r);
  if (r.phase === 'fb') return advance(r);
  return check(r);
}

/** Back inside the lesson: previous tour stop, or previous card. No-op on questions. */
export function prev(r: Run): Run {
  if (r.phase === 'end') return r;
  const s = current(r);
  if (s?.t === 'tour') return r.k > 0 ? { ...r, k: r.k - 1 } : r;
  if (s?.t === 'c' && r.i > 0 && r.steps[r.i - 1].t === 'c') return { ...r, i: r.i - 1, sel: null, phase: 'ans' };
  return r;
}

export const canPrev = (r: Run) => prev(r) !== r;

export function tourGoto(r: Run, k: number, tourStops: number): Run {
  if (current(r)?.t !== 'tour' || k < 0 || k >= tourStops) return r;
  return { ...r, k };
}

export function select(r: Run, o: number): Run {
  const s = current(r);
  if (r.phase !== 'ans' || s?.t !== 'q' || o < 0 || o >= s.o.length) return r;
  return { ...r, sel: o };
}

export function check(r: Run): Run {
  const s = current(r);
  if (r.phase !== 'ans' || s?.t !== 'q' || r.sel == null) return r;
  const q = s as QuestionStep & RunStep;
  const ok = r.sel === q.a;
  let { steps, firstWrong, missAdd, missRemove } = r;
  if (!ok && !q.retry) {
    firstWrong = [...firstWrong, q._k];
    steps = [...steps, { ...q, retry: true }];
    missAdd = [...missAdd, q._k];
  } else if (ok && !q.retry) {
    missRemove = [...missRemove, q._k];
  }
  return { ...r, steps, firstWrong, missAdd, missRemove, ok, phase: 'fb' };
}
