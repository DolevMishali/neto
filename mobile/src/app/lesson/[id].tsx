import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CONTENT } from '@/content/generated';
import type { CardStep, QuestionStep, Topic } from '@/content/types';
import { Slip } from '@/components/Slip';
import { Bar, Btn, Icon, ICONS, IconBtn, Pill, RichText, Screen, Txt } from '@/components/ui';
import { t } from '@/i18n/ui';
import { getLesson, isMigrated, TOPICS, tr, type Lesson } from '@/lib/content';
import * as E from '@/lib/lessonEngine';
import { isOpen, type FinishOutcome } from '@/lib/progress';
import { heroLesson } from '@/lib/recommend';
import { useApp } from '@/state/AppStateProvider';
import { catColor, FS, GUTTER, R, S, tint } from '@/theme';

const STOPS = CONTENT.tourStops;
const N_STOPS = STOPS.length;
/** Tour autoplay interval, as on the web (7s). */
const PLAY_MS = 7000;
const END_TAP_GUARD_MS = 700;

export default function LessonRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, lang } = useApp();
  const router = useRouter();
  const lesson = id ? getLesson(id) : undefined;
  // Checked once on mount: finishing the lesson changes progress but must not unmount the player.
  const [playable] = useState(() => !!lesson && isMigrated(lesson) && isOpen(state, lesson));
  if (!lesson || !playable) {
    return (
      <Screen>
        <View style={{ paddingTop: S[10], gap: S[4] }}>
          <Txt w="bold" size={FS.lg}>
            {lesson ? `${tr(lesson.name, lang)}: ${t(lang, isMigrated(lesson) ? 'stNeedsPrev' : 'notMigrated')}` : t(lang, 'notFound')}
          </Txt>
          {lesson ? (
            <Btn
              label={t(lang, 'toTopic', { name: tr(TOPICS[lesson.topic].name, lang) })}
              onPress={() => router.replace({ pathname: '/topic/[id]', params: { id: lesson.topic } })}
            />
          ) : null}
          <Btn kind={lesson ? 'secondary' : 'primary'} label={t(lang, 'goHome')} onPress={() => router.replace('/home')} />
        </View>
      </Screen>
    );
  }
  return <Player key={lesson.id} lesson={lesson} />;
}

