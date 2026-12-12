import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { CONTENT } from '@/content/generated';
import { tr } from '@/lib/content';
import { useApp } from '@/state/AppStateProvider';
import { FS, R, S } from '@/theme';
import { Txt } from './ui';

/**
 * The sample payslip from the web app (slipDoc), drawn natively.
 * In tour mode each section is a button; the active one is highlighted.
 */
export function Slip({
  active,
  onPick,
  onSectionLayout,
}: {
  active?: string;
  onPick?: (key: string) => void;
  onSectionLayout?: (key: string, y: number) => void;
}) {
  const { lang, colors, dir } = useApp();
  const slip = CONTENT.slip;
  const stopTitle = (k: string) => tr(CONTENT.tourStops.find((s) => s.key === k)?.title, lang);

  return (
    <View>
      <View style={[styles.doc, { backgroundColor: colors.soft, borderColor: colors.line }]}>
        <View style={[styles.dh, { flexDirection: dir.row, borderBottomColor: colors.line }]}>
          <Txt w="bold" style={{ flex: 1 }}>
            {tr(slip.title, lang)}
          </Txt>
          <Txt size={FS.xs} color={colors.mute}>
            {tr(slip.subtitle, lang)}
          </Txt>
        </View>
        {slip.sections.map((sec) => {
          const on = active === sec.key;
          const body = (
            <>
              {sec.head ? (
                <Txt w="bold" size={FS.sm} color={on ? colors.ink : colors.mute}>
                  {tr(sec.head, lang)}
                </Txt>
              ) : null}
              {sec.rows.map((r, i) => {
                const isNet = sec.key === 'net' && i === sec.rows.length - 1;
                return (
                  <View key={i} style={[styles.ln, { flexDirection: dir.row }]}>
                    <Txt size={isNet ? FS.body : FS.sm} w={sec.total || isNet ? 'bold' : 'regular'} style={{ flex: 1 }}>
                      {tr(r.label, lang)}
                    </Txt>
                    {/* isolate each value: numbers stay LTR, Hebrew values (e.g. seniority) stay RTL */}
                    <Txt size={isNet ? FS.body : FS.sm} w={sec.total || isNet ? 'heavy' : 'medium'} align="end" color={isNet ? colors.xp : undefined}>
                      {`\u2068${tr(r.value, lang)}\u2069`}
                    </Txt>
                  </View>
                );
              })}
            </>
          );
          const style = [
            styles.sec,
            { borderColor: on ? colors.xp : 'transparent', backgroundColor: on ? 'rgba(245,180,0,.10)' : 'transparent' },
          ];
          const onLayout = (e: LayoutChangeEvent) => onSectionLayout?.(sec.key, e.nativeEvent.layout.y);
          return onPick ? (
            <Pressable
              key={sec.key}
              accessibilityRole="button"
              accessibilityLabel={stopTitle(sec.key)}
              accessibilityState={{ selected: on }}
              onPress={() => onPick(sec.key)}
              onLayout={onLayout}
              style={style}
            >
              {body}
            </Pressable>
          ) : (
            <View key={sec.key} style={style} onLayout={onLayout}>
              {body}
            </View>
          );
        })}
      </View>
      <Txt size={FS.xs} color={colors.mute} style={{ marginTop: S[2] }}>
        {tr(slip.note, lang)}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  doc: { borderRadius: R.md, borderWidth: 1, padding: S[2], gap: 2 },
  dh: { alignItems: 'center', gap: S[2], paddingHorizontal: S[2], paddingBottom: S[2], marginBottom: S[1], borderBottomWidth: 1 },
  sec: { borderWidth: 2, borderRadius: R.sm, paddingHorizontal: S[2], paddingVertical: S[2], gap: 2 },
  ln: { alignItems: 'baseline', gap: S[2] },
});
