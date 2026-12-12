import { CONTENT } from '@/content/generated';
import type { LessonMeta, LStr, Topic } from '@/content/types';

export type Lang = 'he' | 'en';

/** Localised content string; English falls back to Hebrew when the dictionary has no entry. */
export const tr = (s: LStr | null | undefined, lang: Lang): string => (s ? (lang === 'en' && s.en) || s.he : '');

export type Lesson = LessonMeta & { topic: string };

export const TOPICS: Record<string, Topic> = CONTENT.topics;
export const ORDER: string[] = CONTENT.order;
/** All lessons in web-app order (same as `ALL` in src/index.html). */
export const ALL: Lesson[] = ORDER.flatMap((t) => TOPICS[t].lessons.map((l) => ({ ...l, topic: t })));

export const getLesson = (id: string): Lesson | undefined => ALL.find((l) => l.id === id);
export const getTopic = (id: string): Topic | undefined => TOPICS[id];
export const isMigrated = (l: Pick<LessonMeta, 'steps'>): boolean => Array.isArray(l.steps);
export const catOf = (topicId: string) => CONTENT.cats.find((c) => c.id === TOPICS[topicId]?.cat);