function Player({ lesson }: { lesson: Lesson }) {
  const router = useRouter();
  const { lang, colors, dir, completeLesson } = useApp();
  const topic = TOPICS[lesson.topic];
  const accent = catColor(colors, CONTENT.cats.find((c) => c.id === topic.cat)?.color ?? 'work');
  /** Identifies this run of the lesson; finishing is applied once per token. */
  const [token] = useState(() => `${lesson.id}@${Date.now()}`);
  const [run, setRun] = useState(() => E.startRun(lesson.id, lesson.steps!, N_STOPS));
  const [outcome, setOutcome] = useState<FinishOutcome | null>(null);
  const [exOpen, setExOpen] = useState(false);
  const [peekOpen, setPeekOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const scroller = useRef<ScrollViewInstance>(null);
  const tourY = useRef(0);
  const secY = useRef<Record<string, number>>({});
  /** When the run ended. The finish button appears under the same finger as the last
   *  "continue", so taps right after the end are ignored (a double tap must not skip the summary). */
  const endedAt = useRef(0);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => sub.remove();
  }, []);

  const step = E.current(run);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/home'));

  /**
   * Every user action goes through here. Finishing is applied once per run: the engine moves
   * to 'end' only once, and completeLesson is keyed by this run's token, so even two taps
   * handled against the same stale `run` cannot award points twice.
   */
  const apply = (fn: (r: E.Run) => E.Run) => {
    const n = fn(run);
    if (n === run) return;
    setRun(n);
    if (n.phase === 'end' && run.phase !== 'end' && n.result) {
      setOutcome(completeLesson(token, n.result));
      setPlaying(false);
      endedAt.current = Date.now();
    }
    if (n.i !== run.i) {
      setExOpen(false);
      setPeekOpen(false);
      scroller.current?.scrollTo({ y: 0, animated: false });
    }
  };

  // Tour autoplay: one interval, cleared on pause, step change and unmount.
  useEffect(() => {
    if (!playing || step?.t !== 'tour') return;
    const id = setInterval(() => {
      setRun((r) => {
        if (E.current(r)?.t !== 'tour' || r.k >= N_STOPS - 1) {
          setPlaying(false);
          return r;
        }
        return { ...r, k: r.k + 1 };
      });
    }, PLAY_MS);
    return () => clearInterval(id);
  }, [playing, step?.t]);

  // Keep the active payslip section in view.
  const stopKey = step?.t === 'tour' ? STOPS[run.k].key : undefined;
  useEffect(() => {
    if (!stopKey) return;
    const y = secY.current[stopKey];
    if (y != null) scroller.current?.scrollTo({ y: Math.max(0, tourY.current + y - 120), animated: !reduceMotion });
  }, [stopKey, reduceMotion]);

  const nextLesson = useMemo(() => {
    if (!outcome) return null;
    const s = outcome.state;
    const sameTopic = topic.lessons[lesson.i + 1];
    if (sameTopic && isMigrated(sameTopic)) return { ...sameTopic, topic: topic.id };
    const h = heroLesson(s);
    return h && h.kind === 'next' && h.lesson.id !== lesson.id ? h.lesson : null;
  }, [outcome, topic, lesson]);

  // ---- footer (main action)
  let actLabel = t(lang, 'next');
  let actDisabled = false;
  if (run.phase === 'end') actLabel = nextLesson ? t(lang, 'toNextLesson') : t(lang, 'finish');
  else if (step?.t === 'c') actLabel = t(lang, 'gotIt');
  else if (step?.t === 'tour') actLabel = run.k === N_STOPS - 1 ? t(lang, 'toQuestions') : t(lang, 'next');
  else if (step?.t === 'q') {
    actLabel = run.phase === 'fb' ? t(lang, 'cont') : t(lang, 'check');
    actDisabled = run.phase === 'ans' && run.sel == null;
  }
  const onAct = () => {
    if (run.phase === 'end') {
      if (Date.now() - endedAt.current < END_TAP_GUARD_MS) return;
      if (nextLesson) router.replace({ pathname: '/lesson/[id]', params: { id: nextLesson.id } });
      else close();
      return;
    }
    setPlaying(false);
    apply((r) => E.next(r, N_STOPS));
  };
  const showPrev = run.phase !== 'end' && E.canPrev(run);

  const fbOk = run.phase === 'fb' && run.ok === true;
  const fbNo = run.phase === 'fb' && run.ok === false;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      {/* header */}
      <View style={[styles.head, { flexDirection: dir.row }]}>
        <IconBtn label={t(lang, 'closeLesson')} onPress={close}>
          <Icon d={ICONS.close} color={colors.ink} />
        </IconBtn>
        <View style={{ flex: 1, gap: S[1] }}>
          <Txt w="bold" numberOfLines={2}>
            {tr(lesson.name, lang)}
          </Txt>
          <Bar value={E.progress(run, N_STOPS)} color={accent} track={colors.line} label={t(lang, 'lessonProgress')} />
        </View>
      </View>

      <ScrollView ref={scroller} contentContainerStyle={styles.body}>
        <View style={styles.inner}>
          {run.phase === 'end' && outcome ? (
            <Done
              outcome={outcome}
              lessonName={tr(lesson.name, lang)}
              nextName={nextLesson ? tr(nextLesson.name, lang) : null}
              topic={topic}
              onTopic={() => router.dismissTo({ pathname: '/topic/[id]', params: { id: topic.id } })}
            />
          ) : step?.t === 'c' ? (
            <CardView step={step} tag={step.tag ? tr(step.tag, lang) : tr(topic.name, lang)} accent={accent} exOpen={exOpen} onToggleEx={() => setExOpen((v) => !v)} />
          ) : step?.t === 'tour' ? (
            <View style={{ gap: S[4] }}>
              <Txt size={FS.sm} color={colors.mute}>
                {t(lang, 'tourHint')}
              </Txt>
              <View onLayout={(e) => (tourY.current = e.nativeEvent.layout.y)}>
                <Slip
                  active={STOPS[run.k].key}
                  onPick={(key) => {
                    setPlaying(false);
                    apply((r) => E.tourGoto(r, STOPS.findIndex((s) => s.key === key), N_STOPS));
                  }}
                  onSectionLayout={(key, y) => (secY.current[key] = y)}
                />
              </View>
            </View>
          ) : step?.t === 'q' ? (
            <QuestionView
              step={step as QuestionStep & E.RunStep}
              run={run}
              onSelect={(o) => apply((r) => E.select(r, o))}
              peekOpen={peekOpen}
              onTogglePeek={() => setPeekOpen((v) => !v)}
            />
          ) : null}
        </View>
      </ScrollView>

      {/* bottom panel: tour stop text / answer feedback + actions */}
      <View style={[styles.foot, { borderTopColor: colors.line, backgroundColor: fbOk ? colors.okBg : fbNo ? colors.badBg : colors.bg }]}>
        <View style={[styles.inner, { gap: S[3] }]}>
          {step?.t === 'tour' && run.phase !== 'end' ? (
            <View style={{ gap: S[1] }} accessibilityLiveRegion="polite">
              <Txt size={FS.xs} w="bold" color={colors.mute}>
                {t(lang, 'stopOf', { a: run.k + 1, b: N_STOPS })}
              </Txt>
              <Txt w="bold" size={FS.lg}>
                {tr(STOPS[run.k].title, lang)}
              </Txt>
              <Txt>{tr(STOPS[run.k].body, lang)}</Txt>
            </View>
          ) : null}
          {run.phase === 'fb' && step?.t === 'q' ? (
            <View style={{ gap: S[1] }} accessibilityLiveRegion="polite" accessibilityRole="alert">
              <Txt w="heavy" size={FS.lg} color={fbOk ? colors.ok : colors.bad}>
                {fbOk ? t(lang, 'correct') : t(lang, 'notQuite')}
              </Txt>
              <RichText html={tr((step as QuestionStep).e, lang)} />
            </View>
          ) : null}
          <View style={{ flexDirection: dir.row, gap: S[2] }}>
            {showPrev ? (
              <Btn kind="secondary" label={t(lang, 'prev')} onPress={() => { setPlaying(false); apply(E.prev); }} style={{ flex: 1 }} />
            ) : null}
            {step?.t === 'tour' && run.phase !== 'end' ? (
              <Btn
                kind="secondary"
                label={playing ? t(lang, 'pause') : t(lang, 'play')}
                accessibilityState={{ checked: playing }}
                onPress={() => setPlaying((p) => !p)}
                style={{ flex: 1 }}
                icon={<Icon d={playing ? ICONS.pause : ICONS.play} size={16} color={colors.ink} flip={dir.rtl && !playing} />}
              />
            ) : null}
            <Btn label={actLabel} disabled={actDisabled} onPress={onAct} style={{ flex: 2 }} />
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

