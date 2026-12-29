import React, { useCallback, useRef, useState } from 'react';
import { Pressable, Modal, Platform, Text, View, StyleSheet } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { useResponsiveLayout } from '../../presentation/hooks/useResponsiveLayout';
import { TracingHintButton, WritingToolbar } from '../../presentation/components/learner/writing/WritingToolbar';
import { WritingNavigation } from '../../presentation/components/learner/writing/WritingNavigation';
import { BackButton } from '../../presentation/components/ui/BackButton';
import { WordTarget } from '../../presentation/components/learner/writing/WordTarget';
import { WordPaper } from '../../presentation/components/learner/writing/WordPaper';
import { Tool, styles } from '../../presentation/components/learner/writing/WordControls';
import { WordGuide, WordResults, type Reading } from '../../presentation/components/learner/writing/WordPanels';
import { PendingScreen } from '../../presentation/components/ui/PendingIndicator';
import { AppIcon } from '../../presentation/components/ui/AppIcon';
import { lineField, wordGuide } from '../../application/wordRecognition/notebook';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { type WritingCanvasSize } from '../../presentation/components/learner/writing/WritingCanvas';
import { checkWord, openPractice } from '../../application/wordRecognition/session';
import { useLocalization } from '../../presentation/localization/LocalizationProvider';
import type { StrokeData } from '../../content/writingEngine';
import { preloadBayaModel } from '../../ml/bayaModel';
import { lessonWords, token } from '../../application/wordRecognition/language';
import { WordReview } from '../../presentation/components/learner/writing/WordReview';
import { type WordCheck } from '../../presentation/wordRecognition/WordDiagnostics';
import {
  type Field,
  type FieldCache,
  type WordInput,
} from '../../application/wordRecognition/service';

import { characterReview, feedback, message } from '../../application/wordRecognition/feedback';
import { Colors } from '../../constants/theme';

import {
  practiceLabels,
  practiceModes,
  type PracticeMode,
} from '../../application/wordRecognition/practiceModes';

