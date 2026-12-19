import { GavinoGlyph } from '../../components/ui/GavinoGlyph';
import React, { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, View, Text, StyleSheet, useWindowDimensions } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { WritingCanvas, type WritingCanvasSize } from '../../components/learner/writing/WritingCanvas';
import { WritingToolbar } from '../../components/learner/writing/WritingToolbar';
import { curriculumService } from '../../database/services/curriculumService';
import { localLearnerService } from '../../database/services/localLearnerService';
import { useLocalization } from '../../localization/LocalizationProvider';
import type { StrokeData } from '../../content/writingEngine';
import { secureId } from '../../modules/secureId';
import { getBaybayinTracingGuide } from '../../content/baybayinTracingGuides';
import { lessonWords, token } from '../../modules/wordRecognition/language';
import { developmentPreview } from '../../modules/wordRecognition/gates';
import { WordDiagnostics, type WordCheck } from '../../modules/wordRecognition/WordDiagnostics';
import {
  recognizeWord,
  type Field,
  type FieldCache,
  type WordInput,
} from '../../modules/wordRecognition/service';
import { canPractice, latestPractice, savePractice } from '../../modules/wordRecognition/practice';
import { LearnerPageHeader } from '../../components/learner/LearnerPageHeader';
import { AppButton } from '../../components/ui/AppButton';
import { BayaMascot } from '../../components/branding/BayaMascot';

import { feedback, message } from '../../modules/wordRecognition/feedback';
import { Colors, FontFamily } from '../../constants/theme';

import {
  practiceLabels,
  practiceModes,
  type PracticeMode,
} from '../../modules/wordRecognition/practiceModes';

function Button({
  title,
  onPress,
  disabled,
  primary,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  primary?: boolean;
}) {
  return (
    <AppButton
      compact
      style={styles.button}
      fullWidth={false}
      label={title}
      accessibilityLabel={title}
      tone={primary ? 'primary' : 'outlinePrimary'}
      onPress={onPress}
      disabled={disabled}
    />
  );
}

