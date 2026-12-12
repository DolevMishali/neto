/** A string in the web source (Hebrew) with its English translation from i18n/dict.json. */
export type LStr = { he: string; en: string | null };

export type ColorToken = 'work' | 'save' | 'home' | 'daily' | 'rights' | 'teen' | 'xp';

export type CardStep = { t: 'c'; tag: LStr | null; h: LStr; b: LStr; ex: { h: LStr; b: LStr } | null };
export type QuestionStep = { t: 'q'; q: LStr; o: LStr[]; a: number; e: LStr; peek: boolean };
export type TourStep = { t: 'tour' };
export type Step = CardStep | QuestionStep | TourStep;

export type LessonMeta = {
  /** Same id as the web app (`<topic>-<index>`), so progress can be bridged later. */
  id: string;
  i: number;
  name: LStr;
  min: number;
  /** number of questions (from the source, also for lessons not migrated yet) */
  qs: number;
  /** null = not migrated to the native app yet */
  steps: Step[] | null;
};

export type Topic = { id: string; cat: string; name: LStr; desc: LStr; kz: { label: LStr; url: string }[]; lessons: LessonMeta[] };
export type Category = { id: string; name: LStr; sub: LStr; color: string; topics: string[] };
export type Status = { id: string; name: LStr; sub: LStr; color: string; icon: string; topics: string[] };
export type Interest = { name: LStr; color: string; topics: string[] };
export type AgeProfile = { max: number; label: LStr; cats: string[]; topics: string[] };
export type TourStop = { key: string; title: LStr; body: LStr };
export type SlipRow = { label: LStr; value: LStr };
export type SlipSection = { key: string; head: LStr | null; total: boolean; rows: SlipRow[] };

export type ContentBundle = {
  source: string;
  migrated: string[];
  cats: Category[];
  order: string[];
  topics: Record<string, Topic>;
  status: Status[];
  interests: Interest[];
  ageProfiles: AgeProfile[];
  tourStops: TourStop[];
  slip: { title: LStr; subtitle: LStr; note: LStr; sections: SlipSection[] };
};