export default function WordPractice() {
  const router = useRouter();
  const { mode: requested } = useLocalSearchParams<{ mode?: string }>();
  const initialMode = practiceModes.find((choice) => choice === requested);
  const { language } = useLocalization();
  const copy = (en: string, tl: string) => (language === 'tl' ? tl : en);
  const [owner, setOwner] = useState('');
  const [index, setIndex] = useState(3);
  const [mode, setMode] = useState<PracticeMode>(initialMode ?? 'guided');
  const [ink, setInk] = useState<StrokeData[]>([]);
  const sizes = useRef<WritingCanvasSize[]>([]);
  const cache = useRef<FieldCache>(new Map());
  const faults = useRef<Field['fault'][]>([]);
  const request = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [notice, setNotice] = useState<ReturnType<typeof feedback> | null>(null);
  const [reading, setReading] = useState<Reading | null>(null);
  const [check, setCheck] = useState<WordCheck | null>(null);
  const [checked, setChecked] = useState(false);
  const [panel, setPanel] = useState<'guide' | 'results' | null>(null);
  const [hint, setHint] = useState(mode === 'guided');
  const hinted = useRef(false);
  const [active, setActive] = useState(0);
  const [matched, setMatched] = useState<number[]>([]);
  const [outcome, setOutcome] = useState<WordCheck['assessment']>(null);
  const [partial, setPartial] = useState(false);
  const [revision, setRevision] = useState(0);
  const insets = React.useContext(SafeAreaInsetsContext);
  const viewport = useResponsiveLayout();
  // Mirror the camera cutout so the canvas and prompt share the screen center.
  const sideInset = Math.max(insets?.left ?? 0, insets?.right ?? 0);
  const width = viewport.width - 2 * sideInset;
  const height = viewport.height - (insets?.top ?? 0) - (insets?.bottom ?? 0);
  const short = height < 510 && width > height;
  const stacked = width < (short ? 600 : 680);
  const narrow = short && width < 660;
  const gap = narrow ? 4 : short ? 6 : stacked ? 8 : 12;
  const boxes = mode === 'guided';
  const free = mode === 'open';
  const safe = {
    paddingTop: insets?.top,
    paddingBottom: insets?.bottom,
    paddingHorizontal: sideInset,
  };
  const word = lessonWords[index];
  const review = React.useMemo(
    () =>
      check?.assessment && check.assessment.status !== 'technical-error'
        ? characterReview(word.tokens, check.result, check.assessment, boxes)
        : [],
    [word, check, boxes]
  );
  const count = boxes ? word.tokens.length : 1;

  React.useEffect(() => {
    if (Platform.OS !== 'web' || !owner) return;
    void preloadBayaModel().catch(error => {
      if (__DEV__) console.warn('[BAYA ML] Preload failed; recognition can retry.', error);
    });
  }, [owner]);

  const reset = useCallback((nextMode?: PracticeMode) => {
    setRevision((n) => n + 1);
    setPanel(null);
    setActive(0);
    setMatched([]);
    setOutcome(null);
    setPartial(false);
    if (nextMode) setHint(nextMode === 'guided');
    hinted.current = false;
    request.current?.abort();
    request.current = null;
    cache.current.clear();
    faults.current = [];
    sizes.current = [];
    setBusy(false);
    setDrawing(false);
    setInk([]);

    setCheck(null);
    setChecked(false);
    setNotice(null);
    setReading(null);
  }, []);
  useFocusEffect(
    useCallback(() => {
      const session = new AbortController();
      const root = typeof document !== 'undefined' ? document.documentElement : null;
      let ownsFullscreen = false;
      const releaseFullscreen = () => {
        if (ownsFullscreen && document.fullscreenElement === root) {
          void document.exitFullscreen().catch(() => {});
        }
      };
      if (
        root &&
        document.fullscreenEnabled &&
        !document.fullscreenElement &&
        navigator.userActivation?.isActive &&
        window.matchMedia?.('(pointer: coarse)').matches
      ) {
        void root
          .requestFullscreen({ navigationUI: 'hide' })
          .then(() => {
            ownsFullscreen = true;
            if (session.signal.aborted) releaseFullscreen();
          })
          .catch(() => {});
      }
      reset(initialMode ?? 'guided');
      setOwner('');
      setMode(initialMode ?? 'guided');
      setIndex(3);
      (async () => {
        const practice = await openPractice(session.signal);
        if (session.signal.aborted) return;
        if (!practice) {
          router.replace('/learner/lessons');
          return;
        }
        const { position, last } = practice;
        if (position >= 0 && last) {
          setIndex(position);
          if (!initialMode) {
            setMode(last.mode);
            setHint(last.mode === 'guided');
          }
        }
        setOwner(practice.owner);
      })().catch(() => {
        if (!session.signal.aborted) setNotice({ reason: 'technical', fields: {} });
      });
      const entries = cache.current;
      return () => {
        session.abort();
        releaseFullscreen();
        request.current?.abort();
        request.current = null;
        entries.clear();

        setCheck(null);
      };
    }, [initialMode, reset, router])
  );

  function invalidate(i: number) {
    request.current?.abort();
    request.current = null;
    if (boxes) cache.current.delete(i);
    setOutcome(null);
    setPartial(false);
    setMatched((prev) => prev.filter((n) => n !== i));
    setBusy(false);
    setNotice(null);
    setReading(null);

    setCheck(null);
    setChecked(false);
  }
  function change(i: number, value: StrokeData) {
    invalidate(i);
    if (!value.length) {
      faults.current[i] = undefined;
      if (!boxes) cache.current.clear();
    }
    if (faults.current[i])
      setNotice({
        reason: faults.current[i]!,
        fields: boxes ? { [i]: faults.current[i]! } : {},
      });
    if (hint && value.length) hinted.current = true;
    setInk((prev) => {
      const next = [...prev];
      next[i] = value;
      return next;
    });
  }
  function resize(i: number, size: WritingCanvasSize) {
    if (size.width <= 1 || size.height <= 1) return;
    const old = sizes.current[i];
    if (old && old.width === old.height && size.width === size.height) return;
    sizes.current[i] = size;
    if (!old || (old.width === size.width && old.height === size.height)) return;
    if (request.current) invalidate(i);
    setInk((previous) => {
      if (!previous[i]?.length) return previous;
      const scale = Math.min(size.width / old.width, size.height / old.height);
      const next = [...previous];
      next[i] = previous[i].map((line) =>
        line.map((p) => ({
          ...p,
          x: 0.5 + (p.x - 0.5) * ((scale * old.width) / size.width),
          y: 0.5 + (p.y - 0.5) * ((scale * old.height) / size.height),
        }))
      );
      return next;
    });
  }

  // collects canvas and request a check
  async function submit() {
    if (!owner || request.current || drawing || checked) return;
    const controller = new AbortController();
    const { signal } = controller;
    request.current = controller;
    setBusy(true);
    try {
      const fields = Array.from({ length: count }, (_, i) => ({
        ...(boxes
          ? { geometry: sizes.current[i], strokes: ink[i] ?? [] }
          : lineField(ink[i] ?? [], sizes.current[i])),
        fault: faults.current[i],
      }));
      const input: WordInput = mode === 'guided' ? { mode, fields } : { mode: 'freehand', field: fields[0] };
      const checkedWord = await checkWord(input, {
        owner, word, mode, signal, cache: cache.current, hintUsed: hinted.current,
      });
      signal.throwIfAborted();
      if (!checkedWord) {
        reset();
        setOwner('');
        router.replace('/learner/lessons');
        return;
      }
      const { result, grade: assessment } = checkedWord;
      setPartial(checkedWord.partial);
      if (!assessment) {
        if (result.status === 'recognized') {
          const possibilities = result.candidates.length
            ? result.candidates.join(' · ')
            : result.truncated
              ? result.tokens.map((id) => token(id).readings.join('/')).join(' · ')
              : result.readings.join(' · ');
          setReading({
            tokens: result.tokens,
            unicode: result.unicode,
            latin: possibilities,
          });
          setPanel('results');
        } else setNotice(feedback(result, { status: result.status, alignment: null }, 'freehand'));
      } else {
        const { grade, response, passed } = checkedWord;
        setOutcome(grade);
        if (grade.status !== 'technical-error') {
          if (grade.status !== 'correct') setHint(false);
          setPanel('results');
        }
        if (boxes && grade.status !== 'technical-error') {
          setMatched(passed);
          const first = Object.keys(response.fields)[0];
          if (first !== undefined) setActive(Number(first));
        }
        setNotice(response);
        if (grade.status === 'correct') setReading({ tokens: result.tokens, unicode: result.unicode });
      }
      if (mode !== 'open' || __DEV__)
        setCheck({
          input,
          result,
          assessment,
          prompt: mode === 'open' ? null : word.word,
          viewport: { width, height },
        });
      setChecked(result.status !== 'technical-error');
    } catch {
      if (!signal.aborted) {
        setNotice({ reason: 'technical', fields: {} });
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }
  const lock = drawing || busy;
  const hasInk = ink.some((value) => value?.length);
  const success = notice?.reason === 'correct';
  const issues = Object.keys(notice?.fields ?? {}).map(Number);
  const guide = React.useMemo(() => wordGuide(word), [word]);
  const target = free ? practiceLabels[language].open : word.word.toUpperCase();
  const unavailable = notice?.reason === 'technical';
  const failed = checked && !reading;
  const editable = !!ink[active]?.length && !matched.includes(active) && !lock;

  function advance() {
    if (!success || lock) return;
    reset();
    setIndex((index + 1) % lessonWords.length);
  }
  function retry() {
    if (!boxes) {
      const keep = new Set(review.filter((unit) => unit.matched).flatMap((unit) => unit.strokeIds));
      if (keep.size && keep.size < (ink[0]?.length ?? 0)) {
        setPanel(null);
        change(
          0,
          ink[0].filter((_, i) => keep.has(i))
        );
      } else if (keep.size) {
        setPanel(null);
        invalidate(0);
      } else reset();
      return;
    }
    const again = Array.from({ length: count }, (_, i) => i).filter((i) => !matched.includes(i));
    if (!again.length) return;
    again.forEach((i) => change(i, []));
    setActive(again[0]);
    setPanel(null);
  }
  const title = busy
    ? copy('Checking…', 'Sinusuri…')
    : unavailable
      ? copy('Check unavailable', 'Hindi masuri')
      : success
        ? copy('Great work!', 'Magaling!')
        : reading
          ? copy('Possible readings', 'Mga posibleng basa')
          : partial
            ? copy('Almost there!', 'Kaunti na lang!')
            : outcome?.status === 'needs-practice'
              ? copy('Try again', 'Subukang muli')
              : notice
                ? copy('Let’s take a look', 'Suriin natin')
                : drawing || hasInk
                  ? copy('Keep writing', 'Ituloy ang pagsulat')
                  : copy('Ready to write?', 'Handa ka na ba?');
  const detail = busy
    ? copy('Looking at your strokes…', 'Sinusuri ang mga guhit…')
    : issues.length
      ? copy('Check box ', 'Suriin ang kahon ') + issues.map((i) => i + 1).join(', ')
      : notice
        ? message(notice.reason, language)
        : reading
          ? ''
          : free
            ? copy(
                'Write any word. BAYA will show possible readings without a score.',
                'Isulat ang anumang salita. Ipapakita ang mga posibleng basa nang walang puntos.'
              )
            : copy('Tap Analyze when you’re done.', 'Pindutin ang Suriin kapag tapos na.');
  const closeMenu = () => setPanel(null);
  const guideLabel = copy('Word guide', 'Gabay');
  const action = (
    <WritingNavigation
      largeTouch
      phase={busy ? 'checking' : reading ? 'complete' : failed ? 'retry' : 'ready'}
      busy={busy}
      canAdvance={!lock}
      canCheck={hasInk && !lock}
      canEdit={!lock}
      compact={short}
      isLast={false}
      labels={{
        check: free ? copy('Read', 'Basahin') : copy('Analyze', 'Suriin'),
        retry: copy('Retry', 'Ulitin'),
        next: free ? copy('New word', 'Bago') : copy('Next word', 'Susunod'),
        checking: copy('Checking…', 'Sinusuri…'),
      }}
      onCheck={submit}
      onNext={() => (free ? reset() : advance())}
      onRetry={retry}
    />
  );
  const tracingHint = !free && (
    <TracingHintButton
      largeTouch
      hintActive={hint}
      hintDisabled={lock}
      onTracingHint={() => {
        hinted.current = true;
        setHint(!hint);
      }}
    />
  );
  const toolbar = (
    <WritingToolbar
      largeTouch
      canEdit={editable}
      onUndo={() => change(active, ink[active].slice(0, -1))}
      onClear={() => change(active, [])}
    />
  );
  const actionWidth = narrow ? 94 : 110;
  const targetWidth = width - 4 * gap - 2 * (stacked ? 48 : 96 + gap + actionWidth);
  const resultsButton = review.length > 0 && (
    <Tool
      label={copy('Results', 'Resulta')}
      testID="word-feedback"
      icon="circleCheck"
      disabled={lock}
      onPress={() => setPanel('results')}
      hideText={stacked || narrow}
      style={{ maxWidth: 100 }}
    />
  );
  function menu() {
    if (!panel) return null;
    const showReview = panel === 'results' && check && review.length > 0;
    const panelWidth = Math.min(
      width - 20,
      panel === 'guide' ? Math.max(510, guide.units.length * 138) : showReview ? 740 : 430
    );
    return (
      <Modal transparent animationType="fade" onRequestClose={closeMenu}>
        <View style={[local.shade, safe]}>
          <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={closeMenu} />
          <View
            style={[
              styles.panel,
              {
                width: panelWidth,
                maxHeight: height - 20,
                gap: 8,
              },
              (short || width < 360) && { padding: 10 },
            ]}
          >
            <Tool
              label={copy('Close', 'Isara')}
              icon="close"
              hideText
              style={{ position: 'absolute', right: 10, top: 8, zIndex: 1 }}
              onPress={closeMenu}
            />
            {panel === 'guide' ? (
              <WordGuide
                dense={height < 490}
                title={target}
                guide={guide}
                copy={copy}
                active={boxes ? active : undefined}
                matched={matched}
                issues={issues}
              />
            ) : showReview && check ? (
              <WordReview
                {...{ target, guide, copy, language, review, success, height }}
                width={panelWidth}
                input={check.input}
                onAction={success ? advance : retry}
              />
            ) : (
              <WordResults
                {...{
                  copy,
                  language,
                  notice,
                  reading,
                  title,
                  detail,
                  check: __DEV__ ? check : null,
                  success,
                }}
                size={short ? 0 : 110}
              />
            )}
          </View>
        </View>
      </Modal>
    );
  }
  return (
    <View style={[local.root, safe]} testID="word-practice">
      <View style={{ flex: 1, padding: gap }}>
        {!owner ? (
          notice ? (
            <Text style={styles.body}>{detail}</Text>
          ) : (
            <PendingScreen label={copy('Loading…', 'Sandali…')} />
          )
        ) : (
          <>
            <View testID="word-header" style={{ gap, marginBottom: gap, zIndex: 1 }}>
              <View style={[styles.row, { gap, minHeight: short || stacked ? 48 : 56 }]}>
                <View style={[styles.row, { flex: 1, gap }]}>
                  <BackButton
                    size="compact"
                    accessibilityLabel={copy('Back', 'Bumalik')}
                    onPress={() => router.dismissTo({
                      pathname: '/learner/lessons', params: { section: 'words', moduleId: 'writing-notebook' },
                    })}
                  />
                  {!stacked && (
                    <>
                      {tracingHint}
                      {resultsButton}
                    </>
                  )}
                </View>
                <WordTarget
                  title={target}
                  maxWidth={targetWidth}
                  label={guideLabel}
                  compact={short || stacked}
                  disabled={lock}
                  onPress={
                    free
                      ? undefined
                      : () => {
                          hinted.current = true;
                          setPanel('guide');
                        }
                  }
                />
                <View style={[styles.row, { flex: 1, gap, justifyContent: 'flex-end' }]}>
                  {!stacked && (
                    <>
                      {toolbar}
                      <View style={{ width: actionWidth }}>{action}</View>
                    </>
                  )}
                </View>
              </View>
              {stacked && (
                <View style={[styles.row, { justifyContent: 'center', gap: width < 350 ? 4 : 8 }]}>
                  {tracingHint}
                  {resultsButton}
                  {toolbar}
                  <View style={{ flex: 1, maxWidth: 110 }}>{action}</View>
                </View>
              )}
              {!drawing && !review.length && (notice || reading) && (
                <View style={[local.banner, { paddingTop: gap + 6 }]} pointerEvents="box-none">
                  <Pressable
                    testID="word-feedback"
                    accessibilityRole="button"
                    accessibilityLabel={copy('Check results', 'Resulta')}
                    disabled={lock}
                    onPress={() => setPanel('results')}
                    style={[styles.row, local.feedback]}
                  >
                    <AppIcon
                      name={reading ? 'circleCheck' : 'help'}
                      size={18}
                      color={reading ? 'success' : 'accent'}
                    />
                    <Text
                      accessibilityLiveRegion="polite"
                      style={[styles.caption, { fontSize: 14 }]}
                      numberOfLines={2}
                    >
                      {notice && !success ? detail : title}
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>
            <WordPaper
              key={mode + index + '-' + revision}
              {...{
                mode,
                copy,
                hint,
                busy,
                drawing,
                active,
                ink,
                issues,
                matched,
                change,
                resize,
                setDrawing,
              }}
              ids={free ? [] : word.tokens}
              select={setActive}
              fault={(i, value) => {
                invalidate(i);
                faults.current[i] = value;
                setNotice({
                  reason: value,
                  fields: boxes ? { [i]: value } : {},
                });
              }}
            />
            {menu()}
          </>
        )}
      </View>
    </View>
  );
}

const local = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.surface },
  banner: {
    position: 'absolute',
    top: '100%',
    left: 8,
    right: 8,
    alignItems: 'center',
  },
  feedback: {
    maxWidth: '100%',
    backgroundColor: '#FFF5E3',
    borderColor: Colors.border,
    borderWidth: 1,
    borderRadius: 18,
    minHeight: 40,
    paddingHorizontal: 12,
    paddingVertical: 5,
    gap: 6,
  },
  shade: {
    flex: 1,
    backgroundColor: 'rgba(41,30,18,.38)',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
