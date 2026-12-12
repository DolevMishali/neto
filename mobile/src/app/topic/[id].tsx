import { useLocalSearchParams, useRouter } from 'expo-router';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { LessonRow } from '@/components/LessonRow';
import { Bar, Btn, Icon, ICONS, Screen, Txt } from '@/components/ui';
import { t } from '@/i18n/ui';
import { catOf, getTopic, tr } from '@/lib/content';
import { topicDone } from '@/lib/progress';
import { useApp } from '@/state/AppStateProvider';
import { catColor, FS, R, S, TAP } from '@/theme';

/** Real topic detail: lesson path from the web content, with done / available / locked / coming-soon. */
export default function TopicScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { state, lang, colors, dir } = useApp();
  const topic = id ? getTopic(id) : undefined;
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/home'));

  if (!topic) {
    return (
      <Screen>
        <View style={{ paddingTop: S[10], gap: S[4] }}>
          <Txt w="bold" size={FS.lg}>
            {t(lang, 'notFound')}
          </Txt>
          <Btn label={t(lang, 'goHome')} onPress={() => router.replace('/home')} />
        </View>
      </Screen>
    );
  }
  const cat = catOf(topic.id);
  const c = catColor(colors, cat?.color ?? 'work');
  const catName = tr(cat?.name, lang);
  const done = topicDone(state, topic.id);
  const total = topic.lessons.length;

  return (
    <Screen>
      {/* accessible name includes the visible text, so voice control ("tap Work") works */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={catName ? `${t(lang, 'back')}: ${catName}` : t(lang, 'back')}
        onPress={goBack}
        style={[styles.back, { flexDirection: dir.row }]}
      >
        <Icon d={ICONS.chevron} color={colors.mute} flip={dir.rtl} />
        <Txt color={colors.mute} w="medium">
          {catName || t(lang, 'back')}
        </Txt>
      </Pressable>

      <View style={[styles.band, { backgroundColor: colors.soft, borderTopColor: c }]}>
        <Txt w="heavy" size={FS.xxl} accessibilityRole="header">
          {tr(topic.name, lang)}
        </Txt>
        <Txt color={colors.mute}>{tr(topic.desc, lang)}</Txt>
        <View style={{ gap: S[2], marginTop: S[2] }}>
          <Bar value={done / total} color={c} track={colors.line} label={t(lang, 'topicProgress', { a: done, b: total })} />
          <Txt size={FS.sm} color={colors.mute}>
            {t(lang, 'topicProgress', { a: done, b: total })}
          </Txt>
        </View>
      </View>

      <View style={{ gap: S[3] }}>
        {topic.lessons.map((l) => (
          <LessonRow key={l.id} lesson={{ ...l, topic: topic.id }} accent={c} />
        ))}
      </View>

      {topic.kz.length ? (
        <View style={[styles.kz, { backgroundColor: colors.soft }]}>
          <Txt w="bold" accessibilityRole="header">
            {t(lang, 'deepen')}
          </Txt>
          {topic.kz.map((k) => (
            <Pressable
              key={k.url}
              accessibilityRole="link"
              accessibilityHint={t(lang, 'opensBrowser')}
              onPress={() => Linking.openURL(k.url).catch(() => {})}
              style={[styles.link, { flexDirection: dir.row, borderTopColor: colors.line }]}
            >
              <Txt color={colors.link} w="medium" style={{ flex: 1 }}>
                {tr(k.label, lang)}
              </Txt>
              <Icon d={ICONS.chevron} color={colors.link} size={18} flip={!dir.rtl} />
            </Pressable>
          ))}
        </View>
      ) : null}
      <Txt size={FS.xs} color={colors.mute} style={{ marginTop: S[5] }}>
        {t(lang, 'disclaimer')}
      </Txt>
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { alignItems: 'center', gap: S[1], minHeight: TAP, alignSelf: 'flex-start', marginTop: S[3] },
  band: { borderRadius: R.lg, padding: S[5], gap: S[2], borderTopWidth: 5, marginVertical: S[4] },
  kz: { borderRadius: R.lg, padding: S[4], marginTop: S[5], gap: S[1] },
  link: { alignItems: 'center', minHeight: TAP, borderTopWidth: StyleSheet.hairlineWidth, gap: S[2] },
});
