import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LessonRow } from '@/components/LessonRow';
import { Bar, CAT_ICONS, Icon, ICONS, Txt } from '@/components/ui';
import { lessonsLabel, t } from '@/i18n/ui';
import { catOf, isMigrated, TOPICS, tr } from '@/lib/content';
import { topicDone } from '@/lib/progress';
import { catsOrdered } from '@/lib/recommend';
import { normalize, search, type SearchHit } from '@/lib/search';
import { useApp } from '@/state/AppStateProvider';
import { catColor, FS, GUTTER, R, S, TAP, tint } from '@/theme';

const SEARCH_ICON = 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-3.5-3.5';

/** Search text and the "coming soon" toggle survive leaving Learn (web: the global `LQ`). The scroll
 *  position is kept by the navigation stack when coming back from a topic. */
const memory = { q: '', soonOpen: false };

type Row =
  | { k: 'availHeader' }
  | { k: 'availTopic'; id: string }
  | { k: 'soonHeader'; topics: number; lessons: number }
  | { k: 'cat'; id: string }
  | { k: 'soonTopic'; id: string }
  | { k: 'count'; n: number }
  | { k: 'hit'; hit: SearchHit }
  | { k: 'empty' };

const rowKey = (r: Row, i: number) =>
  r.k === 'hit' ? `hit-${r.hit.kind}-${r.hit.kind === 'lesson' ? r.hit.lesson.id : r.hit.topicId}` : 'id' in r ? `${r.k}-${r.id}` : `${r.k}-${i}`;

