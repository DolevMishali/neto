/**
 * Design tokens. Colours come from src/styles.css (html[data-theme=dark|light]) so the
 * brand matches the web app. Changes vs. the web, on purpose:
 *  - secondary text (`mute`) is lighter in dark mode / darker in light mode for contrast
 *    (dark #9aa0b8 -> #b3b8cc on #181b2e ≈ 8:1; light #5d6378 -> #4b5167 on #fff ≈ 8:1).
 */
export type Palette = {
  bg: string; soft: string; surf2: string; line: string; ink: string; mute: string;
  hero: string; heroInk: string; heroMute: string;
  work: string; save: string; home: string; daily: string; rights: string; teen: string;
  xp: string; onXp: string; ok: string; bad: string; okBg: string; badBg: string; link: string;
};

export const PALETTES: Record<'dark' | 'light', Palette> = {
  dark: {
    bg: '#0e1020', soft: '#181b2e', surf2: '#15182a', line: '#2a2e48', ink: '#f2f3f8', mute: '#b3b8cc',
    hero: '#1f2342', heroInk: '#f2f3f8', heroMute: '#c9cde0',
    work: '#7b93ff', save: '#3cc48a', home: '#ff8a5b', daily: '#2ec4c9', rights: '#b58cff', teen: '#f5b400',
    xp: '#f5b400', onXp: '#1a1400', ok: '#3cc48a', bad: '#ff7a8c', okBg: '#12392a', badBg: '#3a1820', link: '#f5b400',
  },
  light: {
    bg: '#f6f7fb', soft: '#ffffff', surf2: '#eef0f6', line: '#e6e8f0', ink: '#14162a', mute: '#4b5167',
    hero: '#14162a', heroInk: '#f2f3f8', heroMute: '#c9cde0',
    work: '#3f5bd8', save: '#1d8657', home: '#c8571f', daily: '#0b7f84', rights: '#7a4ed4', teen: '#946800',
    xp: '#f5b400', onXp: '#1a1400', ok: '#1d8657', bad: '#c93a52', okBg: '#e3f5ec', badBg: '#fbe6ea', link: '#8a5f00',
  },
};

/** Category colour by token name from the content (`work`, `save`, ...). */
export const catColor = (p: Palette, token: string): string =>
  (p as Record<string, string>)[token] ?? p.work;

/** 4-point spacing scale; screen gutter 20. */
export const S = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40 } as const;
export const GUTTER = 20;
export const TAP = 48;
export const R = { sm: 12, md: 18, lg: 22, xl: 28, pill: 999 } as const;

/** Type scale. Body 16. Sizes scale with the system font size (allowFontScaling stays on). */
export const FS = { xs: 12, sm: 14, body: 16, lg: 18, xl: 22, xxl: 28 } as const;

export type Weight = 'regular' | 'medium' | 'bold' | 'heavy';
export const FONT_FAMILY: Record<Weight, string> = {
  regular: 'Rubik_400Regular',
  medium: 'Rubik_500Medium',
  bold: 'Rubik_700Bold',
  heavy: 'Rubik_800ExtraBold',
};
/** Used when the Rubik files failed to load: system font with the same weight. */
export const FONT_WEIGHT: Record<Weight, '400' | '500' | '700' | '800'> = {
  regular: '400', medium: '500', bold: '700', heavy: '800',
};

/** Hex colour with alpha, for tints (web: color-mix(in srgb, var(--c) 18%, transparent)). */
export function tint(hex: string, alpha = 0.18): string {
  const a = Math.round(alpha * 255).toString(16).padStart(2, '0');
  return hex.length === 7 ? hex + a : hex;
}
