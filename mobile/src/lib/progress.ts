import { TOPICS, type Lesson } from './content';
import type { AppState } from './state';

/** Local calendar day, YYYY-MM-DD (same format as the web app's `day()`). */
export const day = (d: Date = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const yesterday = (now: Date = new Date()) => {
  const d = new Date(now);
  d.setDate(d.getDate() - 1);
  return day(d);
};

/** On app start: a streak survives only if the last lesson was today or yesterday (web: top of script). */
export function normalizeStreak(s: AppState, now: Date = new Date()): AppState {
  const p = s.progress;
  if (p.last && p.last !== day(now) && p.last !== yesterday(now) && p.streak !== 0)
    return { ...s, progress: { ...p, streak: 0 } };
  return s;
}

export const isDone = (s: AppState, id: string) => s.progress.done[id] != null;
export const topicDone = (s: AppState, topicId: string) => TOPICS[topicId].lessons.filter((l) => isDone(s, l.id)).length;
/** A lesson is open if it is the first in its topic or the previous one is done (web: `isOpen`). */
export const isOpen = (s: AppState, l: Pick<Lesson, 'topic' | 'i'>) =>
  l.i === 0 || isDone(s, TOPICS[l.topic].lessons[l.i - 1].id);

/**
 * One status per lesson, used by every screen:
 *   done      completed (can be replayed if migrated)
 *   available migrated and unlocked
 *   needsPrev migrated but the previous lesson in the topic is not done yet
 *   soon      not migrated to the app yet
 */
export type LessonStatus = 'done' | 'available' | 'needsPrev' | 'soon';
export function lessonStatus(s: AppState, l: Lesson): LessonStatus {
  if (!Array.isArray(l.steps)) return isDone(s, l.id) ? 'done' : 'soon';
  if (isDone(s, l.id)) return 'done';
  return isOpen(s, l) ? 'available' : 'needsPrev';
}
/** A lesson can be started only when migrated and unlocked (done lessons can be replayed). */
export const canPlay = (st: LessonStatus) => st === 'available' || st === 'done';

export type LessonResult = {
  lessonId: string;
  /** number of questions in the lesson (original steps, not retries) */
  qs: number;
  /** questions answered wrong on the first try */
  firstWrong: number;
  /** miss-list changes collected during the run */
  missAdd: string[];
  missRemove: string[];
};

export type FinishOutcome = { state: AppState; gain: number; score: number; first: boolean };

/**
 * Scoring rules from the web app's `finish()`:
 *   score = round(100 * (qs - firstWrong) / qs), or 100 with no questions
 *   first completion: +10 XP, +5 more for a perfect score; repeat completion: +3 XP
 *   best score is kept; streak +1 if the previous lesson day was yesterday, reset to 1 otherwise.
 * Pure: the caller must call it once per finished run (the lesson engine guarantees that).
 */
export function finishLesson(s: AppState, r: LessonResult, now: Date = new Date()): FinishOutcome {
  const score = r.qs ? Math.round((100 * (r.qs - r.firstWrong)) / r.qs) : 100;
  const first = s.progress.done[r.lessonId] == null;
  const gain = first ? 10 + (score === 100 ? 5 : 0) : 3;
  const t = day(now);
  const p = s.progress;
  let { streak, last } = p;
  if (last !== t) {
    streak = last === yesterday(now) ? streak + 1 : 1;
    last = t;
  }
  const days = p.days.includes(t) ? p.days : [...p.days, t].slice(-30);
  const miss = { ...p.miss };
  r.missAdd.forEach((k) => (miss[k] = 1));
  r.missRemove.forEach((k) => delete miss[k]);
  return {
    score,
    gain,
    first,
    state: {
      ...s,
      progress: {
        ...p,
        done: { ...p.done, [r.lessonId]: Math.max(score, p.done[r.lessonId] ?? 0) },
        xp: p.xp + gain,
        streak,
        last,
        days,
        miss,
      },
    },
  };
}
