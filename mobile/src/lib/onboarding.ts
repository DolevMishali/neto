import type { AppState } from './state';

/** Three-step onboarding (web: `OB` + `obPage` + `obFinish`). Every step can be skipped. */
export type OB = { step: 0 | 1 | 2; age: string; st: string[]; ints: number[]; err: boolean };
export const AGE_CHIPS: [string, number][] = [['עד 17', 16], ['18–24', 22], ['25–34', 30], ['35–49', 42], ['50–64', 58], ['65+', 68]];

export const obInit = (): OB => ({ step: 0, age: '', st: [], ints: [], err: false });

export type ObAction =
  | { type: 'age'; value: string }
  | { type: 'toggleStatus'; id: string }
  | { type: 'toggleInt'; i: number }
  | { type: 'next' }
  | { type: 'skip' }
  | { type: 'back' };

const validAge = (v: string) => {
  const a = parseInt(v, 10);
  return a >= 12 && a <= 110 ? a : null;
};
const toggle = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);

/** Returns the next onboarding state, or `done` when the last step is passed (next or skip). */
export function obReduce(ob: OB, a: ObAction): OB | { done: OB } {
  switch (a.type) {
    case 'age':
      return { ...ob, age: a.value.replace(/[^0-9]/g, '').slice(0, 3), err: false };
    case 'toggleStatus':
      return { ...ob, st: toggle(ob.st, a.id) };
    case 'toggleInt':
      return { ...ob, ints: toggle(ob.ints, a.i) };
    case 'back':
      return { ...ob, step: Math.max(0, ob.step - 1) as OB['step'], err: false };
    case 'skip':
      return ob.step < 2 ? { ...ob, step: (ob.step + 1) as OB['step'], err: false } : { done: ob };
    case 'next':
      // Same check as the web app: an entered age must be 12-110; an empty age is allowed.
      if (ob.step === 0 && ob.age && validAge(ob.age) == null) return { ...ob, err: true };
      return ob.step < 2 ? { ...ob, step: (ob.step + 1) as OB['step'], err: false } : { done: ob };
  }
}

/** web: `obFinish`. Marks onboarding done even when every answer was skipped. */
export function obApply(s: AppState, ob: OB): AppState {
  return {
    ...s,
    onboarded: true,
    profile: { age: validAge(ob.age), status: [...ob.st], ints: [...ob.ints] },
  };
}