export default function Learn() {
  const { state, lang, colors, dir } = useApp();
  const router = useRouter();
  const [q, setQ] = useState(memory.q);
  const [soonOpen, setSoonOpen] = useState(memory.soonOpen);

  const setQuery = (v: string) => {
    memory.q = v;
    setQ(v);
  };
  const toggleSoon = () => {
    memory.soonOpen = !soonOpen;
    setSoonOpen(!soonOpen);
  };

  const rows = useMemo<Row[]>(() => {
    if (normalize(q)) {
      const hits = search(q, lang);
      return hits.length ? [{ k: 'count', n: hits.length }, ...hits.map((hit) => ({ k: 'hit' as const, hit }))] : [{ k: 'empty' }];
    }
    const cats = catsOrdered(state.profile.age);
    const order = cats.flatMap((c) => c.topics);
    const avail = order.filter((id) => TOPICS[id].lessons.some(isMigrated));
    const soon = order.filter((id) => !avail.includes(id));
    const out: Row[] = avail.length ? [{ k: 'availHeader' }, ...avail.map((id) => ({ k: 'availTopic' as const, id }))] : [];
    out.push({ k: 'soonHeader', topics: soon.length, lessons: soon.reduce((a, id) => a + TOPICS[id].lessons.length, 0) });
    if (soonOpen)
      for (const c of cats) {
        const ts = c.topics.filter((id) => soon.includes(id));
        if (!ts.length) continue;
        out.push({ k: 'cat', id: c.id });
        ts.forEach((id) => out.push({ k: 'soonTopic', id }));
      }
    return out;
  }, [q, lang, soonOpen, state.profile.age]);

  const header = (
    <View style={{ gap: S[4], paddingBottom: S[4] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t(lang, 'back')}: ${t(lang, 'goHome')}`}
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))}
        style={[styles.back, { flexDirection: dir.row }]}
      >
        <Icon d={ICONS.chevron} color={colors.mute} flip={dir.rtl} />
        <Txt color={colors.mute} w="medium">
          {t(lang, 'goHome')}
        </Txt>
      </Pressable>
      <Txt w="heavy" size={FS.xxl} accessibilityRole="header">
        {t(lang, 'learn')}
      </Txt>
      <View style={[styles.search, { flexDirection: dir.row, backgroundColor: colors.soft, borderColor: colors.line }]}>
        <Icon d={SEARCH_ICON} color={colors.mute} stroke={2.2} />
        <TextInput
          accessibilityLabel={t(lang, 'searchLabel')}
          value={q}
          onChangeText={setQuery}
          placeholder={t(lang, 'searchPh')}
          placeholderTextColor={colors.mute}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          style={[styles.input, dir.start, { color: colors.ink }]}
        />
        {q ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t(lang, 'searchClear')} onPress={() => setQuery('')} style={styles.clear}>
            <Icon d={ICONS.close} color={colors.mute} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );

  const renderItem = ({ item: r }: { item: Row }) => {
    switch (r.k) {
      case 'availHeader':
        return (
          <Txt w="heavy" size={FS.lg} accessibilityRole="header" style={{ marginBottom: S[3] }}>
            {t(lang, 'availableNow')}
          </Txt>
        );
      case 'availTopic': {
        const tp = TOPICS[r.id];
        const c = catColor(colors, catOf(r.id)?.color ?? 'work');
        const done = topicDone(state, r.id);
        return (
          <View style={{ gap: S[3], marginBottom: S[5] }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${tr(tp.name, lang)}. ${t(lang, 'topicProgress', { a: done, b: tp.lessons.length })}`}
              onPress={() => router.push({ pathname: '/topic/[id]', params: { id: r.id } })}
              style={[styles.topicHead, { backgroundColor: colors.soft, borderTopColor: c }]}
            >
              <View style={{ flexDirection: dir.row, alignItems: 'center', gap: S[3] }}>
                <View style={[styles.ic, { backgroundColor: tint(c) }]}>
                  <Icon d={CAT_ICONS[catOf(r.id)?.id ?? 'work']} color={c} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt w="bold" size={FS.lg}>
                    {tr(tp.name, lang)}
                  </Txt>
                  <Txt size={FS.sm} color={colors.mute}>
                    {t(lang, 'topicProgress', { a: done, b: tp.lessons.length })}
                  </Txt>
                </View>
                <Icon d={ICONS.chevron} color={colors.mute} flip={!dir.rtl} />
              </View>
              <Bar value={done / tp.lessons.length} color={c} track={colors.line} />
            </Pressable>
            {tp.lessons.map((l) => (
              <LessonRow key={l.id} lesson={{ ...l, topic: r.id }} accent={c} />
            ))}
          </View>
        );
      }
      case 'soonHeader':
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: soonOpen }}
            onPress={toggleSoon}
            style={[styles.soon, { flexDirection: dir.row, backgroundColor: colors.surf2 }]}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Txt w="bold">{t(lang, 'comingSoon')}</Txt>
              <Txt size={FS.sm} color={colors.mute}>
                {t(lang, 'comingSoonCount', { t: r.topics, l: r.lessons })}
              </Txt>
              {soonOpen ? (
                <Txt size={FS.sm} color={colors.mute}>
                  {t(lang, 'comingSoonHint')}
                </Txt>
              ) : null}
            </View>
            <View style={{ transform: [{ rotate: soonOpen ? '90deg' : '-90deg' }] }}>
              <Icon d={ICONS.chevron} color={colors.mute} />
            </View>
          </Pressable>
        );
      case 'cat': {
        const c = catsOrdered(null).find((x) => x.id === r.id)!;
        return (
          <Txt w="bold" color={colors.mute} style={{ marginTop: S[5], marginBottom: S[2] }} accessibilityRole="header">
            {tr(c.name, lang)}
          </Txt>
        );
      }
      case 'soonTopic': {
        const tp = TOPICS[r.id];
        const mins = tp.lessons.reduce((a, l) => a + l.min, 0);
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${tr(tp.name, lang)}, ${lessonsLabel(lang, tp.lessons.length)}, ${t(lang, 'stSoon')}`}
            onPress={() => router.push({ pathname: '/topic/[id]', params: { id: r.id } })}
            style={({ pressed }) => [styles.soonRow, { flexDirection: dir.row, borderBottomColor: colors.line, opacity: pressed ? 0.7 : 1 }]}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Txt w="medium">{tr(tp.name, lang)}</Txt>
              <Txt size={FS.sm} color={colors.mute}>
                {lessonsLabel(lang, tp.lessons.length)} · {t(lang, 'minShort', { n: mins })}
              </Txt>
            </View>
            <Icon d={ICONS.chevron} color={colors.mute} size={18} flip={!dir.rtl} />
          </Pressable>
        );
      }
      case 'count':
        return (
          <Txt size={FS.sm} color={colors.mute} accessibilityLiveRegion="polite" style={{ marginBottom: S[3] }}>
            {r.n === 1 ? t(lang, 'searchOne') : t(lang, 'searchCount', { n: r.n })}
          </Txt>
        );
      case 'empty':
        return (
          <View style={[styles.empty, { backgroundColor: colors.soft }]} accessibilityLiveRegion="polite">
            <Txt>{t(lang, 'searchEmpty', { q: q.trim() })}</Txt>
            <Pressable accessibilityRole="button" onPress={() => setQuery('')} style={styles.emptyBtn}>
              <Txt w="bold" color={colors.link}>
                {t(lang, 'searchClear')}
              </Txt>
            </Pressable>
          </View>
        );
      case 'hit': {
        const h = r.hit;
        const c = catColor(colors, catOf(h.topicId)?.color ?? 'work');
        if (h.kind === 'lesson')
          return (
            <View style={{ marginBottom: S[3] }}>
              <LessonRow lesson={h.lesson} accent={c} fallbackTopic showTopic={tr(TOPICS[h.topicId].name, lang)} />
            </View>
          );
        const tp = TOPICS[h.topicId];
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t(lang, 'kindTopic')}: ${tr(tp.name, lang)}`}
            onPress={() => router.push({ pathname: '/topic/[id]', params: { id: h.topicId } })}
            style={({ pressed }) => [styles.hit, { flexDirection: dir.row, backgroundColor: colors.soft, opacity: pressed ? 0.85 : 1 }]}
          >
            <View style={[styles.kind, { backgroundColor: tint(c) }]}>
              <Txt size={FS.xs} w="bold" color={c} align="center">
                {t(lang, 'kindTopic')}
              </Txt>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt w="bold">{tr(tp.name, lang)}</Txt>
              <Txt size={FS.sm} color={colors.mute}>
                {tr(tp.desc, lang)}
              </Txt>
            </View>
          </Pressable>
        );
      }
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <FlatList
        data={rows}
        keyExtractor={rowKey}
        renderItem={renderItem}
        ListHeaderComponent={header}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.content}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: GUTTER, paddingBottom: S[10], width: '100%', maxWidth: 560 + GUTTER * 2, alignSelf: 'center' },
  back: { alignItems: 'center', gap: S[1], minHeight: TAP, alignSelf: 'flex-start', marginTop: S[3] },
  search: { alignItems: 'center', gap: S[2], borderRadius: R.md, borderWidth: 1, paddingHorizontal: S[3], minHeight: 52 },
  input: { flex: 1, fontSize: FS.body, minHeight: TAP, paddingVertical: S[2] },
  clear: { width: TAP, height: TAP, alignItems: 'center', justifyContent: 'center' },
  topicHead: { borderRadius: R.lg, padding: S[4], gap: S[3], borderTopWidth: 4 },
  ic: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  soon: { alignItems: 'center', gap: S[3], padding: S[4], borderRadius: R.lg, minHeight: 64 },
  soonRow: { alignItems: 'center', gap: S[3], paddingVertical: S[3], minHeight: 60, borderBottomWidth: StyleSheet.hairlineWidth },
  empty: { borderRadius: R.lg, padding: S[4], gap: S[2] },
  emptyBtn: { minHeight: TAP, justifyContent: 'center', alignSelf: 'flex-start' },
  hit: { alignItems: 'center', gap: S[3], padding: S[4], borderRadius: R.lg, minHeight: 64, marginBottom: S[3] },
  kind: { borderRadius: R.pill, paddingHorizontal: S[2], paddingVertical: S[1], minWidth: 52 },
});
