import { previewLessons } from '../../../../constants/lessonPolicy';
import { playCue } from '../../../../application/audio/effects';
import { openLearnerSettings } from '../settings/LearnerSettingsOverlay';
import { topicCheckpoints } from '../../../../content/characterActivities/checkpoints';
import { WritingCompletion } from './WritingCompletion';
import { WritingPracticeLayout } from './WritingPracticeLayout';
import { useActivityResume } from '../../../resume/ActivityResumeBoundary';
import { useLocalizedAlert } from '../../../localization/useLocalizedAlert';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import { useRouter } from 'expo-router';
import { approvedCurriculum } from '../../../../content/approvedCurriculum';
import { type StrokeData } from '../../../../content/writingEngine';
import { writingSession } from '../../../../application/characterActivities/writingSession';
import { useWritingExit } from './useWritingExit';
import { BayaDialog } from '../../ui/BayaDialog';
import { CharacterNavigation } from './CharacterNavigation';
import { BAYA_WRITING_MASTERY_POLICY } from '../../../../content/writingMastery';
import { auditCheck } from '../../../../application/characterActivities/writingAudit';
import { practiceInputIssue, assessPracticeWriting } from '../../../../application/characterActivities/writingAssessment';
import { WritingMasteryIndicator } from './WritingMasteryIndicator';
import { BayaModelError } from '../../../../ml/BayaModelError';
import { preloadBayaModel } from '../../../../ml/bayaModel';
import { BAYA_MODEL_CONFIG, BAYA_RECOGNITION_MODEL_NAME, BAYA_RECOGNITION_MODEL_VERSION, BAYA_RECOGNITION_MODEL_URL } from '../../../../ml/bayaModelConfig';
import { getBayaRuntimeDiagnostics } from '../../../../ml/bayaRuntimeDiagnostics';
import { getWritingTopic, writingTopics, type WritingTopic } from '../../../../content/writingLessonData';
import { localLearnerService } from '../../../../application/services/localLearnerService';
import { LearnerAppShell } from '../LearnerAppShell';
import { ActivityHeader } from '../activity/ActivityHeader';
import { downloadBayaCapture, isBayaCaptureEnabled, type BayaCaptureDownload } from './bayaCapture';
import { type WritingCanvasSize } from './WritingCanvas';
import { WritingNavigation } from './WritingNavigation';
import { presentTopPrediction, type RecognitionState } from './recognitionPresentation';

const module = approvedCurriculum.find(item => item.id === 'module-3')!;
const totalExercises = writingTopics.reduce((sum, topic) => sum + topic.exercises.length, 0);

function initialSelection(topicId: WritingTopic['id']) {
  let requestedClass;
  if (isBayaCaptureEnabled()) {
    requestedClass = new URLSearchParams(window.location.search).get('bayaTarget');
  } else {
    requestedClass = null;
  }
  const requestedIndex = writingTopics.find(topic => topic.id === topicId)?.exercises.findIndex(exercise => exercise.characterId === requestedClass) ?? -1;
  return { topicId, index: Math.max(0, requestedIndex) };
}

export function WritingPracticeScreen({ topicId, startAtEnd = false }: { topicId: WritingTopic['id']; startAtEnd?: boolean }) {
  useEffect(() => {
    if (Platform.OS === 'web') {
      void preloadBayaModel().catch(error => {
        if (__DEV__) console.warn('[BAYA ML] Preload failed; recognition can retry.', error);
      });
    }
  }, []);

  const topic = getWritingTopic(topicId);
  return topic ? <WritingPracticeSession key={topicId} topic={topic} startAtEnd={startAtEnd} /> : null;
}

