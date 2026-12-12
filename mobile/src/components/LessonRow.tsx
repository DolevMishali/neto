import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { t, type UIKey } from '@/i18n/ui';
import { tr, type Lesson } from '@/lib/content';
import { canPlay, lessonStatus, type LessonStatus } from '@/lib/progress';
import { useApp } from '@/state/AppStateProvider';
import { FS, R, S, tint } from '@/theme';
import { Icon, ICONS, Txt } from './ui';

export const STATUS_KEY: Record<LessonStatus, UIKey> = {
  done: 'stDone',
  available: 'stAvailable',
  needsPrev: 'stNeedsPrev',
  soon: 'stSoon',
};

/**
 * A lesson in a list. Playable lessons (available / done+migrated) open the player; locked or
 * not-yet-migrated lessons are not buttons that start anything: they open the topic instead
 * (`fallbackTopic`) or are inert, so the lock can't be bypassed from a list or search.
 */
export function LessonRow({ lesson, accent, fallbackTopic, showTopic }: { lesson: Lesson; accent: string; fallbackTopic?: boolean; showTopic?: string }) {
  const { state, lang, colors, dir } = useApp();
  const router = useRouter();
  const st = lessonStatus(state, lesson);
  const playable = canPlay(st) && Array.isArray(lesson.steps);
  const statusText = t(lang, STATUS_KEY[st]);
  const meta = [showTopic, t(lang, 'minutes', { n: lesson.min }), statusText, st === 'done' ? `${state.progress.done[lesson.id]}%` : null].filter(Boolean).join(' · ');
  const onPress = playable
    ? () => router.push({ pathname: '/lesson/[id]', params: { id: lesson.id } })
    : fallbackTopic
      ? () => router.push({ pathname: '/topic/[id]', params: { id: lesson.topic } })
      : undefined;

  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityState={{ disabled: !onPress }}
      accessibilityLabel={`${t(lang, 'lessonN', { n: lesson.i + 1 })}: ${tr(lesson.name, lang)}. ${meta}`}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { flexDirection: dir.row, backgroundColor: playable ? colors.soft : colors.surf2, opacity: pressed ? 0.85 : 1 },
      ]}
    >
      <View style={[styles.node, { backgroundColor: st === 'done' ? accent : playable ? tint(accent, 0.25) : colors.line }]}>
        {st === 'done' ? (
          <Icon d={ICONS.check} color={colors.bg} stroke={3} />
        ) : st === 'needsPrev' ? (
          <Icon d={ICONS.lock} color={colors.mute} size={20} />
        ) : (
          <Txt w="heavy" color={playable ? accent : colors.mute} align="center">
            {lesson.i + 1}
          </Txt>
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt w="bold" color={playable || st === 'done' ? colors.ink : colors.mute}>
          {tr(lesson.name, lang)}
        </Txt>
        <Txt size={FS.sm} color={colors.mute}>
          {meta}
        </Txt>
      </View>
      {onPress ? <Icon d={ICONS.chevron} color={colors.mute} flip={!dir.rtl} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', gap: S[3], padding: S[4], borderRadius: R.lg, minHeight: 72 },
  node: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