// Removing a message at pen-down can clamp the scroll offset mid-stroke.
// Retain its measured space until the next check or prompt, without stale text.
function FeedbackSpace({ children }: { children: React.ReactNode }) {
  const [height, setHeight] = useState(0);
  return (
    <View
      style={children ? undefined : { height }}
      onLayout={({ nativeEvent }) => {
        if (children) setHeight(nativeEvent.layout.height);
      }}
    >
      {children}
    </View>
  );
}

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
  const [reading, setReading] = useState<{ tokens: readonly string[]; unicode: string; latin?: string } | null>(null);
  const [check, setCheck] = useState<WordCheck | null>(null);
  const [checked, setChecked] = useState(false);
  const { width, height } = useWindowDimensions();
  const compact = width < 380 || height < 450;
  const padding = compact ? 8 : 16;
  const word = lessonWords[index];
  const count = mode === 'guided' ? word.tokens.length : 1;

  const reset = useCallback(() => {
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
      reset();
      setOwner('');
      setMode(initialMode ?? 'guided');
      setIndex(3);
      (async () => {
        const modules = await curriculumService.getCurriculumModules();
        const learner = await localLearnerService.getActiveLearner();
        if (session.signal.aborted) return;
        if (!canPractice(modules) || !learner) {
          router.replace('/learner/lessons');
          return;
        }
        const last = await latestPractice(learner.profile_id);
        if (session.signal.aborted) return;
        const position = lessonWords.findIndex((entry) => entry.word === last?.word);
        if (position >= 0 && last) {
          setIndex(position);
          if (!initialMode) setMode(last.mode === 'freehand' ? 'freehand' : 'guided');
        }
        setOwner(learner.profile_id);
      })().catch(() => {
        if (!session.signal.aborted) setNotice({ reason: 'technical', fields: {} });
      });
      const entries = cache.current;
      return () => {
        session.abort();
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
    cache.current.delete(i);
    setBusy(false);
    setNotice(null);
    setReading(null);
    setCheck(null);
    setChecked(false);
  }
  function change(i: number, value: StrokeData) {
    invalidate(i);
    if (!value.length) faults.current[i] = undefined;
    setInk((prev) => {
      const next = [...prev];
      next[i] = value;
      return next;
    });
  }
  function resize(i: number, size: WritingCanvasSize) {
    const old = sizes.current[i];
    sizes.current[i] = size;
    if (!old || (old.width === size.width && old.height === size.height)) return;
    invalidate(i);
    // Preserve distances and aspect ratio on rotation. Do not stretch
    // a landscape drawing to fill the portrait canvas.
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
  async function submit() {
    if (!owner || request.current || drawing || checked) return;
    const controller = new AbortController();
    const { signal } = controller;
    request.current = controller;
    setBusy(true);
    try {
      const fields = Array.from({ length: count }, (_, i) => ({
        geometry: sizes.current[i],
        strokes: ink[i] ?? [],
        fault: faults.current[i],
      }));
      const input: WordInput = mode === 'guided' ? { mode, fields } : { mode: 'freehand', field: fields[0] };
      const result = await recognizeWord(input, signal, cache.current);
      signal.throwIfAborted();
      const learner = await localLearnerService.getActiveLearner();
      signal.throwIfAborted();
      if (learner?.profile_id !== owner) {
        reset();
        setOwner('');
        router.replace('/learner/lessons');
        return;
      }
      let assessment: WordCheck['assessment'] = null;
      if (mode === 'open') {
        if (result.status === 'recognized') {
          const possibilities = result.candidates.length
            ? result.candidates.join(' · ')
            : result.truncated
              ? result.tokens.map((id) => token(id).readings.join('/')).join(' · ')
              : result.readings.join(' · ');
          setReading({ tokens: result.tokens, unicode: result.unicode, latin: possibilities });
        } else setNotice(feedback(result, { status: result.status, alignment: null }, 'freehand'));
      } else {
        const grade = await savePractice(owner, secureId(), word, mode, result, undefined, signal);
        signal.throwIfAborted();
        assessment = grade;
        setNotice(feedback(result, grade, mode));
        if (grade.status === 'correct') setReading({ tokens: result.tokens, unicode: result.unicode });
      }
      if (developmentPreview)
        setCheck({
          input,
          result,
          assessment,
          prompt: mode === 'open' ? null : word.word,
          viewport: { width, height },
        });
      setChecked(result.status !== 'technical-error');
    } catch {
      if (!signal.aborted) setNotice({ reason: 'technical', fields: {} });
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }
  const labels = practiceLabels[language];
  const inlineModes = width >= 640;
  const modes = owner ? (
    <View style={[styles.modes, inlineModes && { width: Math.min(450, width * 0.58) }]}>
      {practiceModes.map((choice) => (
        <Pressable
          key={choice}
          accessibilityRole="button"
          accessibilityLabel={labels[choice]}
          accessibilityState={{ selected: choice === mode, disabled: busy || drawing }}
          disabled={busy || drawing}
          onPress={() => {
            if (choice !== mode) {
              reset();
              setMode(choice);
            }
          }}
          style={({ pressed }) => [
            styles.mode,
            choice === mode && styles.selected,
            pressed && { opacity: 0.7 },
          ]}
        >
          <Text style={[styles.modeText, choice === mode && styles.activeText]}>{labels[choice]}</Text>
        </Pressable>
      ))}
    </View>
  ) : null;
  return (
    <ScrollView
      testID="word-practice"
      scrollEnabled={!drawing}
      contentContainerStyle={[styles.page, { padding, gap: compact ? 8 : 12 }]}
    >
      <LearnerPageHeader
        action={inlineModes ? modes : undefined}
        title={copy('Word writing', 'Pagsulat ng salita')}
        subtitle={copy('Preview · No scores', 'Paunang subok · Walang puntos')}
        onBack={() => router.dismissTo('/learner/lessons')}
      />
      {!!owner && (
        <>
          {!inlineModes && modes}
          <View style={styles.prompt}>
            <BayaMascot size={compact ? 32 : 52} decorative />
            <Text accessibilityRole="header" style={[styles.title, compact && { fontSize: 18 }]}>
              {mode === 'open'
                ? copy('Write a Baybayin word', 'Sumulat ng salita sa Baybayin')
                : copy(
                    'Write ' + word.word.toUpperCase() + ' in Baybayin',
                    'Isulat ang ' + word.word.toUpperCase() + ' sa Baybayin'
                  )}
            </Text>
          </View>
          {width < 480 && mode !== 'guided' && (mode === 'open' || word.tokens.length > 3) && (
            <Text style={styles.label}>
              {copy('For more room, turn your phone sideways.', 'Ihiga ang telepono para mas maluwag.')}
            </Text>
          )}
          <View style={styles.row}>
            {Array.from({ length: count }, (_, i) => {
              const issue = notice?.fields[i];
              return (
                <View
                  key={mode + '-' + index + '-' + i}
                  style={[
                    styles.field,
                    mode !== 'guided' && { padding: 0, borderWidth: 0 },
                    {
                      width:
                        mode === 'guided' ? Math.min(260, Math.floor((width - 2 * padding - 8) / 2)) : '100%',
                    },
                    issue && styles.review,
                  ]}
                >
                  {mode === 'guided' && (
                    <Text style={styles.label}>
                      {copy('Character', 'Simbolo')} {i + 1}
                    </Text>
                  )}
                  <View
                    style={{
                      height:
                        mode === 'guided'
                          ? compact
                            ? 145
                            : 160
                          : Math.max(150, Math.min(260, height * 0.47)),
                    }}
                  >
                    <WritingCanvas
                      compact
                      dense
                      fillHeight
                      hintImage={mode === 'guided' ? getBaybayinTracingGuide(word.tokens[i]) : undefined}
                      uniformPen={mode !== 'guided'}
                      disabled={busy}
                      strokes={ink[i] ?? []}
                      onSizeChange={(size) => resize(i, size)}
                      onChange={(value) => change(i, value)}
                      onStrokeActive={setDrawing}
                      onInputFault={(fault) => {
                        invalidate(i);
                        faults.current[i] = fault;
                      }}
                    />
                  </View>
                  <WritingToolbar
                    dense
                    canEdit={!busy && !drawing && !!ink[i]?.length}
                    onClear={() => change(i, [])}
                    onUndo={() => change(i, ink[i].slice(0, -1))}
                  />
                  <FeedbackSpace>
                    {issue ? <Text style={styles.label}>{message(issue, language)}</Text> : null}
                  </FeedbackSpace>
                </View>
              );
            })}
          </View>
          <View style={styles.row}>
            <Button
              primary
              disabled={busy || drawing || checked || !ink.some((s) => s?.length)}
              title={
                busy
                  ? copy('Checking…', 'Sinusuri…')
                  : mode === 'open'
                    ? copy('Read my writing', 'Basahin ang sulat')
                    : copy('Check my word', 'Suriin ang salita')
              }
              onPress={submit}
            />
            {mode !== 'open' && (
              <Button
                disabled={busy || drawing}
                title={copy('Next word', 'Susunod na salita')}
                onPress={() => {
                  reset();
                  setIndex((index + 1) % lessonWords.length);
                }}
              />
            )}
          </View>
        </>
      )}
      <FeedbackSpace key={mode + '-' + index}>
        {notice || reading || check ? (
          <View style={{ gap: 8 }}>
            {notice && (
              <Text accessibilityLiveRegion="polite" style={styles.label}>
                {Object.keys(notice.fields).length
                  ? copy('Check box ', 'Suriin ang kahon ') +
                    Object.keys(notice.fields)
                      .map((i) => Number(i) + 1)
                      .join(', ')
                  : mode === 'freehand' && notice.reason === 'wrong'
                    ? copy('Try writing ', 'Subukang isulat muli ang ') +
                      word.word.toUpperCase() +
                      copy(' again.', '.')
                    : message(notice.reason, language)}
              </Text>
            )}
            {!!reading && (
              <View accessibilityLiveRegion="polite" style={{ alignItems: 'center' }}>
                <View accessible accessibilityLabel={reading.unicode} style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' }}>
                  {reading.tokens.map((id, i) => (
                    <GavinoGlyph key={i} source={getBaybayinTracingGuide(id)} style={{ width: 38, height: 38 }} />
                  ))}
                </View>
                {!!reading.latin && <Text style={styles.title}>{reading.latin}</Text>}
              </View>
            )}
            {developmentPreview && check && <WordDiagnostics check={check} language={language} />}
          </View>
        ) : null}
      </FeedbackSpace>
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  modes: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderColor: Colors.border,
    borderWidth: 1,
    borderRadius: 24,
    padding: 2,
    alignSelf: 'center',
    width: '100%',
  },
  mode: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
  },
  selected: { backgroundColor: Colors.accent },
  modeText: {
    fontFamily: FontFamily.rounded,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
    color: Colors.textSecondary,
  },
  activeText: { color: Colors.primary },
  button: { paddingHorizontal: 12, maxWidth: '100%' },
  page: { backgroundColor: Colors.background, flexGrow: 1 },
  prompt: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  title: {
    fontFamily: FontFamily.rounded,
    fontSize: 23,
    fontWeight: '700',
    color: Colors.textPrimary,
    textAlign: 'center',
    flexShrink: 1,
  },
  label: {
    fontFamily: FontFamily.body,
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
    color: Colors.textPrimary,
  },
  field: { padding: 6, borderWidth: 2, borderColor: 'transparent', borderRadius: 18, gap: 4 },
  review: { borderColor: Colors.accent, backgroundColor: '#FFF2DB' },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
});
