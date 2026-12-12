import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { CONTENT } from '@/content/generated';
import { Btn, Icon, ICONS, Screen, Txt } from '@/components/ui';
import { Logo } from '@/components/Logo';
import { t } from '@/i18n/ui';
import { tr } from '@/lib/content';
import { AGE_CHIPS, obApply, obInit, obReduce, type ObAction } from '@/lib/onboarding';
import { useApp } from '@/state/AppStateProvider';
import { catColor, FS, R, S, TAP, tint } from '@/theme';

export default function Onboarding() {
  const { lang, colors, dir, update } = useApp();
  const router = useRouter();
  const [ob, setOb] = useState(obInit);

  const dispatch = (a: ObAction) => {
    const r = obReduce(ob, a);
    if ('done' in r) {
      update((s) => obApply(s, r.done));
      router.replace('/home');
    } else setOb(r);
  };

  const st = ob.step;
  const footer = (
    <View style={{ gap: S[2] }}>
      <Btn label={st < 2 ? t(lang, 'cont') : t(lang, 'obGo')} onPress={() => dispatch({ type: 'next' })} />
      <Btn kind="ghost" label={st < 2 ? t(lang, 'skip') : t(lang, 'skipAll')} onPress={() => dispatch({ type: 'skip' })} />
    </View>
  );

  return (
    <Screen footer={footer}>
      {/* top bar: back + 3-step progress */}
      <View style={[styles.top, { flexDirection: dir.row }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t(lang, 'obBack')}
          disabled={st === 0}
          onPress={() => dispatch({ type: 'back' })}
          style={[styles.back, { opacity: st === 0 ? 0 : 1 }]}
        >
          <Icon d={ICONS.chevron} color={colors.ink} flip={dir.rtl} />
        </Pressable>
        <View
          accessibilityRole="progressbar"
          accessibilityLabel={t(lang, 'obProgress', { a: st + 1 })}
          accessibilityValue={{ min: 1, max: 3, now: st + 1 }}
          style={[styles.bars, { flexDirection: dir.row }]}
        >
          {[0, 1, 2].map((i) => (
            <View key={i} style={[styles.barSeg, { backgroundColor: i <= st ? colors.xp : colors.line }]} />
          ))}
        </View>
        <Txt size={FS.sm} color={colors.mute} w="medium">
          {st + 1}/3
        </Txt>
      </View>

      {st === 0 && (
        <View style={{ gap: S[4] }}>
          <View style={{ flexDirection: dir.row, alignItems: 'center', gap: S[3] }}>
            <Logo size={44} />
            <Txt w="bold" size={FS.lg}>
              {t(lang, 'welcome')}
            </Txt>
          </View>
          <Txt w="heavy" size={FS.xxl} accessibilityRole="header">
            {t(lang, 'obAgeH')}
          </Txt>
          <Txt color={colors.mute}>{t(lang, 'obAgeP')}</Txt>
          <TextInput
            accessibilityLabel={t(lang, 'obAgeLabel')}
            value={ob.age}
            onChangeText={(v) => dispatch({ type: 'age', value: v })}
            onSubmitEditing={() => dispatch({ type: 'next' })}
            keyboardType="number-pad"
            inputMode="numeric"
            returnKeyType="next"
            maxLength={3}
            placeholder={t(lang, 'obAgePh')}
            placeholderTextColor={colors.mute}
            style={[styles.input, dir.start, { color: colors.ink, backgroundColor: colors.soft, borderColor: ob.err ? colors.bad : colors.line }]}
          />
          {ob.err ? (
            <Txt color={colors.bad} accessibilityLiveRegion="polite" accessibilityRole="alert">
              {t(lang, 'obAgeErr')}
            </Txt>
          ) : null}
          <View style={[styles.wrap, { flexDirection: dir.row }]}>
            {AGE_CHIPS.map(([label, a]) => {
              const on = +ob.age === a;
              return (
                <Pressable
                  key={a}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  onPress={() => dispatch({ type: 'age', value: String(a) })}
                  style={[styles.chip, { backgroundColor: on ? tint(colors.xp, 0.22) : colors.soft, borderColor: on ? colors.xp : 'transparent' }]}
                >
                  <Txt w="medium" align="center">
                    {label === 'עד 17' ? t(lang, 'age17') : label}
                  </Txt>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      {st === 1 && (
        <View style={{ gap: S[4] }}>
          <Txt w="heavy" size={FS.xxl} accessibilityRole="header">
            {t(lang, 'obStH')}
          </Txt>
          <Txt color={colors.mute}>{t(lang, 'obStP')}</Txt>
          <View accessibilityLabel={t(lang, 'obStGroup')} style={{ gap: S[3] }}>
            {CONTENT.status.map((x) => {
              const on = ob.st.includes(x.id);
              const c = catColor(colors, x.color);
              return (
                <Pressable
                  key={x.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${tr(x.name, lang)}, ${tr(x.sub, lang)}`}
                  onPress={() => dispatch({ type: 'toggleStatus', id: x.id })}
                  style={[styles.opt, { flexDirection: dir.row, backgroundColor: colors.soft, borderColor: on ? colors.xp : 'transparent' }]}
                >
                  <View style={[styles.optIc, { backgroundColor: tint(c) }]}>
                    <Icon d={x.icon} color={c} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Txt w="bold">{tr(x.name, lang)}</Txt>
                    <Txt size={FS.sm} color={colors.mute}>
                      {tr(x.sub, lang)}
                    </Txt>
                  </View>
                  <View style={[styles.box, { borderColor: on ? colors.xp : colors.mute, backgroundColor: on ? colors.xp : 'transparent' }]}>
                    {on ? <Icon d={ICONS.check} size={16} stroke={3} color={colors.onXp} /> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}

      {st === 2 && (
        <View style={{ gap: S[4] }}>
          <Txt w="heavy" size={FS.xxl} accessibilityRole="header">
            {t(lang, 'obIntH')}
          </Txt>
          <Txt color={colors.mute}>{t(lang, 'obIntP')}</Txt>
          <View style={[styles.wrap, { flexDirection: dir.row }]}>
            {CONTENT.interests.map((x, i) => {
              const on = ob.ints.includes(i);
              const c = catColor(colors, x.color);
              return (
                <Pressable
                  key={i}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  onPress={() => dispatch({ type: 'toggleInt', i })}
                  style={[styles.chip, { flexDirection: dir.row, gap: S[2], backgroundColor: on ? tint(c, 0.22) : colors.soft, borderColor: on ? c : 'transparent' }]}
                >
                  <Icon d={on ? ICONS.check : ICONS.plus} size={18} stroke={2.4} color={on ? c : colors.mute} />
                  <Txt w="medium">{tr(x.name, lang)}</Txt>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: 'center', gap: S[3], paddingTop: S[2], paddingBottom: S[5] },
  back: { width: TAP, height: TAP, alignItems: 'center', justifyContent: 'center' },
  bars: { flex: 1, gap: S[2] },
  barSeg: { flex: 1, height: 6, borderRadius: 3 },
  input: { minHeight: 56, borderRadius: R.md, borderWidth: 2, paddingHorizontal: S[4], fontSize: FS.xl },
  wrap: { flexWrap: 'wrap', gap: S[2] },
  chip: { minHeight: TAP, paddingHorizontal: S[4], borderRadius: R.pill, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  opt: { alignItems: 'center', gap: S[3], padding: S[4], borderRadius: R.lg, borderWidth: 2, minHeight: 72 },
  optIc: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  box: { width: 26, height: 26, borderRadius: 8, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
