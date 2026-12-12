import { createContext, useContext, type ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type PressableProps,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { useApp } from '@/state/AppStateProvider';
import { FONT_FAMILY, FONT_WEIGHT, FS, GUTTER, R, S, TAP, type Weight } from '@/theme';

/** Whether Rubik loaded; if not, text falls back to the system font with the same weight. */
export const FontsCtx = createContext(false);

type TxtProps = TextProps & { w?: Weight; size?: number; color?: string; align?: 'start' | 'end' | 'center' };

export function Txt({ w = 'regular', size = FS.body, color, align = 'start', style, ...rest }: TxtProps) {
  const { colors, dir } = useApp();
  const fonts = useContext(FontsCtx);
  const a: TextStyle = align === 'center' ? { textAlign: 'center' } : align === 'end' ? dir.end : dir.start;
  return (
    <Text
      {...rest}
      style={[
        // body text 1.45, headings tighter
        { color: color ?? colors.ink, fontSize: size, lineHeight: Math.round(size * (size >= FS.xl ? 1.25 : 1.45)) },
        fonts ? { fontFamily: FONT_FAMILY[w] } : { fontWeight: FONT_WEIGHT[w] },
        a,
        style,
      ]}
    />
  );
}

/**
 * Renders the small HTML subset used in lesson content: <p>, <b>, <br>.
 * Anything else is stripped to text. Content is first-party (src/index.html), never user input.
 */
export function RichText({ html, size = FS.body, color }: { html: string; size?: number; color?: string }) {
  const paras = html
    .split(/<\/p>\s*/i)
    .map((p) => p.replace(/<p[^>]*>/gi, '').trim())
    .filter(Boolean);
  return (
    <View style={{ gap: S[3] }}>
      {paras.map((p, i) => {
        const parts = p.replace(/<br\s*\/?>/gi, '\n').split(/(<b>[\s\S]*?<\/b>)/i);
        return (
          <Txt key={i} size={size} color={color}>
            {parts.map((part, j) => {
              const bold = /^<b>/i.test(part);
              const text = decode(part.replace(/<[^>]+>/g, ''));
              return bold ? (
                <Txt key={j} w="bold" size={size} color={color}>
                  {text}
                </Txt>
              ) : (
                text
              );
            })}
          </Txt>
        );
      })}
    </View>
  );
}
const decode = (s: string) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, '\u00A0')
    // display-only: keep "55.50 ₪" together so the sign never wraps onto a line of its own
    .replace(/(\d) ₪/g, '$1\u00A0₪');

/** 24x24 stroke icon (same path data as the web app's SV()). */
export function Icon({ d, size = 22, color, stroke = 2, flip }: { d: string; size?: number; color: string; stroke?: number; flip?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={flip ? { transform: [{ scaleX: -1 }] } : undefined}>
      <Path d={d} stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
export const ICONS = {
  /** chevron pointing left; flip for "forward" in LTR */
  chevron: 'M15 6l-6 6 6 6',
  check: 'M5 12l5 5 9-10',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  flame: 'M12 22c4 0 7-2.8 7-7 0-4.6-4.2-7.2-5-12-2.6 2-4.5 4.8-4.5 7.6C8 9.4 7 8.3 6.6 7 5.6 8.6 5 10.6 5 13c0 5 3 9 7 9z',
  lock: 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z',
  sun: 'M12 4V2M12 22v-2M4 12H2M22 12h-2M5.6 5.6 4.2 4.2M19.8 19.8l-1.4-1.4M5.6 18.4l-1.4 1.4M19.8 4.2l-1.4 1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z',
  moon: 'M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10z',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z',
  play: 'M8 5v14l11-7z',
  pause: 'M8 5v14M16 5v14',
};
export const CAT_ICONS: Record<string, string> = {
  work: 'M4 7h16v12H4zM9 7V5h6v2',
  save: 'M4 19V9M10 19V5M16 19v-7M22 19H2',
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z',
  daily: 'M3 7h18v12H3zM3 11h18M7 15h3',
  teen: 'M12 3l2.5 5 5.5.8-4 3.9.9 5.5L12 15.6 7.1 18.2l.9-5.5-4-3.9 5.5-.8z',
  rights: 'M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z',
};

type BtnProps = Omit<PressableProps, 'style' | 'children'> & {
  label: string;
  kind?: 'primary' | 'secondary' | 'ghost';
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** Button with a ≥48 tap target. One `primary` per screen. */
export function Btn({ label, kind = 'primary', icon, style, disabled, ...rest }: BtnProps) {
  const { colors, dir } = useApp();
  const bg = kind === 'primary' ? colors.xp : kind === 'secondary' ? colors.surf2 : 'transparent';
  const fg = kind === 'primary' ? colors.onXp : kind === 'secondary' ? colors.ink : colors.link;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      hitSlop={4}
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: bg, flexDirection: dir.row, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 },
        kind === 'ghost' && { paddingHorizontal: S[2] },
        style,
      ]}
      {...rest}
    >
      {icon}
      <Txt w={kind === 'primary' ? 'heavy' : 'bold'} size={kind === 'primary' ? FS.lg : FS.body} color={fg} align="center">
        {label}
      </Txt>
    </Pressable>
  );
}

