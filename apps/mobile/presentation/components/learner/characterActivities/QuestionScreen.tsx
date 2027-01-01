import { playCue } from '../../../../application/audio/effects';
import { clamp, useLayoutMetrics } from '../../../hooks/useLayoutMetrics';
import { BayaModelError } from '../../../../ml/BayaModelError';
import { HintButton } from '../rewards/HintButton';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { glyphClass, questionRecording, type CharacterActivity, type CharacterQuestion } from '../../../../content/characterActivities';
import { type Answer, type SetAttempt } from '../../../../application/characterActivities/assessment';
import { characterActivityService as service } from '../../../../application/services/characterActivityService';
import { validWritingCanvas } from '../../../../content/writingCanvasValidation';
import type { StrokeData } from '../../../../content/writingEngine';
import { recognizeQuizWriting } from '../../../../application/characterActivities/quizWriting';
import { auditCheck } from '../../../../application/characterActivities/writingAudit';
import { assessQuizWriting } from '../../../../application/characterActivities/writingAssessment';
import { canonicalTarget } from '../../../../ml/bayaClassLabels';
import { writingClassId } from '../../../../content/writingMastery';
import { presentTopPrediction, type RecognitionState } from '../writing/recognitionPresentation';
import { pendingDelayMs } from '../../ui/PendingIndicator';
import { AppButton } from '../../ui/AppButton';
import { AudioPrompt, ChoiceOptions, Glyph, s } from './QuestionParts';
import { useLocalization } from '../../../localization/LocalizationProvider';
import { useCharacterCopy } from './copy';
import { AssessmentSlide } from './AssessmentSlide';
import { WritingActivityPresentation } from './WritingActivityPresentation';