function WritingPracticeSession({ topic, startAtEnd }: { topic: WritingTopic; startAtEnd: boolean }) {
  const topicId = topic.id;
  const resume = useActivityResume();
  const [session] = useState(() => writingSession(topic, resume?.counts ?? {},
    resume?.initial.draft.kind === 'writing' ? resume.initial.draft : undefined, resume?.results));
  const [selectedIndex, setIndex] = useState(() => {
    const last = topic.exercises.length - 1;
    if (startAtEnd && session.canAdvance(last)) return last;
    return resume ? session.initial : initialSelection(topicId).index;
  });
  const restored = session.restore(selectedIndex);
  const validCount = session.count(selectedIndex);
  const localizedAlert = useLocalizedAlert();
  const router = useRouter();
  const referenceTarget = useRef<View>(null);
  const canvasTarget = useRef<View>(null);
  const starsTarget = useRef<View>(null);
  const actionTarget = useRef<View>(null);
  const guideTargets = { reference: referenceTarget, canvas: canvasTarget, stars: starsTarget, action: actionTarget };
  const [strokes, setStrokes] = useState<StrokeData>(() => restored?.strokes ?? []);
  const [canvasSize, setCanvasSize] = useState<WritingCanvasSize>({ width: restored?.width ?? 1, height: restored?.height ?? 1 });
  const [review, setReview] = useState<{ strokes: typeof strokes; hints?: import('../../../../application/characterActivities/practiceInk').PracticeInk }>();
  const currentStrokes = useRef(strokes);
  const currentSize = useRef(canvasSize);
  const [requiresRedraw, setRequiresRedraw] = useState(restored?.submitted ?? false);
  const needsRedraw = useRef(restored?.submitted ?? false);
  const evaluatedVersion = useRef(-1);
  const [recognition, setRecognition] = useState<RecognitionState>({ status: 'idle' });
  const [captureDownload, setCaptureDownload] = useState<BayaCaptureDownload | null>(null);
  useEffect(() => () => { if (captureDownload) URL.revokeObjectURL(captureDownload.url); }, [captureDownload]);
  const [busy, setBusy] = useState(false);
  const advancing = useRef(false);
  const completed = useRef(false);
  const checking = useRef(false);
  const drawingVersion = useRef(0);
  const topicIndex = writingTopics.findIndex(item => item.id === topicId);
  const exercise = topic.exercises[selectedIndex];
  const saving = useRef(false);
  const [persisting, setPersisting] = useState(false);
  const leaving = useRef(false);
  const updateResume = resume?.update;
  const saveDraft = useCallback((ink: StrokeData, size: WritingCanvasSize, submitted: boolean, immediate: boolean) => {
    if (leaving.current) return;
    const draft = { kind: 'writing' as const, index: selectedIndex, characterId: exercise.characterId,
      strokes: ink, width: size.width, height: size.height, submitted };
    if (session.remember(draft)) updateResume?.(draft, immediate);
  }, [exercise, selectedIndex, session, updateResume]);
  useEffect(() => {
    saveDraft(strokes, canvasSize, requiresRedraw, requiresRedraw || strokes.length === 0);
  }, [strokes, canvasSize, requiresRedraw, saveDraft]);
  const lastExercise = selectedIndex === topic.exercises.length - 1;
  const lastTopic = topicIndex === writingTopics.length - 1;

  const targetKey = `${topicId}:${exercise.characterId}`;
  const activeTarget = useRef(targetKey);
  useLayoutEffect(() => { activeTarget.current = targetKey; }, [targetKey]);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; drawingVersion.current += 1; }; }, []);
  const resetWriting = useCallback(() => { drawingVersion.current += 1; needsRedraw.current = false; setRequiresRedraw(false); currentStrokes.current = []; setStrokes(currentStrokes.current); setRecognition({ status: 'idle' }); setCaptureDownload(null); }, [setRequiresRedraw, setStrokes, setRecognition, setCaptureDownload]);

  const canProceed = session.canAdvance(selectedIndex);
  const showCompletion = session.locked(selectedIndex);
  const practiceAgain = () => {
    if (targetKey !== activeTarget.current || checking.current || advancing.current || leaving.current) return;
    session.practice(selectedIndex);
    resetWriting();
  };
  const onRetry = () => { if (targetKey === activeTarget.current && !checking.current && !advancing.current && !session.locked(selectedIndex)) resetWriting(); };
  const onClear = () => {
    if (checking.current || advancing.current || needsRedraw.current || session.locked(selectedIndex)) return;
    resetWriting();
  };

  const previousTopic = useRef(false);
  const leaveWriting = () => {
    leaving.current = true;
    session.invalidate();
    drawingVersion.current++;
    void resume?.flush();
    if (previousTopic.current && topicIndex > 0) {
      router.replace({ pathname: '/learner/activities/[topicId]', params: { topicId: writingTopics[topicIndex - 1].id, lessonPage: 'last' } });
      return;
    }
    router.dismissTo('/learner/lessons');
  };
  const exit = useWritingExit(() => checking.current || advancing.current ||
    (!needsRedraw.current && currentStrokes.current.length > 0), leaveWriting);
  const cancelExit = () => { previousTopic.current = false; exit.cancel(); };
  const move = (direction: -1 | 1) => {
    if (!mounted.current || leaving.current || advancing.current || saving.current || targetKey !== activeTarget.current) return;
    if (direction === -1 && selectedIndex === 0 && topicIndex > 0) {
      previousTopic.current = true;
      exit.request();
      return;
    }
    const index = selectedIndex + direction;
    if (!topic.exercises[index] || (direction === 1 && !session.canAdvance(selectedIndex))) return;
    saveDraft(currentStrokes.current, currentSize.current, needsRedraw.current, true);
    session.invalidate();
    activeTarget.current = '';
    checking.current = false;
    setBusy(false);
    resetWriting();
    const saved = session.restore(index);
    if (saved) {
      currentStrokes.current = saved.strokes;
      setStrokes(saved.strokes);
      needsRedraw.current = saved.submitted;
      setRequiresRedraw(saved.submitted);
    }
    setIndex(index);
  };
  const onChangeStrokes = (nextStrokes: StrokeData) => { if (targetKey !== activeTarget.current || leaving.current || checking.current || needsRedraw.current || session.locked(selectedIndex)) return; drawingVersion.current += 1; currentStrokes.current = nextStrokes; setStrokes(nextStrokes); setRecognition({ status: 'idle' }); setCaptureDownload(null); };
  const onUndo = () => { if (checking.current || advancing.current || needsRedraw.current || session.locked(selectedIndex)) return; drawingVersion.current += 1; currentStrokes.current = currentStrokes.current.slice(0, -1); setStrokes(currentStrokes.current); setRecognition({ status: 'idle' }); setCaptureDownload(null); };
  const onCheck = async () => {
    if (leaving.current || !mounted.current || strokes !== currentStrokes.current || canvasSize !== currentSize.current || targetKey !== activeTarget.current || !exercise || checking.current || busy || needsRedraw.current || session.locked(selectedIndex) || evaluatedVersion.current === drawingVersion.current) return;
    const issue = practiceInputIssue(strokes, canvasSize);
    if (issue) {
      const check = auditCheck('practice', exercise.characterId, true, strokes, canvasSize, issue);
      setRecognition({ status: issue });
      if (__DEV__ && Platform.OS === 'web' && isBayaCaptureEnabled()) {
        try { setCaptureDownload(downloadBayaCapture(exercise.characterId, strokes, canvasSize, [], 0, issue)); }
        catch (error) { console.warn('[BAYA CAPTURE] Could not export input issue', error); }
      }
      return;
    }
    checking.current = true;
    const version = drawingVersion.current;
    const submittedTarget = targetKey;
    const pending = session.beginCheck();
    const isCurrent = () => pending() && (!resume || resume.isActive()) && mounted.current && version === drawingVersion.current && submittedTarget === activeTarget.current;
    evaluatedVersion.current = version;
    needsRedraw.current = true;
    setRequiresRedraw(true);
    saveDraft(strokes, canvasSize, true, true);
    const submittedStrokes = strokes;
    const submittedSize = canvasSize;
    const diagnostic = {
      ...getBayaRuntimeDiagnostics(),
      modelName: BAYA_RECOGNITION_MODEL_NAME,
      modelVersion: BAYA_RECOGNITION_MODEL_VERSION,
      modelUrl: BAYA_RECOGNITION_MODEL_URL,
      wasmPath: BAYA_MODEL_CONFIG.runtimeBaseUrl,
      target: exercise.characterId,
      strokeCount: submittedStrokes.length,
      pointCount: submittedStrokes.reduce((count, stroke) => count + stroke.length, 0),
    };
    const phases = { captureStarted: false, captureCompleted: false, inferenceStarted: false, inferenceCompleted: false };
    if (__DEV__) console.info('[BAYA Recognition] Suriin', JSON.stringify({ ...diagnostic, ...phases }));
    setBusy(true);
    setRecognition({ status: 'analyzing' });
    try {
      const analysisStarted=performance.now();
      const captureEnabled = Platform.OS === 'web' && isBayaCaptureEnabled();
      const { ranked, decision, attempt } = await assessPracticeWriting(submittedStrokes, submittedSize, exercise.characterId, {
        onCaptureStarted: () => {
          phases.captureStarted = true;
          if (__DEV__) console.info('[BAYA Recognition] Capture started', JSON.stringify({ ...diagnostic, ...phases }));
        },
        onCaptureCompleted: shapes => {
          phases.captureCompleted = true;
          if (__DEV__) console.info('[BAYA Recognition] Capture completed', JSON.stringify({ ...diagnostic, ...phases, ...shapes }));
        },
        onInferenceStarted: () => {
          phases.inferenceStarted = true;
          if (__DEV__) console.info('[BAYA Recognition] Inference started', JSON.stringify({ ...diagnostic, ...phases }));
        },
        onInferenceCompleted: () => { phases.inferenceCompleted = true; },
      });
      if (!isCurrent()) return;
      const check = auditCheck('practice', exercise.characterId, true, submittedStrokes, submittedSize,
        decision.status === 'recognized' ? (decision.accepted ? 'accepted' : 'structure-retry')
          : 'reason' in decision ? decision.reason : decision.status, ranked);
      setReview({ strokes: submittedStrokes, hints: check?.hints });
      if (captureEnabled && ranked.length) {
        try { setCaptureDownload(downloadBayaCapture(exercise.characterId, submittedStrokes, submittedSize, ranked, performance.now()-analysisStarted)); }
        catch (captureError) { if (__DEV__) console.warn('[BAYA CAPTURE] Could not download diagnostic JSON', captureError); }
      }
      if (!attempt) {
        setRecognition(decision.status === 'insufficient-input' ? {status:'empty'} : decision);
        return;
      }
      const top = ranked[0];
      saving.current = true;
      setPersisting(true);
      const valid = attempt.result === 'valid';
      try {
        if (!previewLessons) {
          if (resume) await localLearnerService.recordWritingAttempt(topicId, attempt, undefined, resume.initial.profileId);
          else await localLearnerService.recordWritingAttempt(topicId, attempt);
        }
      }
      catch (error) {
        if (isCurrent()) localizedAlert('Hindi naitala ang pagsasanay', 'Subukan muli.');
        throw error;
      }
      // A resize can invalidate presentation while a committed attempt still counts.
      if (!pending() || !mounted.current) return;
      session.record(selectedIndex, valid, { confidence: attempt.confidence, strokes: submittedStrokes });
      if (!isCurrent()) return;
      playCue(!valid ? 'incorrect' : session.mastered(selectedIndex) ? 'canvas' : 'correct');
      if (valid && session.count(selectedIndex) > validCount) playCue('star');
      setRecognition(decision.status === 'recognized'
        ? { status: 'success', prediction: presentTopPrediction(top), accepted: valid, shapeReason: top.shape }
        : decision);
      if (__DEV__) console.info('[BAYA Recognition] Result', JSON.stringify({ ...diagnostic, ...phases, top1: top.label, top1Confidence: top.probability, shape:top.shape, top3: ranked.map(prediction => prediction.label), isCorrect: valid, stateUpdated: true }));
    } catch (error) {
      const stateUpdated = isCurrent();
      if (__DEV__) console.warn('[BAYA Recognition] Failed', JSON.stringify({ ...diagnostic, ...phases, stateUpdated, error: (() => {
        if (error instanceof Error) {
          return error.message;
        } else {
          return String(error);
        }
      })() }));
      if (stateUpdated) setRecognition({ status: error instanceof BayaModelError && error.code === 'INSUFFICIENT_INPUT' ? 'too-small' : 'error' });
    } finally {
      if (pending()) {
        saving.current = checking.current = false;
        if (mounted.current) { setPersisting(false); setBusy(false); }
      }
    }
  };
  const onNext = async () => {
    if (leaving.current || !mounted.current || completed.current || targetKey !== activeTarget.current || checking.current || busy || advancing.current) return;
    if (!session.canAdvance(selectedIndex)) return;
    if (!lastExercise) { move(1); return; }
    if (previewLessons) return leaveWriting();
    advancing.current = true;
    setBusy(true);
    const completionTarget = targetKey;
    let target;
    if (!lastTopic) {
      target = writingTopics[topicIndex + 1].id;
    } else {
      target = '/learner/lessons';
    }
    try {
      if (__DEV__) console.info('[BAYA Progress] request topicId=%s source=writing_next target=%s', topicId, target);
      if (!resume?.alreadyCompleted) {
        if (resume) await localLearnerService.completeTopic(topicId, undefined, resume.initial.profileId);
        else await localLearnerService.completeTopic(topicId);
      }
      completed.current = true;
      if (leaving.current || !mounted.current || (resume && !resume.isActive()) || completionTarget !== activeTarget.current) return;
      if (__DEV__) console.info('[BAYA Progress] navigate topicId=%s target=%s', topicId, target);
      const checkpoint = topicCheckpoints.find(c => c.topicId === topicId);
      playCue(checkpoint ? 'finish' : 'next');
      if (checkpoint) router.replace({ pathname: '/learner/character-activities', params: { checkpointId: checkpoint.id, fromLesson: '1' } });
      else if (!lastTopic) router.replace({ pathname: '/learner/activities/[topicId]', params: { topicId: writingTopics[topicIndex + 1].id } });
      else leaveWriting();
    } catch (error) {
      if (__DEV__) console.warn('[BAYA Progress] request topicId=%s status=failed', topicId, { error });
      localizedAlert('Could not save progress', 'Please try again.');
    } finally { advancing.current = false; if (mounted.current) setBusy(false); }
  };

  const previousCount = writingTopics.slice(0, topicIndex).reduce((sum, item) => sum + item.exercises.length, 0);
  const unsuccessful = recognition.status === 'error' || recognition.status === 'uncertain' || recognition.status === 'rejected' || recognition.status === 'too-small' || recognition.status === 'separate-ink' || (recognition.status === 'success' && !recognition.accepted);
  let actionPhase: 'repeat' | 'complete' | 'checking' | 'retry' | 'ready';
  if (showCompletion) {
    actionPhase = 'complete';
  } else {
    if (busy) {
      actionPhase = 'checking';
    } else {
      if (requiresRedraw) {
        actionPhase = recognition.status === 'success' && recognition.accepted ? 'repeat' : 'retry';
      } else {
        actionPhase = 'ready';
      }
    }
  }
  return <LearnerAppShell
    activeRoute="/learner/lessons"
    backgroundColor="#FFFDF7"
    header={<ActivityHeader currentStep={previousCount + selectedIndex + 1} totalSteps={totalExercises} onBack={exit.request}
      action={<CharacterNavigation index={selectedIndex} total={topic.exercises.length} locked={persisting || advancing.current} hasPreviousTopic={topicIndex > 0}
        canAdvance={canProceed && !busy} onPrevious={() => move(-1)} onNext={() => void onNext()} />} onOpenSettings={openLearnerSettings} subtitle={topic.title} title={module.title} />}
    showBottomNavigation={false}

    testID={`writing-practice-screen-${topicId}`}
  >
    {exit.confirm && <BayaDialog visible title="Leave writing practice?"
      description="Your saved progress stays here. A check in progress may stop."
      primaryAction={{ label: 'Leave', onPress: exit.accept }} secondaryAction={{ label: 'Cancel', onPress: cancelExit }} onDismiss={cancelExit} />}
    <WritingPracticeLayout hints={unsuccessful && review?.strokes === strokes ? review.hints : undefined} showTracingGuide exercise={exercise} targetKey={targetKey}
      completion={showCompletion && <WritingCompletion key={`completion:${targetKey}`} confidence={session.result(selectedIndex)?.confidence} onRetry={practiceAgain} />}
      feedback={showCompletion && recognition.status === 'idle' ? 'Nakuha na ang dalawang bituin. Maaari nang magpatuloy.' : undefined}
      instruction={{ count: validCount, unsuccessful }}
      toolbar={{ canEdit: strokes.length > 0 && !busy && !requiresRedraw && !showCompletion, onClear, onUndo }}
      canvas={{ strokes: showCompletion ? session.result(selectedIndex)?.strokes ?? strokes : strokes, disabled: busy || requiresRedraw || showCompletion, onChange: onChangeStrokes,
        onStrokeEnd: draft => { if (targetKey === activeTarget.current) saveDraft(draft, currentSize.current, needsRedraw.current, true); },
        onSizeChange: size => { if (targetKey === activeTarget.current && (size.width !== canvasSize.width || size.height !== canvasSize.height)) { drawingVersion.current += 1; currentSize.current = size; setCanvasSize(size); if (checking.current) setRecognition({ status: 'idle' }); } } }}
      recognition={recognition} phase={actionPhase} guideTargets={guideTargets}
      action={({ compact }) => <WritingNavigation hasCharacterControls phase={actionPhase} busy={busy} canAdvance={canProceed && !busy} canCheck={strokes.some(stroke => stroke.length > 0) && !busy && !requiresRedraw && !showCompletion} canEdit={!busy} compact={compact} isLast={lastTopic && lastExercise && !topicCheckpoints.some(c => c.topicId === topicId)} targetRef={actionTarget} onCheck={() => { void onCheck(); }} onNext={() => { void onNext(); }} onRetry={onRetry} />}
      progress={({ dense }) => <WritingMasteryIndicator targetRef={starsTarget} key={targetKey} count={validCount} required={BAYA_WRITING_MASTERY_POLICY.requiredValidAttempts} compact={dense} />}
      diagnostic={captureDownload && <><a download={captureDownload.filename} href={captureDownload.url}>Download diagnostic JSON</a>{captureDownload.png && <a download="normalized.png" href={captureDownload.png}>Download PNG</a>}</>}
    />
  </LearnerAppShell>;
}
