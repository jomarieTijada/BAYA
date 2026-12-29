import { useLayoutMetrics } from '../../../hooks/useLayoutMetrics';
import React, { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { TopicLayout } from '../activity/TopicLayout';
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

function Button({
  label,
  press,
  disabled = false,
}: {
  label: string;
  press: () => void;
  disabled?: boolean;
}) {
  return <AppButton label={label} accessibilityLabel={label} disabled={disabled} onPress={press} pill fullWidth={false} />;
}

function Exercise({
  item,
  run,
  send,
  busy,
}: {
  item: Item;
  run: Run;
  send: (action: Action) => void;
  busy: boolean;
}) {
  const { language } = useLocalization();
  const tl = language === 'tl';
  const lang = tl ? 1 : 0;
  const [values, setValues] = useState<number[]>([]);
  const { short } = useLayoutMetrics();
  const drop = useRef<View>(null);
  const build = item.kind === 'build';
  const count = item.kind === 'count';
  const n = values[0] ?? 0;
  function pick(index: number) {
    setValues((prev) => (build ? (prev.includes(index) ? prev : [...prev, index]) : [index]));
  }
  const show = item.guided;
  const phase = item.guided ? (tl ? 'May gabay' : 'With a guide')
    : isCheck(run.topic) ? (tl ? 'Pagsasanay' : 'Practice check')
    : tl ? 'Ikaw naman' : 'Your turn';
  return (
    <StorybookTopicLayout
      compactSpread={short}
      minimumContentWidth={224}
      visualAspectRatio={4 / 3}
      visual={
        <ScrollView style={styles.scroll} contentContainerStyle={styles.panel}>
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
        <ScrollView style={styles.scroll} contentContainerStyle={styles.panel}>
          <Text style={styles.step}>{phase}</Text>
          <Text style={styles.instruction}>{item.instruction[lang]}</Text>
          {item.guided && item.hint && <Text style={s.body}>{item.hint[lang]}</Text>}
          {count && (
            <View style={s.stack}>
              <Pressable
                testID="tap-pad"
                accessibilityRole="button"
                accessibilityLabel={tl ? 'Magdagdag ng pantig' : 'Add a beat'}
                accessibilityState={{ disabled: busy || n >= 8 }}
                disabled={busy || n >= 8}
                onPress={() => setValues([n + 1])}
                style={({ pressed }) => [styles.pad, pressed && styles.pressed]}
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
          {build && (
            <>
              <View ref={drop} collapsable={false} testID="answer-line" style={[styles.line, s.row]}>
                {!values.length && (
                  <Text style={s.body}>
                    {tl ? 'Pumili o maglipat ng kard dito.' : 'Tap cards or drag them here.'}
                  </Text>
                )}
                {values.map((v, i) => (
                  <Pick
                    key={v}
                    tile={item.options[v]}
                    id={'placed-' + i}
                    label={(tl ? 'Alisin ang kard ' : 'Remove card ') + (i + 1)}
                    disabled={busy}
                    selected
                    press={() => setValues((prev) => prev.filter((x) => x !== v))}
                  />
                ))}
              </View>
              {!!values.length && (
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
          <Button
            label={assessed(run, item) ? (tl ? 'Isumite' : 'Submit') : tl ? 'Suriin' : 'Check'}
            disabled={busy || !values.length}
            press={() => send({ type: 'next', values })}
          />
        </ScrollView>
      )}
    />
  );
}

export function WordLevelScreen() {
  const [reload, setReload] = useState(0);
  return <Player key={reload} retry={() => setReload((x) => x + 1)} />;
}
function Player({ retry }: { retry: () => void }) {
  const { short } = useLayoutMetrics();
  const { topic } = useLocalSearchParams<{ topic: Topic }>();
  const router = useRouter();
  const { language } = useLocalization();
  const tl = language === 'tl';
  const lang = tl ? 1 : 0;
  const [pilot, setPilot] = useState<Pilot>();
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
      setResponse(undefined);
      openPilot()
        .then((state) => {
          if (id !== generation.current) return;
          if (!state || !unlocked(state.runs, topic)) {
            router.replace('/learner/lessons');
            return;
          }
          setPilot(state);
        })
        .catch(() => {
          if (id === generation.current) setError(true);
        });
      return () => {
        generation.current++;
      };
    }, [topic, router])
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
      if (
        item &&
        !assessed(run, item) &&
        (item.kind === 'build' || item.kind === 'choose' || item.kind === 'count')
      )
        setResponse({ item, correct: changed.cursor !== run.cursor });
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
  const nextId = order[order.indexOf(topic) + 1];
  const writing = !response && item?.kind === 'write';
  const total = run ? deck(run).length : 0;
  const reading = !error && !response && (item?.kind === 'model' || item?.kind === 'break');
  return (
    <TopicLayout
      title={wordGroup(topic)?.[language] ?? ''}
      subtitle={writing ? item.target : topics[topic]?.[lang] ?? ''}
      currentStep={run && Math.min(run.cursor + 1, total)}
      totalSteps={total}
      onBack={back}
      floatingFooter={reading}
      footer={reading && <StoryNavigation
        disabled={busy} isLast={false}
        nextAccessibilityLabel={tl ? 'Magpatuloy' : 'Continue'}
        onNext={() => send({ type: 'next', values: [] })}
      />}
      testID={'word-topic-screen-' + topic}
    >
      {reading && run ? (
        <StoryPage
          key={topic + run.revision}
          visualAspectRatio={4 / 3}
          visual={
            <ScrollView style={styles.scroll} contentContainerStyle={styles.panel}>
              {item.kind === 'model'
                ? <Model target={item.target} compact={short} />
                : <BayaMascot decorative state="wave" loop={false} crop="upperBody" size={130} />}
            </ScrollView>
          }
          content={{
            number: run.cursor + 1, totalInDeck: total,
            title: item.kind === 'break' ? (tl ? 'Pahinga' : 'Take a break') : (tl ? 'Halimbawa' : 'Watch and learn'),
            content: item.instruction[lang],
          }}
        />
      ) : run && item && !response && !error && !writing ? (
        <Exercise key={topic + run.revision} item={item} run={run} send={send} busy={busy} />
      ) : (
        <ScrollView
          ref={scroll}
          style={styles.scroll}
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
                <Button label={tl ? 'Buksan muli' : 'Reopen'} press={retry} />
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
                <Model target={response.item.target} />
                <Button
                  label={response.correct ? (tl ? 'Susunod' : 'Next') : tl ? 'Subukan ulit' : 'Try again'}
                  press={() => {
                    setResponse(undefined);
                    top();
                  }}
                />
              </View>
            ) : item ? (
              <View style={s.stack}>
                {!short && <Text style={styles.step}>{item.instruction[lang]}</Text>}
                <Notebook key={topic + run.revision} boxes={!!item.guided} target={item.target}
                  finish={() => send({ type: 'next', values: [] })} />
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
                {run.completed && nextId && (
                  <Button
                    label={(tl ? 'Susunod · ' : 'Next · ') + topics[nextId][lang]}
                    press={() => go(nextId)}
                  />
                )}
                <Tool
                  label={tl ? 'Magsanay muli' : 'Practice again'}
                  disabled={busy}
                  onPress={() => send({ type: 'repeat' })}
                />
                <Tool
                  label={tl ? 'Mga paksa' : 'All topics'}
                  onPress={back}
                />
              </View>
            )}
          </View>
        </ScrollView>
      )}
    </TopicLayout>
  );
}
const styles = StyleSheet.create({
  panel: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 10 },
  thin: { padding: 4, gap: 4 },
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
