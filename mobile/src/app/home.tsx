import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Bar, Btn, CAT_ICONS, Icon, IconBtn, ICONS, Pill, Screen, Txt } from '@/components/ui';
import { greeting, lessonsLabel, t } from '@/i18n/ui';
import { catOf, isMigrated, TOPICS, tr } from '@/lib/content';
import { topicDone } from '@/lib/progress';
import { heroLesson, recTopics } from '@/lib/recommend';
import { useApp } from '@/state/AppStateProvider';
import { catColor, FS, R, S, TAP, tint } from '@/theme';

const BOOK = 'M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5zM4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5';

export default function Home() {
  const { state, lang, colors, dir, update, storage } = useApp();
  const router = useRouter();
  const hero = heroLesson(state);
  const heroTopic = hero ? TOPICS[hero.lesson.topic] : null;
  const recs = recTopics(state.profile)
    .filter((id) => !hero || id !== hero.lesson.topic)
    .slice(0, 5);
  const streak = state.progress.streak;

  const toggleLang = () => update((s) => ({ ...s, prefs: { ...s.prefs, lang: s.prefs.lang === 'he' ? 'en' : 'he' } }));
  const toggleTheme = () => update((s) => ({ ...s, prefs: { ...s.prefs, theme: s.prefs.theme === 'dark' ? 'light' : 'dark' } }));

  return (
    <Screen>
      {/* header */}
      <View style={[styles.head, { flexDirection: dir.row }]}>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt size={FS.sm} color={colors.mute}>
            {greeting(lang)}
          </Txt>
          <Txt w="heavy" size={FS.xxl} accessibilityRole="header">
            {t(lang, 'homeTitle')}
          </Txt>
        </View>
        <View
          accessible
          accessibilityLabel={`${streak} ${t(lang, 'streakA11y')}`}
          style={[styles.streak, { flexDirection: dir.row, backgroundColor: colors.soft }]}
        >
          <Icon d={ICONS.flame} size={18} stroke={2.2} color={colors.home} />
          <Txt w="bold">
            {streak} {streak === 1 ? t(lang, 'day') : t(lang, 'days')}
          </Txt>
        </View>
      </View>
      <View style={[styles.settings, { flexDirection: dir.row }]}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/learn')}
          style={({ pressed }) => [styles.learnBtn, { flexDirection: dir.row, backgroundColor: colors.soft, opacity: pressed ? 0.85 : 1 }]}
        >
          <Icon d={BOOK} color={colors.link} />
          <Txt w="bold" color={colors.ink}>
            {t(lang, 'learn')}
          </Txt>
        </Pressable>
        <View style={{ flex: 1 }} />
        <IconBtn label={t(lang, 'settingsLangA11y')} onPress={toggleLang}>
          <Icon d={ICONS.globe} color={colors.ink} />
        </IconBtn>
        <IconBtn label={state.prefs.theme === 'dark' ? t(lang, 'themeToLight') : t(lang, 'themeToDark')} onPress={toggleTheme}>
          <Icon d={state.prefs.theme === 'dark' ? ICONS.sun : ICONS.moon} color={colors.ink} />
        </IconBtn>
      </View>

      {storage !== 'ok' ? (
        <View accessibilityRole="alert" style={[styles.warn, { backgroundColor: colors.badBg }]}>
          <Txt size={FS.sm}>{t(lang, storage === 'failing' ? 'storageWarn' : 'storageRecovered')}</Txt>
        </View>
      ) : null}

      {/* main lesson card: the one primary action on this screen */}
      {hero && heroTopic ? (
        <View style={[styles.hero, { backgroundColor: colors.hero }]}>
          {(() => {
            const total = heroTopic.lessons.length;
            const done = topicDone(state, heroTopic.id);
            const pill = hero.kind === 'replay' ? t(lang, 'allAvailableDone') : done ? t(lang, 'continueWhere') : t(lang, 'nextLesson');
            return (
              <>
                <Pill label={pill} color="#ffd24d" bg="rgba(245,180,0,.16)" />
                <Txt size={FS.sm} color={colors.heroMute}>
                  {tr(heroTopic.name, lang)} · {t(lang, 'lessonOf', { a: hero.lesson.i + 1, b: total })}
                </Txt>
                <View style={{ gap: S[1] }}>
                  <Txt w="heavy" size={FS.xl} color={colors.heroInk}>
                    {tr(hero.lesson.name, lang)}
                  </Txt>
                  <Txt color={colors.heroMute}>{tr(heroTopic.desc, lang)}</Txt>
                </View>
                <View style={{ gap: S[2] }}>
                  <Bar value={done / total} color={colors.xp} track="rgba(255,255,255,.14)" label={`${done}/${total}`} />
                  <Txt size={FS.xs} color={colors.heroMute}>
                    {done}/{total} · {t(lang, 'minShort', { n: hero.lesson.min })}
                  </Txt>
                </View>
                <Btn
                  label={hero.kind === 'replay' ? t(lang, 'replay') : done ? t(lang, 'cont') : t(lang, 'start')}
                  onPress={() => router.push({ pathname: '/lesson/[id]', params: { id: hero.lesson.id } })}
                  icon={<Icon d={ICONS.play} size={18} color={colors.onXp} flip={dir.rtl} />}
                />
              </>
            );
          })()}
        </View>
      ) : null}

      {hero?.kind === 'next' && hero.webNext ? (
        <Txt size={FS.sm} color={colors.mute} style={{ marginBottom: S[4] }}>
          {t(lang, 'webNextNote', { name: tr(hero.webNext.name, lang) })}
        </Txt>
      ) : null}

      {/* recommendations, from the same rules as the web app */}
      {recs.length ? (
        <View style={{ gap: S[3] }}>
          <View style={{ flexDirection: dir.row, alignItems: 'center', gap: S[3] }}>
            <Txt w="heavy" size={FS.lg} accessibilityRole="header" style={{ flex: 1 }}>
              {state.profile.age ? t(lang, 'recommendedAge', { n: state.profile.age }) : t(lang, 'recommended')}
            </Txt>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`${t(lang, 'learnAll')}: ${t(lang, 'learn')}`}
              onPress={() => router.push('/learn')}
              style={styles.allLink}
            >
              <Txt w="bold" color={colors.link}>
                {t(lang, 'learnAll')}
              </Txt>
            </Pressable>
          </View>
          <Txt size={FS.sm} color={colors.mute}>
            {t(lang, 'migrationNote')}
          </Txt>
          {recs.map((id) => {
            const tp = TOPICS[id];
            const cat = catOf(id);
            const c = catColor(colors, cat?.color ?? 'work');
            const mins = tp.lessons.reduce((a, l) => a + l.min, 0);
            const playable = tp.lessons.some(isMigrated);
            return (
              <Pressable
                key={id}
                accessibilityRole="button"
                accessibilityLabel={`${tr(tp.name, lang)}, ${lessonsLabel(lang, tp.lessons.length)}, ${t(lang, 'minShort', { n: mins })}`}
                onPress={() => router.push({ pathname: '/topic/[id]', params: { id } })}
                style={({ pressed }) => [styles.rec, { flexDirection: dir.row, backgroundColor: colors.soft, opacity: pressed ? 0.85 : 1 }]}
              >
                <View style={[styles.recIc, { backgroundColor: tint(c) }]}>
                  <Icon d={CAT_ICONS[cat?.id ?? 'work']} color={c} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt w="bold">{tr(tp.name, lang)}</Txt>
                  <Txt size={FS.sm} color={colors.mute}>
                    {lessonsLabel(lang, tp.lessons.length)} · {t(lang, 'minShort', { n: mins })}
                    {playable ? '' : ` · ${t(lang, 'notMigrated')}`}
                  </Txt>
                </View>
                <Icon d={ICONS.chevron} color={colors.mute} flip={!dir.rtl} />
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <Txt size={FS.xs} color={colors.mute} style={{ marginTop: S[6] }}>
        {t(lang, 'disclaimer')}
      </Txt>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'flex-end', gap: S[3], paddingTop: S[6] },
  settings: { gap: S[2], paddingTop: S[3], paddingBottom: S[4] },
  streak: { alignItems: 'center', gap: S[2], paddingHorizontal: S[3], minHeight: 40, borderRadius: R.pill },
  learnBtn: { alignItems: 'center', gap: S[2], minHeight: TAP, paddingHorizontal: S[4], borderRadius: R.pill },
  allLink: { minHeight: TAP, minWidth: TAP, alignItems: 'center', justifyContent: 'center' },
  warn: { padding: S[3], borderRadius: R.sm, marginBottom: S[4] },
  hero: { borderRadius: R.xl, padding: S[5], gap: S[4], marginBottom: S[4] },
  rec: { alignItems: 'center', gap: S[3], padding: S[4], borderRadius: R.lg, minHeight: 72 },
  recIc: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
