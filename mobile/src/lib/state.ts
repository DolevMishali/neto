import type { Lang } from './content';

/**
 * Persisted app state. Versioned and stored under its own key (see storage.ts).
 * Field names inside `progress` mirror the web app's `shekel-v1` object so a future
 * import bridge can map them 1:1. The web app's localStorage is NOT shared with this app.
 */
export type AppState = {
  v: 1;
  /** Onboarding completion is tracked separately from the answers, so skipping still counts as done. */
  onboarded: boolean;
  profile: { age: number | null; status: string[]; ints: number[] };
  progress: {
    /** lessonId -> best score (0-100) */
    done: Record<string, number>;
    xp: number;
    streak: number;
    /** last day a lesson was finished, YYYY-MM-DD (local time) */
    last: string;
    days: string[];
    /** `<lessonId>:<stepIndex>` of questions answered wrong, for later review */
    miss: Record<string, 1>;
  };
  prefs: { lang: Lang; theme: 'dark' | 'light' };
};

export const STATE_VERSION = 1 as const;

export const defaultState = (): AppState => ({
  v: STATE_VERSION,
  onboarded: false,
  profile: { age: null, status: [], ints: [] },
  progress: { done: {}, xp: 0, streak: 0, last: '', days: [], miss: {} },
  prefs: { lang: 'he', theme: 'dark' },
});

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const num = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) ? x : d);
const str = (x: unknown, d: string) => (typeof x === 'string' ? x : d);

/** Validate anything read from storage. Unknown or broken fields fall back to defaults field by field. */
export function sanitize(raw: unknown): AppState {
  const d = defaultState();
  if (!isObj(raw) || raw.v !== STATE_VERSION) return d;
  const p = isObj(raw.profile) ? raw.profile : {};
  const g = isObj(raw.progress) ? raw.progress : {};
  const f = isObj(raw.prefs) ? raw.prefs : {};
  const done: Record<string, number> = {};
  if (isObj(g.done)) for (const [k, v] of Object.entries(g.done)) if (typeof v === 'number') done[k] = v;
  const miss: Record<string, 1> = {};
  if (isObj(g.miss)) for (const k of Object.keys(g.miss)) miss[k] = 1;
  const age = typeof p.age === 'number' && p.age >= 12 && p.age <= 110 ? p.age : null;
  return {
    v: STATE_VERSION,
    onboarded: raw.onboarded === true,
    profile: {
      age,
      status: Array.isArray(p.status) ? p.status.filter((x): x is string => typeof x === 'string') : [],
      ints: Array.isArray(p.ints) ? p.ints.filter((x): x is number => typeof x === 'number') : [],
    },
    progress: {
      done,
      xp: num(g.xp, 0),
      streak: num(g.streak, 0),
      last: str(g.last, ''),
      days: Array.isArray(g.days) ? g.days.filter((x): x is string => typeof x === 'string').slice(-30) : [],
      miss,
    },
    prefs: { lang: f.lang === 'en' ? 'en' : 'he', theme: f.theme === 'light' ? 'light' : 'dark' },
  };
}
