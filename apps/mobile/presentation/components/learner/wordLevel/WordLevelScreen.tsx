import { CompletionConfetti } from '../../ui/CompletionConfetti';
import { ModuleComplete } from '../activity/ModuleComplete';
import { playCue } from '../../../../application/audio/effects';
import { useLayoutMetrics } from '../../../hooks/useLayoutMetrics';
import React, { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { TopicLayout } from '../activity/TopicLayout';
import { ActivityStart } from '../activity/ActivityStart';
import { StoryPage } from '../story/StoryPage';
import { StoryNavigation } from '../story/StoryNavigation';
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
import { Face, Model, Pick, s } from './Cards';
import { Notebook } from './Notebook';
import { WordCue } from './WordCue';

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
  const { short } = useLayoutMetrics();
  const drop = useRef<View>(null);
  const build = item.kind === 'build';
  const count = item.kind === 'count';
  const n = values[0] ?? 0;
  function pick(index: number) {
    setValues((prev) => (build ? (prev.includes(index) ? prev : [...prev, index]) : [index]));
  }
  const show = item.guided;
  const phase = submitted ? (tl ? 'Naisumite na ang sagot' : 'Answer submitted')
    : item.guided ? (tl ? 'May gabay' : 'With a guide')
    : isCheck(run.topic) ? (tl ? 'Pagsasanay' : 'Practice check')
    : tl ? 'Ikaw naman' : 'Your turn';
  return (
    <StorybookTopicLayout
      compactSpread={short}
      minimumContentWidth={224}
      visualAspectRatio={4 / 3}
      visual={
        <ScrollView style={styles.scroll} contentContainerStyle={[styles.panel, short && styles.thin]}>
          {!(show || count || item.prompt || item.partial) ? (
            <BayaMascot decorative state="wave" loop={false} crop="upperBody" size={112} />
          ) : null}
          {show && <Model target={item.target} compact={short} />}
          {count && !show && <WordCue target={item.target} />}
          {item.prompt && !(show && item.prompt.text?.[0] === item.target) && (
            <View style={styles.target}>
              <Face tile={item.prompt} />
            </View>
          )}
          {item.partial && (
            <View style={s.row}>
              {item.partial.map((tile, i) => (
                <Face key={i} tile={tile} />
              ))}
            </View>
          )}
        </ScrollView>
      }
      content={() => (
        <ScrollView style={styles.scroll} contentContainerStyle={[styles.panel, short && styles.thin]}>
          <Text style={styles.step}>{phase}</Text>
          <Text style={styles.instruction}>{item.instruction[lang]}</Text>
          {item.guided && item.hint && <Text style={s.body}>{item.hint[lang]}</Text>}
          {count && !submitted && (
            <View style={s.stack}>
              <Pressable
                testID="tap-pad"
                accessibilityRole="button"
                accessibilityLabel={tl ? 'Magdagdag ng pantig' : 'Add a beat'}
                accessibilityState={{ disabled: busy || n >= 8 }}
                disabled={busy || n >= 8}
                onPress={() => setValues([n + 1])}
                style={({ pressed }) => [styles.pad, short && styles.thin, pressed && styles.pressed]}
              >
                <Text style={s.heading}>{tl ? 'Pindutin dito' : 'Tap here'}</Text>
                <Text accessibilityLiveRegion="polite" style={styles.beats}>
                  {'● '.repeat(n)} {n}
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
          {count && submitted && n > 0 && <Text style={styles.beats}>{'● '.repeat(n)} {n}</Text>}
          {build && (!submitted || values.length > 0) && (
            <>
              <View ref={drop} collapsable={false} testID="answer-line" style={[styles.line, s.row, short && styles.shortLine]}>
                {!values.length && (
                  <Text style={s.body}>
                    {tl ? 'Pumili o maglipat ng kard dito.' : 'Tap cards or drag them here.'}
                  </Text>
                )}
                {values.map((v, i) => (
                  <Pick
                    key={v}
                    compact={short}
                    tile={item.options[v]}
                    id={'placed-' + i}
                    label={(tl ? 'Alisin ang kard ' : 'Remove card ') + (i + 1)}
                    disabled={busy}
                    selected
                    press={() => setValues((prev) => prev.filter((x) => x !== v))}
                  />
                ))}
              </View>
              {!submitted && !!values.length && (
                <Text style={s.body}>
                  {tl ? 'Pindutin ang kard sa itaas para alisin.' : 'Tap a placed card to remove it.'}
                </Text>
              )}
            </>
          )}
          <View style={s.row}>
            {item.options.map((tile, i) => (
              <Pick
                key={i}
                compact={short}
                tile={tile}
                id={'choice-' + i}
                label={tile.text?.[lang] ?? (tl ? 'Kard ' : 'Card ') + (i + 1)}
                selected={values.includes(i)}
                disabled={busy || (build && values.includes(i))}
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
          </View>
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
  const { short } = useLayoutMetrics();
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
  const scroll = useRef<ScrollView>(null);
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
  const top = () => scroll.current?.scrollTo({ y: 0, animated: false });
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
      top();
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
    top();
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
    top();
  }
  const reading = page && (page.kind === 'model' || page.kind === 'break' || (review && run && !assessed(run, page)));
  return (
    <TopicLayout
      title={wordGroup(topic)?.[language] ?? ''}
      subtitle={writing && !review ? item.target : topics[topic]?.[lang] ?? ''}
      currentStep={position}
      totalSteps={total}
      onBack={showingStart ? cancelPreview : back}
      footer={run && !error && !showingStart && <StoryNavigation
        docked position={{ current: position, total }}
        disabled={busy || writingBusy} isLast={finished && !nextId}
        previousAccessibilityLabel={index === 0 ? (previousId ? 'Bumalik sa nakaraang paksa' : 'Bumalik sa mga paksa') : 'Nakaraang hakbang'}
        onPrevious={previous}
        nextLabel={finished && endsModule ? (tl ? 'Tapusin' : 'Finish') : finished && !nextId ? 'Topics' : nextLabel}
        nextDisabled={answering && !values.length}
        nextAccessibilityLabel={finished && endsModule ? (tl ? 'Tapusin' : 'Finish') : nextLabel ?? (finished ? undefined : 'Next')}
        onNext={forward}
      />}
      testID={'word-topic-screen-' + topic}
    >
      {quiz && run && !item && !review && !response && !error && <CompletionConfetti />}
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
        <StoryPage
          key={position}
          visualAspectRatio={4 / 3}
          visual={
            <ScrollView style={styles.scroll} contentContainerStyle={styles.panel}>
              {page.kind !== 'break'
                ? <Model target={page.target} compact={short} />
                : <BayaMascot decorative state="wave" loop={false} crop="upperBody" size={130} />}
            </ScrollView>
          }
          content={{
            number: position, totalInDeck: total,
            title: page.kind === 'break' ? (tl ? 'Pahinga' : 'Take a break')
              : page.kind === 'model' ? (tl ? 'Halimbawa' : 'Watch and learn') : (tl ? 'Balikan' : 'Review'),
            content: page.kind === 'model' || page.kind === 'break' ? page.instruction[lang] : explanation(page)[lang],
          }}
        />
      ) : !error && run && page && independent(page) ? (
        <Exercise key={position} item={page} run={run} values={review ? submitted?.values ?? [] : values}
          setValues={setValues} busy={busy || !!review} submitted={!!review} />
      ) : null}
      {/* Keep the notebook mounted while revisiting earlier steps so ink survives Back. */}
      {(writing || (!review && (error || !run || response || !item))) && (
        <ScrollView
          ref={scroll}
          style={[styles.scroll, !!review && styles.hidden]}
          contentContainerStyle={[styles.viewport, short && styles.thin]}
        >
          <View style={[styles.sheet, short && styles.thin]}>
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
            ) : response ? (
              <View style={s.stack}>
                <Text accessibilityLiveRegion="polite" style={s.heading}>
                  {response.correct
                    ? tl
                      ? 'Tama!'
                      : 'Well done!'
                    : tl
                      ? 'Tingnan natin muli.'
                      : 'Let’s look again.'}
                </Text>
                <Text style={s.body}>{explanation(response.item)[lang]}</Text>
                <Model target={response.item.target} compact={short} />
              </View>
            ) : item ? (
              <View style={s.stack}>
                {!short && <Text style={styles.step}>{item.instruction[lang]}</Text>}
                <Notebook key={topic + run.revision} boxes={!!item.guided} target={item.target}
                  onBusyChange={setWritingBusy} />
              </View>
            ) : (
              <View style={s.stack}>
                <Text style={s.heading}>
                  {isCheck(topic) && !result?.ready
                    ? tl
                      ? 'Magsanay pa tayo'
                      : 'Let’s practice a little more'
                    : tl
                      ? 'Mahusay!'
                      : 'Well done!'}
                </Text>
                {isCheck(topic) && result && (
                  <>
                    <Text style={s.heading}>{result.score} / 10</Text>
                    <Text style={s.body}>
                      {tl
                        ? 'Pagbasa at pagbuo lang. Hiwalay ang pagsulat.'
                        : 'Reading and building only. Writing is separate.'}
                    </Text>
                    {result.missed.length > 0 && (
                      <Text style={s.body}>{tl ? 'Balikan ang mga ito' : 'Review these skills'}</Text>
                    )}
                    {result.missed.map((id) => (
                      <Tool key={id} label={topics[id][lang]} onPress={() => go(id)} />
                    ))}
                  </>
                )}
                {nextId && <Text style={s.body}>{tl ? 'Susunod' : 'Next'} · {topics[nextId][lang]}</Text>}
                <Tool
                  label={tl ? 'Magsanay muli' : 'Practice again'}
                  disabled={busy}
                  onPress={() => send({ type: 'repeat' })}
                />
                {nextId && <Tool label={tl ? 'Mga paksa' : 'All topics'} onPress={back} />}
              </View>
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
  thin: { padding: 4, gap: 4 },
  shortLine: { minHeight: 60, padding: 4, gap: 4 },
  scroll: { flex: 1 },
  viewport: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 12 },
  sheet: { width: '100%', maxWidth: 870, padding: 16, gap: 16 },
  instruction: {
    textAlign: 'center',
    fontSize: 18,
    color: Colors.textPrimary,
    fontFamily: FontFamily.body,
    lineHeight: 25,
  },
  target: { borderRadius: 15, backgroundColor: Colors.avatarSurface, padding: 12, maxWidth: '100%' },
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
  beats: { color: '#235B91', fontSize: 19, fontWeight: '700', textAlign: 'center' },
  line: {
    minHeight: 92,
    width: '100%',
    backgroundColor: '#FFFBF3',
    borderRadius: 16,
    borderColor: '#C59363',
    borderWidth: 2,
    borderStyle: 'dashed',
    padding: 10,
  },
});
