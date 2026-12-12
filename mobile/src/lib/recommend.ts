import { CONTENT } from '@/content/generated';
import { ALL, TOPICS, isMigrated, type Lesson } from './content';
import { isDone, isOpen } from './progress';
import type { AppState } from './state';

/** Age profile for an age (web: `ageP`). */
export const ageProfile = (age: number | null) => (age ? CONTENT.ageProfiles.find((p) => age <= p.max) ?? null : null);

/** Categories in the web app's order: source order, or the age profile's order (web: `catsOrdered`). */
export function catsOrdered(age: number | null) {
  const p = ageProfile(age);
  if (!p) return CONTENT.cats;
  return p.cats.map((id) => CONTENT.cats.find((c) => c.id === id)).filter((c): c is (typeof CONTENT.cats)[number] => !!c);
}

/**
 * Recommended topics, in priority order (web: `recTopics`):
 * interests -> statuses (interleaved by rank) -> age profile -> fixed fallback.
 */
export function recTopics(profile: AppState['profile']): string[] {
  const out: string[] = [];
  const add = (t: string | undefined) => {
    if (t && TOPICS[t] && !out.includes(t)) out.push(t);
  };
  profile.ints.forEach((i) => CONTENT.interests[i]?.topics.forEach(add));
  const sts = CONTENT.status.filter((x) => profile.status.includes(x.id));
  const M = Math.max(0, ...CONTENT.status.map((x) => x.topics.length));
  for (let i = 0; i < M; i++) sts.forEach((x) => add(x.topics[i]));
  ageProfile(profile.age)?.topics.forEach(add);
  if (!out.length) ['payslip', 'compound', 'bank', 'rent1', 'tax'].forEach(add);
  return out;
}

/** The web app's next lesson: first unfinished lesson of the recommended topics, else of all lessons. */
export function recNext(s: AppState): Lesson | undefined {
  for (const t of recTopics(s.profile)) {
    const l = TOPICS[t].lessons.find((x) => !isDone(s, x.id));
    if (l) return { ...l, topic: t };
  }
  return ALL.find((l) => !isDone(s, l.id));
}

export type HeroPick =
  | { kind: 'next'; lesson: Lesson; /** the web app would recommend another, not-yet-migrated lesson */ webNext?: Lesson }
  | { kind: 'replay'; lesson: Lesson };

/**
 * The lesson for the home screen's main action. Only migrated lessons can be played here,
 * so this is never a dead button: recNext if it is migrated, else the first open migrated
 * lesson not done yet, else the first migrated lesson to replay.
 */
export function heroLesson(s: AppState): HeroPick | null {
  const rec = recNext(s);
  if (rec && isMigrated(rec) && isOpen(s, rec)) return { kind: 'next', lesson: rec };
  const playable = ALL.filter((l) => isMigrated(l) && isOpen(s, l));
  const todo = playable.find((l) => !isDone(s, l.id));
  if (todo) return { kind: 'next', lesson: todo, webNext: rec };
  return playable[0] ? { kind: 'replay', lesson: playable[0] } : null;
}