function CardView({ step, tag, accent, exOpen, onToggleEx }: { step: CardStep; tag: string; accent: string; exOpen: boolean; onToggleEx: () => void }) {
  const { lang, colors, dir } = useApp();
  return (
    <View style={{ gap: S[4] }}>
      <Pill label={tag} color={accent} bg={tint(accent)} />
      <Txt w="heavy" size={FS.xl} accessibilityRole="header">
        {tr(step.h, lang)}
      </Txt>
      <RichText html={tr(step.b, lang)} size={FS.lg} />
      {step.ex ? (
        <View style={[styles.ex, { backgroundColor: colors.soft }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: exOpen }}
            onPress={onToggleEx}
            style={[styles.exHead, { flexDirection: dir.row }]}
          >
            <Txt w="bold" color={colors.link} style={{ flex: 1 }}>
              {exLabel(tr(step.ex.h, lang), lang)}
            </Txt>
            {/* disclosure: points down when closed, up when open (same in both directions) */}
            <View style={{ transform: [{ rotate: exOpen ? '90deg' : '-90deg' }] }}>
              <Icon d={ICONS.chevron} color={colors.link} size={18} />
            </View>
          </Pressable>
          {exOpen ? <RichText html={tr(step.ex.b, lang)} /> : null}
        </View>
      ) : null}
    </View>
  );
}

/** web: exLabel() */
function exLabel(h: string, lang: 'he' | 'en') {
  const M = t(lang, 'example');
  const W = lang === 'he' ? 'דוגמה' : 'Example';
  if (h === W) return M;
  if (h.startsWith(W + ':')) return M + h.slice(W.length);
  return `${M}: ${h}`;
}

function QuestionView({
  step,
  run,
  onSelect,
  peekOpen,
  onTogglePeek,
}: {
  step: QuestionStep & E.RunStep;
  run: E.Run;
  onSelect: (o: number) => void;
  peekOpen: boolean;
  onTogglePeek: () => void;
}) {
  const { lang, colors, dir } = useApp();
  const locked = run.phase !== 'ans';
  return (
    <View style={{ gap: S[4] }}>
      <Pill label={step.retry ? t(lang, 'retry') : t(lang, 'question')} color={colors.xp} bg={tint(colors.xp)} />
      <Txt w="heavy" size={FS.xl} accessibilityRole="header">
        {tr(step.q, lang)}
      </Txt>
      <View accessibilityRole="radiogroup" style={{ gap: S[3] }}>
        {step.o.map((o, i) => {
          const sel = run.sel === i;
          const right = locked && i === step.a;
          const wrong = locked && sel && i !== step.a;
          const border = right ? colors.ok : wrong ? colors.bad : sel ? colors.xp : colors.line;
          return (
            <Pressable
              key={i}
              accessibilityRole="radio"
              accessibilityState={{ checked: sel, disabled: locked }}
              disabled={locked}
              onPress={() => onSelect(i)}
              style={[styles.opt, { flexDirection: dir.row, borderColor: border, backgroundColor: right ? colors.okBg : wrong ? colors.badBg : colors.soft }]}
            >
              <View style={[styles.optN, { borderColor: border }]}>
                {right ? <Icon d={ICONS.check} size={16} stroke={3} color={colors.ok} /> : wrong ? <Icon d={ICONS.close} size={14} stroke={3} color={colors.bad} /> : <Txt size={FS.sm} w="bold" align="center">{i + 1}</Txt>}
              </View>
              <Txt w="medium" style={{ flex: 1 }}>
                {tr(o, lang)}
              </Txt>
            </Pressable>
          );
        })}
      </View>
      {step.peek ? (
        <View style={{ gap: S[3] }}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: peekOpen }}
            onPress={onTogglePeek}
            style={[styles.exHead, { flexDirection: dir.row }]}
          >
            <Txt w="bold" color={colors.link} style={{ flex: 1 }}>
              {t(lang, 'peek')}
            </Txt>
            <View style={{ transform: [{ rotate: peekOpen ? '90deg' : '-90deg' }] }}>
              <Icon d={ICONS.chevron} color={colors.link} size={18} />
            </View>
          </Pressable>
          {peekOpen ? <Slip /> : null}
        </View>
      ) : null}
    </View>
  );
}