export function QuestionScreen({ activity, question: q, attempt, onChange, total = 5, context }: {
  activity: CharacterActivity; question: CharacterQuestion; attempt: SetAttempt; onChange: (a: SetAttempt) => void; total?: number; context?: string;
}) {
  const copy = useCharacterCopy();
  const { language } = useLocalization();
  const questionTitle = language === 'tl'
    ? ['Aling titik ang tumutugma sa tunog?', 'Anong tunog ang katumbas ng titik na ito?', 'Aling titik ang tumutugma rito?'][activity.number - 1]
    : ['Which character matches the sound?', 'Which sound matches this character?', 'Which character matches this sound?'][activity.number - 1];
  const { width, height, compact, heading } = useLayoutMetrics();
  const promptSize = Math.floor(clamp(Math.min(height * .23, width * .28), 56, 154));
  const [recognition, setRecognition] = useState<RecognitionState>({status: 'idle'});
  const [selected, setSelected] = useState<string>();
  const [played, setPlayed] = useState(false);
  const onPlayed = useCallback(() => setPlayed(true), []);
  const [hintedQuestion, setHintedQuestion] = useState<string>();
  const hintKey = JSON.stringify([attempt.profileId, attempt.id, q.id]);
  const [strokes, setStrokes] = useState<StrokeData>([]);
  const [geometry, setGeometry] = useState({ width: 1, height: 1 });
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const lock = useRef(false), mounted = useRef(true);
  const pendingAnswer = useRef<Answer | null>(null);
  const canvasVersion = useRef(0);
  const resizeCanvas = useCallback((size: {width:number; height:number}) => {
    if(size.width===geometry.width && size.height===geometry.height) return;
    canvasVersion.current++;
    pendingAnswer.current=null;
    setGeometry(size);
    setRecognition({status:'idle'});
  },[geometry]);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const response = attempt.responses.find(item => item.questionId === q.id);
  const unavailable = activity.number === 1 && !questionRecording(q);
  // package the answer and submit it to the service 
  async function submit() {
    if (lock.current || response) return;
    lock.current = true; setBusy(true); setError('');
    try {
      let answer = pendingAnswer.current;
      if (unavailable) answer = { kind: 'unavailable', reason: 'recording-pending-validation' };
      if (!answer && q.type === 'multiple-choice') {
        if (!selected) return;
        answer = { kind: 'choice', optionId: selected, audioPlayed: played };
      } else if (!answer && q.type === 'handwriting') {
        const insufficientStatus = strokes.length ? 'too-small' : 'empty';
        const target = glyphClass(q.expectedGlyph);
        const guided = hintedQuestion === hintKey;
        if (!validWritingCanvas(strokes, geometry)) {
          auditCheck('quiz', target, guided, strokes, geometry, insufficientStatus, [], q.id);
          setRecognition({status: insufficientStatus});
          return;
        }
        const version = canvasVersion.current;
        const analyzing = setTimeout(() => {
          if (mounted.current && version === canvasVersion.current) setRecognition({status: 'analyzing'});
        }, pendingDelayMs);
        const predictions = await recognizeQuizWriting(strokes, geometry, target).finally(() => clearTimeout(analyzing));
        if (!mounted.current || version !== canvasVersion.current) return;
        if (typeof predictions === 'string') {
          auditCheck('quiz', target, guided, strokes, geometry, predictions, [], q.id);
          setRecognition({ status: predictions });
          return;
        }
        const assessment = assessQuizWriting(predictions, target);
        const check = auditCheck('quiz', target, guided, strokes, geometry,
          assessment.failure ?? 'accepted', predictions, q.id);
        if (!assessment.answer) {
          await service.failure(attempt, assessment.failure, undefined, check);
          const { decision } = assessment;
          if (mounted.current) {
            playCue('incorrect');
            if (decision.status === 'recognized') {
              setRecognition({ status: 'success', prediction: presentTopPrediction(decision.prediction),
                accepted: false, shapeReason: decision.prediction.shape });
            } else setRecognition(decision.status === 'insufficient-input' ? {status:'too-small'} : decision);
          }
          return;
        }
        answer = assessment.answer;
      }
      if (!answer || !mounted.current) return;
      pendingAnswer.current = answer;
      const saved = await service.submit(attempt, q.id, answer);
      if (mounted.current) {
        playCue(saved.responses[attempt.cursor]?.correct ? (q.type === 'handwriting' ? 'canvas' : 'correct') : 'incorrect');
        if (q.type === 'multiple-choice') { onChange(await service.advance(saved)); }
        else onChange(saved);
      }
    } catch (cause) {
      if (mounted.current) setRecognition({status: cause instanceof BayaModelError && cause.code === 'INSUFFICIENT_INPUT' ? 'too-small' : 'error'});
      await service.failure(attempt, 'inference-or-save-error').catch(() => undefined);
    } finally { lock.current = false; if (mounted.current) setBusy(false); }
  }
  async function advance() {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try { const saved = await service.advance(attempt); if (mounted.current) onChange(saved); }
    catch { if (mounted.current) setError(copy.error); }
    finally { lock.current = false; if (mounted.current) setBusy(false); }
  }
  const clear = () => { if (!lock.current && !response) { setStrokes([]); pendingAnswer.current = null; setError(''); setRecognition({status:'idle'}); } };
  if (q.type === 'handwriting') return <View style={{flex:1,minHeight:0}} testID={`question-${q.id}`}>
    <WritingActivityPresentation hint={<HintButton onUse={() => setHintedQuestion(hintKey)} key={hintKey} attempt={attempt} question={q} disabled={busy||!!response}/>} showTracingGuide={hintedQuestion === hintKey} position={attempt.cursor + 1} total={total} context={context} question={q} busy={busy} submitted={!!response} result={response?.correct} error={error}
      recognition={response?.answer.kind === 'writing' ? {status:'success',accepted:response.correct === true,prediction:presentTopPrediction({
        ...response.answer.prediction, label: canonicalTarget(response.answer.prediction.label),
        classIndex: writingClassId(response.answer.prediction.label),
      })} : recognition}
      canvas={{strokes, aspectAwareInput:true, onChange: next => { if (!lock.current && !response) { pendingAnswer.current=null;setStrokes(next);setError('');setRecognition({status:'idle'}); } }, onSizeChange:resizeCanvas, disabled:busy || !!response}}
      onClear={clear} onUndo={() => { if (!lock.current && !response) {setStrokes(prev=>prev.slice(0,-1));pendingAnswer.current=null;setError('');setRecognition({status:'idle'});} }}
      onCheck={() => void submit()} onNext={() => void advance()} />
  </View>;
  return <View style={{flex:1,minHeight:0}} testID={`question-${q.id}`}>
    <AssessmentSlide questionId={q.id} label={`${copy.question} ${attempt.cursor + 1} ${copy.of} ${total}`}
      progress={null}
      guidance={copy.instructions[activity.number-1]}
      focus={<><Text style={{fontSize:heading,lineHeight:heading + 4,fontWeight:'700',color:'#342214',textAlign:'center'}}>{questionTitle}</Text>{activity.number===1 ? <AudioPrompt compact question={q} played={played} onPlayed={onPlayed} /> : activity.number===2 ? <Glyph glyph={q.prompt} label={copy.question} size={promptSize} /> : <Text style={[s.word,{fontSize:compact ? 32 : 44}]}>{q.prompt}</Text>}</>}
      choices={<ChoiceOptions compact={compact} question={q} glyphs={activity.number!==2} selected={response?.answer.kind==='choice' ? response.answer.optionId : selected}
        checkedLetter={response && response.correct !== null ? q.correctLetter : undefined} disabled={busy || !!response || unavailable} onSelect={id=>{setSelected(id);pendingAnswer.current=null;}} />}
      action={<>
        {!!error && <Text accessibilityRole="alert" style={[s.body,{fontSize:14,lineHeight:18}]}>{error}</Text>}

        <AppButton compact fullWidth={false} label="" icon="chevronRight" style={{ width: 42, height: 44, minHeight: 44, paddingHorizontal: 0, borderWidth: 1 }}
          accessibilityLabel={copy.next} busy={busy}
          disabled={busy || (!response && !unavailable && (!selected || (activity.number===1 && !played)))} onPress={() => void (response ? advance() : submit())} />
      </>} />
  </View>;
}
