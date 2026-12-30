// Types for the web app's scripts (src/js). They are plain scripts that share one scope, which is also how
// TypeScript reads files without import/export, so `npm run typecheck` sees them the way the build joins them.

/** Class mode, see src/js/class/class.js */
interface ClassResult { done: number; score: number | null }
interface ClassRoom {
  name: string; code: string; id: number; units: string[]; at: string;
  res: Record<string, Record<string, ClassResult>>;
}
interface TestRecord { best: number; last?: number; tries: number; prev?: string[]; weak?: string[]; pass?: string | null }
interface ClassStudent {
  code: string; id: number; units: string[]; nick: string;
  done: Record<string, number>; tests: Record<string, TestRecord>;
}
interface ClassState {
  mode?: 'class' | null; role?: 'teacher' | 'student' | null; tu?: string | null; demo?: boolean;
  tc?: Record<string, ClassRoom[]>; st?: ClassStudent | null; fails?: number; lock?: number;
}
/** The short game on the home page, see src/js/lib/play.js */
interface GameState {
  r: number; v: number; run: number; w: number; // rounds in all, visits, rounds in this visit, area counter
  at: number; // when the last round ended (ms)
  k: Record<string, number>; kd: Record<string, string>; // line -> 1 lit | 2 gold, and the day it changed
  miss: Record<string, number>; // lines that were not right the last time
  pd?: string; pm?: number; // the last day played, and its parts as bits (1 morning, 2 noon, 4 evening)
  best?: number; q?: boolean; // longest run of right moves, sound off
}
/** The saved state S. Every key here is checked on load by S_SHAPE in src/js/lib/store.js. */
interface State {
  v?: number;
  done: Record<string, number>;
  xp: number; streak: number; last: string; days?: string[];
  big: boolean; theme: string; lang: string;
  age?: number; ageAt?: string; ageSet?: number; status?: string[] | string | null; ints?: number[]; hm?: number | null;
  miss?: Record<string, number>; mdue?: Record<string, string>; ach?: Record<string, string>;
  bud?: { inc: string; v: Record<string, string> };
  rl?: Record<string, any>; rs?: Record<string, any>; rw?: Record<string, any>; rmute?: boolean;
  opens?: number; rfHide?: number; rf?: boolean[]; ev?: string[]; mq?: string[]; mt?: Record<string, string>;
  rg?: Record<string, any>; ut?: Record<string, TestRecord>; cls?: ClassState; gm?: GameState;
}

/** A lesson step: 'c' a card, 'q' a question, others are special steps (src/js/content/helpers.js) */
interface Step {
  t: string; tag?: string; h?: string; b?: string; q?: string; o?: string[]; a?: number; e?: string;
  retry?: boolean; _k?: string; _lid?: string; [k: string]: any;
}
interface Lesson {
  id: string; topic: string; i: number; name: string; min: number; steps: Step[];
  age?: [number, number]; [k: string]: any;
}
interface Topic { name: string; desc?: string; tool?: string; kz?: string[][]; lessons: Lesson[]; cat: any; [k: string]: any }
/** One official figure (src/js/lib/rates.js) */
interface Rate { v: any; t: string; src: string; url: string; eff: string; f?: string; [k: string]: any }

// put in front of the app script by i18n/build.py
declare const LANG: string;
/** the accounts build: address and publishable key of the Supabase project; null in the public app */
declare const ACC: { url: string; key: string; staging?: boolean } | null;
declare const BUILD: string;
declare const BK: string;
declare const FW: string;
// the Android wrapper, the Claude artifact frame, pdf.js (loaded when a payslip is read)
declare const NetoNative: { setTheme(theme: string): void };
declare const pdfjsLib: any;
interface Window { NetoNative?: typeof NetoNative; NETO: any; claude?: any; pdfjsLib?: any; supabase?: any }

// The pages find elements by selector and data-* attributes, and TypeScript can't know which kind of element
// comes back. These say "an HTML element" instead of repeating a cast at each of the few hundred places.
interface EventTarget {
  closest(selector: string): any; id: any; value?: any; readonly dataset: DOMStringMap; files?: any; checked?: any; open?: any;
  setAttribute(name: string, value: any): void;
}
interface Element {
  readonly dataset: DOMStringMap; style: CSSStyleDeclaration; hidden: any; focus(o?: FocusOptions): void; click(): void;
  tabIndex: number; disabled?: any; value?: any; open?: any; content?: any; inert: boolean;
  offsetHeight: number; offsetWidth: number; offsetTop: number; dir: string;
  play(): Promise<void>; pause(): void; paused: boolean; muted: boolean; currentTime: number; // <video>
  setAttribute(name: string, value: any): void;
  addEventListener(type: string, fn: (e: any) => void, o?: any): void;
}
interface CSSStyleDeclaration { setProperty(name: string, value: string | number, priority?: string): void }