/** Small round icon button (≥48). */
export function IconBtn({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) {
  const { colors } = useApp();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.iconBtn, { backgroundColor: colors.soft, opacity: pressed ? 0.8 : 1 }]}
    >
      {children}
    </Pressable>
  );
}

export function Screen({ children, scroll = true, footer }: { children: ReactNode; scroll?: boolean; footer?: ReactNode }) {
  const { colors } = useApp();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      {scroll ? (
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.inner}>{children}</View>
        </ScrollView>
      ) : (
        <View style={[styles.inner, { flex: 1, paddingHorizontal: GUTTER }]}>{children}</View>
      )}
      {footer ? <View style={[styles.footer, { borderTopColor: colors.line, backgroundColor: colors.bg }]}><View style={styles.inner}>{footer}</View></View> : null}
    </SafeAreaView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors } = useApp();
  return <View style={[{ backgroundColor: colors.soft, borderRadius: R.lg, padding: S[4], gap: S[3] }, style]}>{children}</View>;
}

export function Pill({ label, color, bg }: { label: string; color: string; bg: string }) {
  return (
    <View style={{ alignSelf: 'flex-start', backgroundColor: bg, borderRadius: R.pill, paddingHorizontal: S[3], paddingVertical: S[1] }}>
      <Txt w="bold" size={FS.xs} color={color}>
        {label}
      </Txt>
    </View>
  );
}

/** Linear progress bar; `value` 0..1. Fills from the reading start. */
export function Bar({ value, color, track, label }: { value: number; color: string; track: string; label?: string }) {
  const { dir } = useApp();
  const pct = Math.max(0, Math.min(1, value));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(pct * 100) }}
      style={{ height: 8, borderRadius: 4, backgroundColor: track, flexDirection: dir.row, overflow: 'hidden' }}
    >
      <View style={{ width: `${pct * 100}%`, backgroundColor: color, borderRadius: 4 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: GUTTER, paddingBottom: S[10] },
  inner: { width: '100%', maxWidth: 560, alignSelf: 'center' },
  footer: { paddingHorizontal: GUTTER, paddingTop: S[3], paddingBottom: S[3], borderTopWidth: StyleSheet.hairlineWidth },
  btn: { minHeight: 56, borderRadius: R.md, paddingHorizontal: S[5], paddingVertical: S[3], alignItems: 'center', justifyContent: 'center', gap: S[2] },
  iconBtn: { width: TAP, height: TAP, borderRadius: TAP / 2, alignItems: 'center', justifyContent: 'center' },
});
