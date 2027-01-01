import { ModuleComplete } from '../activity/ModuleComplete';
import { approvedCurriculum } from '../../../../content/approvedCurriculum';
import { playCue } from '../../../../application/audio/effects';
import { matchingBoards } from '../../../../content/characterActivities/matching';
import { MatchingChallenge } from './MatchingChallenge';
import React, { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { curriculumService } from '../../../../application/services/curriculumService';
import { nextInstructionAfter } from '../../../../application/characterActivities/curriculum';
import { getAssessmentSet, questionPlacements, type TopicCheckpoint } from '../../../../content/characterActivities/checkpoints';
import { characterActivityService as service } from '../../../../application/services/characterActivityService';
import type { SetAttempt } from '../../../../application/characterActivities/assessment';
import { LearnerAppShell } from '../LearnerAppShell';
import { PendingScreen } from '../../ui/PendingIndicator';
import { AppButton } from '../../ui/AppButton';
import { QuestionScreen } from './QuestionScreen';
import { SetResultStage } from './AssessmentResults';
import { AssessmentHeader } from './AssessmentSlide';
import { useCharacterCopy } from './copy';
import { useLocalization } from '../../../localization/LocalizationProvider';

/** Reuses the existing question controller and completion stage for one topic sequence. */
export function CharacterActivityHub({ checkpoint }: { checkpoint: TopicCheckpoint }) {
  const router = useRouter(), copy = useCharacterCopy(), { language } = useLocalization();
  const [attempt, setAttempt] = useState<SetAttempt | null>(null);
  const [finished, setFinished] = useState<{ nextId?: string }>();
  const module = approvedCurriculum.find(m => m.id === checkpoint.moduleId)!;
  const openTopic = (topicId: string) => router.replace({ pathname: '/learner/activities/[topicId]', params: { topicId } });

  const [busy, setBusy] = useState(true), [error, setError] = useState(false);
  const title = checkpoint.title[language === 'tl' ? 'tl' : 'en'];
  const back = () => router.replace({ pathname: '/learner/lessons', params: { moduleId: checkpoint.moduleId, assessmentId: checkpoint.id } });
  const continueLesson = async () => {
    if (busy) return;
    setBusy(true); setError(false);
    try {
      const next = nextInstructionAfter(checkpoint.topicId, await curriculumService.getCurriculumModules());
      if (module.topics.at(-1)?.id === checkpoint.topicId) setFinished({ nextId: next?.id });
      else if (next) { playCue('next'); openTopic(next.id); }
      else back();
    } catch { setError(true); }
    finally { setBusy(false); }
  };
  const open = useCallback(async (repeat = false) => {
    setBusy(true); setError(false);
    try {
      let saved = await service.begin(checkpoint.id, repeat);
      if (['choice', 'writing'].includes(saved.responses[saved.cursor]?.answer.kind ?? '')) saved = await service.advance(saved);
      setAttempt(saved);
    } catch { setError(true); }
    finally { setBusy(false); }
  }, [checkpoint.id]);
  useFocusEffect(useCallback(() => { void open(); }, [open]));
  if (finished) return <ModuleComplete title={module.title} count={module.topics.length} onTopics={back}
    onNext={finished.nextId ? () => openTopic(finished.nextId!) : undefined} />;
  if (!attempt && !error) return <PendingScreen label={copy.loading} />;
  const total = checkpoint.questions.length;
  const cursor = Math.min(attempt?.cursor ?? 0, total - 1);
  const question = checkpoint.questions[cursor];
  const interaction = questionPlacements.find(p => p.questionId === question.id)!.interaction;
  // Old submitted answers remain legacy. Resume remaining source questions as matching.
  const firstMatch = attempt?.responses.findIndex(r => r.answer.kind === 'matching-v2' || r.answer.kind === 'mascot-match-v3') ?? -1;
  const offset = firstMatch >= 0 ? firstMatch : attempt?.cursor ?? 0;
  const boards = matchingBoards(checkpoint.id, offset);
  const board = boards.find(b => b.start <= cursor && cursor < b.start + b.pairs.length) ?? boards.at(-1);
  const matching = question.type === 'multiple-choice' && !!board;
  const change = (saved: SetAttempt) => { setAttempt(saved); };
  return <LearnerAppShell activeRoute="/learner/lessons" backgroundColor="#FFFDF7" showBottomNavigation={false}
    header={<AssessmentHeader title={title} context={copy.names[interaction - 1]} position={cursor + 1} total={total} progressLabel={copy.setProgress} onBack={back} />} testID="character-activity-root">
    {attempt?.cursor === total ? null : attempt && matching ? <MatchingChallenge key={`${attempt.id}:${cursor}`} board={board} attempt={attempt} onChange={change} /> : attempt && question.type === 'handwriting' ? <QuestionScreen key={`${attempt.id}:${cursor}`} activity={getAssessmentSet(checkpoint.id).activity} question={question} attempt={{ ...attempt, cursor }}
      total={total} context={title} onChange={change} /> :
      <View style={{ padding: 24 }}><Text>{error ? copy.error : copy.loading}</Text>{error && <AppButton label={copy.retry} accessibilityLabel={copy.retry} onPress={() => void open()} />}</View>}
    {attempt?.cursor === total && <SetResultStage attempt={attempt} set={getAssessmentSet(checkpoint.id).set} onBack={back}
      busy={busy} error={error ? copy.error : undefined} onRepeat={() => void open(true)} onNext={() => void continueLesson()} />}
  </LearnerAppShell>;
}
