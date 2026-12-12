import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import type { Lang } from '@/lib/content';
import { finishLesson, normalizeStreak, type FinishOutcome, type LessonResult } from '@/lib/progress';
import { makeDir, syncWebDocument, type Dir } from '@/lib/rtl';
import { defaultState, type AppState } from '@/lib/state';
import { loadState, saveState } from '@/lib/storage';
import { PALETTES, type Palette } from '@/theme';

export type StorageStatus = 'ok' | 'recovered' | 'failing';

type Ctx = {
  ready: boolean;
  state: AppState;
  lang: Lang;
  dir: Dir;
  colors: Palette;
  storage: StorageStatus;
  update: (fn: (s: AppState) => AppState) => void;
  /** Applies a finished lesson run once (keyed by run token) and returns the outcome. */
  completeLesson: (token: string, r: LessonResult) => FinishOutcome;
};

const AppCtx = createContext<Ctx | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(defaultState);
  const [ready, setReady] = useState(false);
  const [storage, setStorage] = useState<StorageStatus>('ok');
  const stateRef = useRef(state);
  /** run token -> outcome, so a double tap or re-render can never award points twice */
  const applied = useRef(new Map<string, FinishOutcome>());

  useEffect(() => {
    let alive = true;
    loadState().then(({ state: s, status }) => {
      if (!alive) return;
      const n = normalizeStreak(s);
      stateRef.current = n;
      setState(n);
      setStorage(status === 'recovered' ? 'recovered' : 'ok');
      setReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  const commit = useCallback((next: AppState) => {
    stateRef.current = next;
    setState(next);
    saveState(next).then((ok) => setStorage((cur) => (ok ? (cur === 'failing' ? 'ok' : cur) : 'failing')));
  }, []);

  const update = useCallback((fn: (s: AppState) => AppState) => commit(fn(stateRef.current)), [commit]);

  const completeLesson = useCallback(
    (token: string, r: LessonResult) => {
      const prev = applied.current.get(token);
      if (prev) return prev;
      const out = finishLesson(stateRef.current, r);
      applied.current.set(token, out);
      commit(out.state);
      return out;
    },
    [commit],
  );

  const lang = state.prefs.lang;
  useEffect(() => syncWebDocument(lang === 'he', lang), [lang]);

  const value = useMemo<Ctx>(
    () => ({
      ready,
      state,
      lang,
      dir: makeDir(lang === 'he'),
      colors: PALETTES[state.prefs.theme],
      storage,
      update,
      completeLesson,
    }),
    [ready, state, lang, storage, update, completeLesson],
  );
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useApp(): Ctx {
  const c = useContext(AppCtx);
  if (!c) throw new Error('useApp outside AppStateProvider');
  return c;
}