function Done({
  outcome,
  lessonName,
  nextName,
  topic,
  onTopic,
}: {
  outcome: FinishOutcome;
  lessonName: string;
  nextName: string | null;
  topic: Topic;
  onTopic: () => void;
}) {
  const { lang, colors, dir } = useApp();
  // Topic summary from the saved state (the same state home and the catalogue read).
  const doneScores = topic.lessons.map((l) => outcome.state.progress.done[l.id]).filter((x): x is number => x != null);
  const topicComplete = doneScores.length === topic.lessons.length;
  const avg = doneScores.length ? Math.round(doneScores.reduce((a, b) => a + b, 0) / doneScores.length) : 0;
  const stat = (v: string, label: string, color: string) => (
    <View style={[styles.stat, { backgroundColor: colors.soft }]}>
      <Txt w="heavy" size={FS.xl} color={color} align="center">
        {v}
      </Txt>
      <Txt size={FS.sm} color={colors.mute} align="center">
        {label}
      </Txt>
    </View>
  );
  return (
    <View style={{ gap: S[5], alignItems: 'center', paddingTop: S[8] }} accessibilityLiveRegion="polite">
      <View style={[styles.badge, { backgroundColor: colors.ok }]}>
        <Icon d={ICONS.check} size={40} stroke={3} color={colors.bg} />
      </View>
      <Txt size={FS.sm} color={colors.mute} align="center">
        {t(lang, 'lessonDone')}
      </Txt>
      <Txt w="heavy" size={FS.xxl} align="center" accessibilityRole="header">
        {lessonName}
      </Txt>
      <View style={{ flexDirection: dir.row, gap: S[3], alignSelf: 'stretch' }}>
        {stat(`\u2066+${outcome.gain}\u2069`, t(lang, 'points'), colors.xp)}
        {stat(`${outcome.score}%`, t(lang, 'accuracy'), colors.ok)}
        {stat(String(outcome.state.progress.streak), t(lang, 'streakA11y'), colors.home)}
      </View>
      {nextName ? (
        <Txt color={colors.mute} align="center">
          {t(lang, 'nextUp', { name: nextName })}
        </Txt>
      ) : null}
      {topicComplete ? (
        <View style={[styles.summary, { backgroundColor: colors.soft }]}>
          <Txt w="bold" align="center">
            {t(lang, 'topicComplete')}
          </Txt>
          <Txt color={colors.mute} align="center">
            {t(lang, 'topicSummary', { name: tr(topic.name, lang), a: doneScores.length, b: topic.lessons.length, acc: avg })}
          </Txt>
          <Btn kind="secondary" label={t(lang, 'toTopic', { name: tr(topic.name, lang) })} onPress={onTopic} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { alignItems: 'center', gap: S[3], paddingHorizontal: GUTTER, paddingVertical: S[2] },
  body: { paddingHorizontal: GUTTER, paddingTop: S[4], paddingBottom: S[8] },
  inner: { width: '100%', maxWidth: 560, alignSelf: 'center' },
  foot: { paddingHorizontal: GUTTER, paddingTop: S[3], paddingBottom: S[3], borderTopWidth: StyleSheet.hairlineWidth },
  ex: { borderRadius: R.md, padding: S[4], gap: S[3] },
  exHead: { alignItems: 'center', minHeight: 48, gap: S[2] },
  opt: { alignItems: 'center', gap: S[3], padding: S[4], minHeight: 60, borderRadius: R.md, borderWidth: 2 },
  optN: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  stat: { flex: 1, borderRadius: R.md, paddingVertical: S[4], paddingHorizontal: S[2], gap: S[1] },
  summary: { alignSelf: 'stretch', borderRadius: R.lg, padding: S[4], gap: S[3] },
  badge: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center' },
});
