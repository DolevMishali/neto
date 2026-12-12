import { ORDER, TOPICS, tr, type Lang, type Lesson } from './content';

/**
 * Local catalogue search (web: learnRes), over topic names + descriptions and lesson names
 * in the active language. Results keep source order: a topic, then its matching lessons.
 * Glossary and tools are not migrated yet, so they are not searched here.
 */
export type SearchHit =
  | { kind: 'topic'; topicId: string }
  | { kind: 'lesson'; topicId: string; lesson: Lesson };

/** Lower-case, trim and collapse whitespace (also non-breaking spaces). */
export const normalize = (s: string) => s.replace(/[\s ]+/g, ' ').trim().toLocaleLowerCase('en');

export function search(query: string, lang: Lang): SearchHit[] {
  const q = normalize(query);
  if (!q) return [];
  const hits: SearchHit[] = [];
  for (const id of ORDER) {
    const t = TOPICS[id];
    if (normalize(`${tr(t.name, lang)} ${tr(t.desc, lang)}`).includes(q)) hits.push({ kind: 'topic', topicId: id });
    for (const l of t.lessons) if (normalize(tr(l.name, lang)).includes(q)) hits.push({ kind: 'lesson', topicId: id, lesson: { ...l, topic: id } });
  }
  return hits;
}
