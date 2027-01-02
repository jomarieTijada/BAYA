import { CompletionConfetti } from '../../ui/CompletionConfetti';
import { ModuleComplete } from '../activity/ModuleComplete';
import { playCue } from '../../../../application/audio/effects';
import { useLayoutMetrics } from '../../../hooks/useLayoutMetrics';
import React, { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { TopicLayout } from '../activity/TopicLayout';
import { ActivityStart } from '../activity/ActivityStart';
import { ExamplePage } from './ExamplePage';
import { StoryNavigation } from '../story/StoryNavigation';
import { storyTextSegments } from '../story/storyText';
import { StorybookTopicLayout } from '../story/StorybookTopicLayout';
import { AppButton } from '../../ui/AppButton';
import { wordGroup } from './wordModules';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { order, topics, type Topic } from '../../../../content/wordLevel';
import {
  assessed,
  current,
  deck,
  independent,
  isCheck,
  summary,
  unlocked,
  type Action,
  type Run,
} from '../../../../application/wordLevel/session';
import { explanation, type Item } from '../../../../application/wordLevel/items';
import { openPilot, submitPilot, type Pilot } from '../../../../application/wordLevel/progress';
import { Colors, FontFamily } from '../../../../constants/theme';
import { useLocalization } from '../../../localization/LocalizationProvider';
import { BayaMascot } from '../../branding/BayaMascot';
import { Tool } from '../writing/WordControls';
import { Face, Model, Pick, Reference, s } from './Cards';
import { Notebook } from './Notebook';
import { resolvePronunciation } from '../../../../content/audio';
import { PronunciationButton } from '../../../audio/PronunciationButton';
import { WordPrompt } from './WordPrompt';
import { AppIcon } from '../../ui/AppIcon';

function Exercise({
  item,
  run,
  values,
  setValues,
  busy,
  submitted = false,
}: {
  item: Item;
  run: Run;
  values: number[];
  setValues: React.Dispatch<React.SetStateAction<number[]>>;
  busy: boolean;
  submitted?: boolean;
}) {
  const { language } = useLocalization();
  const tl = language === 'tl';
  const lang = tl ? 1 : 0;
  const { compact, short, heading, body, width } = useLayoutMetrics();
  const drop = useRef<View>(null);
  const build = item.kind === 'build';
  const count = item.kind === 'count';
  const n = values[0] ?? 0;
  const full = build && values.length >= item.answer.length;
  function pick(index: number) {
    setValues(prev => build
      ? (prev.includes(index) || prev.length >= item.answer.length ? prev : [...prev, index])
      : [index]);
  }
  const showModel = item.guided && !item.partial && !item.prompt?.glyphs;
  const audio = item.guided && item.prompt?.glyphs ? resolvePronunciation(item.target).entry : undefined;
  const signs = item.prompt?.glyphs?.length ?? item.partial?.reduce((n, t) => n + (t.glyphs?.length ?? 1), 0) ?? 1;
  const promptSize = Math.min(compact ? 96 : 150, Math.floor((Math.min(width, short ? 540 : 900) * .46 - 40) / signs));
  const cardSize = compact ? (item.options.length >= 5 ? 30 : 36) : 50;
  const longBuild = build && item.options.length > 4;
  const spokenPrompt = !showModel && !item.partial && item.prompt?.text && !item.prompt.cue;
  const roomy = item.kind === 'choose' && !item.hint && !item.partial && item.options.every(tile => !tile.cue);
  const soundChoices = roomy && item.options.every(tile => tile.text && tile.text[lang].length <= 3);
  const questionSize = roomy ? Math.min(29, Math.max(heading, 20, Math.round(width * .025))) : heading;
  const buildHint = build && !submitted && (
    <Text style={[s.body, s.caption]}>
      {values.length
        ? tl ? 'Pindutin ang napiling simbolo para alisin.' : 'Tap a symbol above to remove it.'
        : tl ? 'Pindutin o ilipat ang simbolo sa guhit.' : 'Tap or drag a symbol onto the line.'}
    </Text>
  );
  const phase = submitted ? (tl ? 'Naisumite na ang sagot' : 'Answer submitted')
    : item.guided ? (tl ? 'May gabay' : 'With a guide')
    : isCheck(run.topic) ? (tl ? 'Pagsasanay' : 'Practice check')
    : null;
  return (
    <StorybookTopicLayout
      compactSpread={compact}
      minimumContentWidth={224}
      visualAspectRatio={4 / 3}
      visual={spokenPrompt ? (
        <View style={styles.prompt}>
          <WordPrompt target={item.target} />
          {longBuild && buildHint}
        </View>
      ) : (
        <Reference>
          {showModel ? <Model target={item.target} compact={compact} /> : <>
            {item.partial ? <Text style={styles.partialWord}>{item.target}</Text>
              : item.prompt && <Face tile={item.prompt} size={promptSize} />}
            {longBuild && buildHint}
            {audio && <PronunciationButton iconOnly label={item.target} audioId={audio.id} />}
            {item.partial && (
              <View style={s.row}>
                {item.partial.map((tile, i) => (
                  <Face key={i} tile={tile} size={Math.min(promptSize, compact ? 64 : 96)} />
                ))}
              </View>
            )}
          </>}
        </Reference>
      )}
      content={stacked => (
        <ScrollView style={styles.scroll} contentContainerStyle={[
          styles.panel, compact && styles.thin, roomy && { gap: short ? 12 : 22 },
          stacked && roomy && styles.stackedQuestion, longBuild && styles.noInset,
        ]}>
          {phase && (
            <View style={styles.phase}>
              <AppIcon name="star" size={16} color="achievement" />
              <Text style={styles.step}>{phase}</Text>
            </View>
          )}
          <Text style={[styles.instruction, { fontSize: questionSize, lineHeight: questionSize + 6 }]}>
            {storyTextSegments(roomy ? item.instruction[lang].replace('. ', '.\n') : item.instruction[lang], ['FIRST', 'LAST', 'UNANG', 'HULING']).map((part, i) =>
              part.highlighted ? <Text key={i} style={styles.emphasis}>{part.text}</Text> : part.text)}
          </Text>
          {item.guided && item.hint && <Text style={[s.body, { fontSize: body, lineHeight: body + 4 }]}>{item.hint[lang]}</Text>}
          {count && !submitted && (
            <View style={[s.stack, compact && s.tight]}>
              <Pressable
                testID="tap-pad"
                accessibilityRole="button"
                accessibilityLabel={tl ? 'Magdagdag ng pantig' : 'Add a beat'}
                accessibilityState={{ disabled: busy || n >= 8 }}
                disabled={busy || n >= 8}
                onPress={() => setValues([n + 1])}
                style={({ pressed }) => [styles.pad, compact && styles.smallPad, pressed && styles.pressed]}
              >
                <Text style={[s.heading, compact && s.smallLabel]}>{tl ? 'Pindutin dito' : 'Tap here'}</Text>
                <Text accessibilityLiveRegion="polite" style={styles.beats}>
                  {'●'.repeat(n)} {n}
                </Text>
              </Pressable>
              <View style={s.row}>
                <Tool
                  label={tl ? 'Bawasan' : 'Undo'}
                  disabled={busy || !n}
                  onPress={() => setValues(n > 1 ? [n - 1] : [])}
                />
                <Tool label={tl ? 'Ulitin' : 'Reset'} disabled={busy || !n} onPress={() => setValues([])} />
              </View>
            </View>
          )}
          {count && submitted && n > 0 && <Text style={styles.beats}>{'●'.repeat(n)} {n}</Text>}
          {build && (!submitted || values.length > 0) && (
            <>
              <View ref={drop} collapsable={false} testID="answer-line" style={[styles.line, s.row, compact && styles.shortLine]}>
                {values.map((v, i) => (
                  <Pick
                    key={v}
                    compact={compact}
                    size={cardSize}
                    tile={item.options[v]}
                    id={'placed-' + i}
                    label={(tl ? 'Alisin ang simbolo ' : 'Remove symbol ') + (i + 1)}
                    disabled={busy}
                    selected
                    press={() => setValues((prev) => prev.filter((x) => x !== v))}
                  />
                ))}
                {item.answer.slice(values.length).map((_, i) => (
                  <View key={'slot-' + i} testID="answer-slot" style={[styles.slot, !compact && styles.largeSlot]}>
                    <Text style={styles.step}>{values.length + i + 1}</Text>
                  </View>
                ))}
              </View>
              {!longBuild && buildHint}
            </>
          )}
          {!count && <View style={[s.row, styles.tray, compact && s.tight, soundChoices && { gap: width < 760 ? 8 : 14 }, longBuild && compact && styles.closeTray]}>
            {item.options.map((tile, i) => (
              <Pick
                key={i}
                compact={compact}
                size={cardSize}
                tile={tile}
                tone={i}
                large={soundChoices}
                id={'choice-' + i}
                label={tile.text?.[lang] ?? (tl ? 'Simbolo ' : 'Symbol ') + (i + 1)}
                selected={values.includes(i)}
                disabled={busy || full || (build && values.includes(i))}
                dropZone={
                  build
                    ? (moveX, moveY) =>
                        drop.current?.measureInWindow((x, y, w, h) => {
                          if (moveX >= x && moveY >= y && moveX <= x + w && moveY <= y + h) pick(i);
                        })
                    : undefined
                }
                press={() => pick(i)}
              />
            ))}
          </View>}
        </ScrollView>
      )}
    />
  );
}

export function WordLevelScreen() {
  const [reload, setReload] = useState(0);
  const { topic, fromLesson } = useLocalSearchParams<{ topic: Topic; fromLesson?: string }>();
  return <Player key={topic + reload} topic={topic} fromLesson={fromLesson === '1'} retry={() => setReload((x) => x + 1)} />;
}
function Player({ topic, fromLesson, retry }: { topic: Topic; fromLesson: boolean; retry: () => void }) {
  const { compact, width, height } = useLayoutMetrics();
  const router = useRouter();
  const { language } = useLocalization();
  const tl = language === 'tl';
  const lang = tl ? 1 : 0;
  const [pilot, setPilot] = useState<Pilot>();
  const [moduleDone, setModuleDone] = useState(false);
  const [values, setValues] = useState<number[]>([]);
  const [preview, setPreview] = useState<'start' | 'resume'>();
  const [reviewIndex, setReviewIndex] = useState<number>();
  // Keep the exact shuffled cards and selections for review during this round.
  const [history, setHistory] = useState<Record<number, { item: Item; values: number[] }>>({});
  const [writingBusy, setWritingBusy] = useState(false);
  const [response, setResponse] = useState<{ item: Item; correct: boolean }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const generation = useRef(0);
  const saving = useRef(false);
  const section = topic?.startsWith('s') ? 'words' : 'syllables';
  const back = () => router.dismissTo({ pathname: '/learner/lessons', params: { section } });
  useFocusEffect(
    useCallback(() => {
      const id = ++generation.current;
      saving.current = false;
      setBusy(false);
      setError(false);
      setPilot(undefined);
      setModuleDone(false);
      setResponse(undefined);
      setValues([]);
      setPreview(undefined);
      setReviewIndex(undefined);
      setHistory({});
      setWritingBusy(false);
      openPilot()
        .then((state) => {
          if (id !== generation.current) return;
          if (!state || !unlocked(state.runs, topic)) {
            router.replace('/learner/lessons');
            return;
          }
          const saved = state.runs[order.indexOf(topic)];
          if (fromLesson && saved.cursor > 0 && current(saved)) setPreview('resume');
          setPilot(state);
        })
        .catch(() => {
          if (id === generation.current) setError(true);
        });
      return () => {
        generation.current++;
      };
    }, [topic, router, fromLesson])
  );
  const run = pilot?.runs.find((r) => r.topic === topic);
  const item = run && current(run);
  const result = run && summary(run);
  async function send(action: Action) {
    if (!pilot || !run || saving.current) return;
    saving.current = true;
    const id = generation.current;
    setBusy(true);
    try {
      const next = await submitPilot(pilot, topic, action);
      if (id !== generation.current) return;
      const changed = next.runs[order.indexOf(topic)];
      if (item && independent(item)) {
        const correct = assessed(run, item) ? changed.results.at(-1) : changed.cursor > run.cursor;
        playCue(correct ? 'correct' : 'incorrect');
      }
      if (action.type === 'next' && !current(changed) && (!item || !independent(item))) playCue('finish');
      if (action.type === 'repeat') setHistory({});
      else if (item && independent(item) && changed.cursor > run.cursor) {
        setHistory(previous => ({ ...previous, [run.cursor]: { item, values: action.values } }));
      }
      if (item && !assessed(run, item) && independent(item))
        setResponse({ item, correct: changed.cursor !== run.cursor });
      setValues([]);
      setPreview(undefined);
      setPilot(next);
    } catch {
      if (id === generation.current) setError(true);
    } finally {
      if (id === generation.current) {
        saving.current = false;
        setBusy(false);
      }
    }
  }
  const go = (id: Topic) => router.replace({ pathname: '/learner/word-level', params: { topic: id } });
  const previousId = order[order.indexOf(topic) - 1];
  const nextId = run?.completed ? order[order.indexOf(topic) + 1] : undefined;
  const group = wordGroup(topic);
  const endsModule = !!run?.completed && group?.ids.at(-1) === topic;
  const openNext = nextId ? () => router.replace({ pathname: '/learner/word-level', params: { topic: nextId, fromLesson: '1' } }) : undefined;
  if (moduleDone && group) return <ModuleComplete title={group[language]} count={group.ids.length} onTopics={back} onNext={openNext} />;
  const items = run ? deck(run) : [];
  const total = items.length;
  const quiz = isCheck(topic);
  const showingStart = !error && !!item && (!!preview || (quiz && item.kind === 'model'));
  // Reviewing a page must never rewind the saved cursor or re-score a response.
  const submitted = reviewIndex !== undefined ? history[reviewIndex] : undefined;
  const review = reviewIndex !== undefined && run
    ? submitted?.item ?? current({ ...run, cursor: reviewIndex, retries: 0 }) : null;
  const page = review ?? (response ? null : item);
  const writing = !error && !response && !showingStart && item?.kind === 'write';
  const finished = !page && !response;
  const activeIndex = (run?.cursor ?? 0) - (response?.correct ? 1 : 0);
  const index = reviewIndex ?? activeIndex;
  const position = Math.min(total, index + 1);
  const answering = !review && !response && !!item && independent(item);
  const nextLabel = answering && run ? (assessed(run, item) ? (tl ? 'Isumite' : 'Submit') : 'Check')
    : !review && response && !response.correct ? 'Try again' : undefined;
  const leaveFirst = () => previousId ? go(previousId) : back();
  const cancelPreview = preview === 'start' ? () => setPreview(undefined) : fromLesson ? leaveFirst : back;
  function previous() {
    if (!run || saving.current || writingBusy) return;
    if (!index) return leaveFirst();
    setReviewIndex(index - 1);
  }
  function forward() {
    if (!run || saving.current || writingBusy) return;
    if (reviewIndex !== undefined) {
      setReviewIndex(reviewIndex + 1 < activeIndex ? reviewIndex + 1 : undefined);
    } else if (response) {
      setResponse(undefined);
      if (!item) playCue('finish');
    } else if (!item) {
      if (endsModule) setModuleDone(true);
      else if (openNext) { playCue('next'); openNext(); }
      else back();
    } else if (item.kind === 'model') {
      setPreview('start');
    } else {
      void send({ type: 'next', values });
    }
  }
  const missed = quiz ? result?.missed ?? [] : [];
  const splitResults = missed.length > 0 && width > height;
  const practiceAgain = tl ? 'Magsanay muli' : 'Practice again';
  const allTopics = tl ? 'Mga paksa' : 'All topics';
  const reading = page && (page.kind === 'model' || page.kind === 'break' || (review && run && !assessed(run, page)));
  return (
    <TopicLayout
      title={wordGroup(topic)?.[language] ?? ''}
      subtitle={topics[topic]?.[lang] ?? ''}
      currentStep={position}
      totalSteps={total}
      onBack={showingStart ? cancelPreview : back}
      footer={run && !error && !showingStart && <StoryNavigation
        docked
        disabled={busy || writingBusy} isLast={finished && !nextId}
        previousAccessibilityLabel={index === 0 ? (previousId ? 'Bumalik sa nakaraang paksa' : 'Bumalik sa mga paksa') : 'Nakaraang hakbang'}
        onPrevious={previous}
        nextLabel={finished && endsModule ? (tl ? 'Tapusin' : 'Finish') : finished && !nextId ? 'Topics' : nextLabel}
        nextDisabled={answering && (item.kind === 'build' ? values.length !== item.answer.length : !values.length)}
        nextAccessibilityLabel={finished && endsModule ? (tl ? 'Tapusin' : 'Finish') : nextLabel ?? (finished ? undefined : 'Next')}
        onNext={forward}
      />}
      testID={'word-topic-screen-' + topic}
    >
      {quiz && result?.ready && run && !item && !review && !response && !error && <CompletionConfetti />}
      {showingStart && run ? (
        <ActivityStart quiz={quiz} title={topics[topic][lang]} busy={busy} status={preview}
          count={items.filter(i => quiz ? assessed(run, i) : independent(i) || i.kind === 'write').length}
          visual={quiz && item.kind === 'model' && <Model target={item.target} compact />}
          description={preview === 'resume'
            ? (tl ? 'Magpatuloy kung saan ka huminto. Naka-save ang mga sagot mo.' : 'Pick up where you left off. Your submitted answers are saved.')
            : quiz ? item.instruction[lang] : tl
            ? 'Magsimula sa mga halimbawa na may gabay. Pagkatapos, subukan mong sagutin ang mga tanong nang mag-isa.'
            : 'Start with guided practice, then try the next tasks on your own.'}
          onBack={cancelPreview}
          onStart={() => preview === 'resume' ? setPreview(undefined) : send({ type: 'next', values: [] })} />
      ) : !error && page && reading ? (
        <ExamplePage key={position} item={page}
          title={page.kind === 'break' ? (tl ? 'Pahinga' : 'Take a break') : undefined}
          message={page.kind === 'model' || page.kind === 'break' ? page.instruction[lang] : explanation(page)[lang]} />
      ) : !error && run && page && independent(page) ? (
        <Exercise key={position} item={page} run={run} values={review ? submitted?.values ?? [] : values}
          setValues={setValues} busy={busy || !!review} submitted={!!review} />
      ) : null}
      {/* Keep the notebook mounted while revisiting earlier steps so ink survives Back. */}
      {writing && run && (
        <View style={[styles.scroll, !!review && styles.hidden]}>
          <Notebook key={topic + run.revision} boxes={!!item.guided} target={item.target}
            instruction={item.instruction[lang]} onBusyChange={setWritingBusy} />
        </View>
      )}
      {!error && !review && response && (
        <ExamplePage item={response.item}
          title={response.correct ? (tl ? 'Tama!' : 'Well done!') : (tl ? 'Tingnan natin muli.' : 'Let’s look again.')}
          message={explanation(response.item)[lang]} />
      )}
      {!review && !response && (error || !run || !item) && (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[styles.viewport, compact && styles.thin]}
        >
          <View style={[styles.sheet, compact && styles.thin, splitResults && styles.splitResults]}>
            {error ? (
              <View style={s.stack}>
                <Text style={s.body}>
                  {tl
                    ? 'Hindi makuha ang pinakabagong pagsasanay. Buksan muli.'
                    : 'Could not confirm your progress. Reopen the latest saved step.'}
                </Text>
                <AppButton label={tl ? 'Buksan muli' : 'Reopen'} accessibilityLabel={tl ? 'Buksan muli' : 'Reopen'}
                  onPress={retry} pill fullWidth={false} />
              </View>
            ) : !run ? (
              <Text style={s.body}>{tl ? 'Sandali…' : 'Loading…'}</Text>
            ) : (
              <>
                <View style={[s.stack, compact && s.tight, splitResults && styles.resultColumn]}>
                  <View style={[s.row, { flexWrap: 'nowrap' }]}>
                    <BayaMascot size={compact ? 60 : 98} state="wave" decorative loop={false} />
                    <View style={{ flexShrink: 1 }}>
                      <Text style={s.heading}>{quiz && !result?.ready
                        ? tl ? 'Magsanay pa tayo' : 'Let’s practice a little more'
                        : tl ? 'Mahusay!' : 'Well done!'}</Text>
                      <Text style={[s.body, compact && s.caption]}>{nextId
                        ? (tl ? 'Susunod · ' : 'Next · ') + topics[nextId][lang]
                        : topics[topic][lang]}</Text>
                    </View>
                  </View>
                  {isCheck(topic) && result && (
                    <>
                      <Text style={s.heading}>{result.score} / 10</Text>
                      <Text style={[s.body, compact && s.caption]}>
                        {tl
                          ? 'Pagbasa at pagbuo lang. Hiwalay ang pagsulat.'
                          : 'Reading and building only. Writing is separate.'}
                      </Text>
                    </>
                  )}
                  <View style={s.row}>
                    <AppButton compact pill fullWidth={false} tone="outlinePrimary" icon="undo" iconPosition="leading"
                      label={practiceAgain} accessibilityLabel={practiceAgain} disabled={busy} onPress={() => send({ type: 'repeat' })} />
                    {nextId && <AppButton compact pill fullWidth={false} tone="outlinePrimary" icon="lessons" iconPosition="leading"
                      label={allTopics} accessibilityLabel={allTopics} onPress={back} />}
                  </View>
                </View>
                {missed.length > 0 && (
                  <View style={[s.stack, s.tight, splitResults && styles.resultColumn]}>
                    <Text style={styles.step}>{tl ? 'Balikan ang mga ito' : 'Review these skills'}</Text>
                    <View style={[s.row, s.tight, styles.reviewGrid]}>
                      {missed.map(id => (
                        <Tool key={id} style={styles.skill} label={topics[id][lang]} onPress={() => go(id)} />
                      ))}
                    </View>
                  </View>
                )}
              </>
            )}
          </View>
        </ScrollView>
      )}
    </TopicLayout>
  );
}
const styles = StyleSheet.create({
  hidden: { display: 'none' },
  panel: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 10 },
  thin: { padding: 3, gap: 3 },
  stackedQuestion: { justifyContent: 'flex-start', paddingTop: 32 },
  shortLine: { minHeight: 56, padding: 3, gap: 4 },
  slot: { width: 44, height: 46, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderColor: '#C59363' },
  largeSlot: { width: 74, height: 74 },
  closeTray: { gap: 2 },
  noInset: { paddingHorizontal: 0 },
  tray: { width: '100%', maxWidth: 600 },
  scroll: { flex: 1, minHeight: 0 },
  viewport: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 12 },
  splitResults: { flexDirection: 'row', alignItems: 'center', maxWidth: 1040 },
  resultColumn: { flex: 1, minWidth: 0 },
  reviewGrid: { width: '100%' },
  skill: { width: '48%', paddingHorizontal: 3 },
  sheet: { width: '100%', maxWidth: 580, padding: 16, gap: 16 },
  emphasis: { color: '#A53D0D', fontWeight: '900', textDecorationLine: 'underline' },
  instruction: {
    textAlign: 'center',
    color: Colors.textPrimary,
    fontFamily: FontFamily.rounded,
    fontWeight: '800',
  },
  prompt: { flex: 1, minHeight: 0, alignItems: 'center' },
  partialWord: { color: Colors.textPrimary, fontFamily: FontFamily.rounded, fontSize: 30, fontWeight: '900' },
  phase: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingVertical: 4, paddingHorizontal: 13, borderRadius: 22, backgroundColor: '#FFF0C6' },
  pressed: { backgroundColor: Colors.bayaOrange },
  step: {
    textAlign: 'center',
    fontSize: 15,
    fontFamily: FontFamily.rounded,
    fontWeight: '700',
    color: '#94420E',
  },
  pad: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 18,
    backgroundColor: Colors.adventureSurface,
    padding: 22,
    gap: 8,
  },
  smallPad: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 54, padding: 5 },
  beats: { color: '#235B91', fontSize: 19, fontWeight: '700', textAlign: 'center' },
  line: {
    minHeight: 92,
    width: '100%',
    padding: 10,
  },
});
