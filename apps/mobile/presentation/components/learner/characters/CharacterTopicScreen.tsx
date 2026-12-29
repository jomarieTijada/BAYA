import { exploreCharacter } from '../../../../application/achievements/service';
import { openLearnerSettings } from '../settings/LearnerSettingsOverlay';
import { useActivityResume } from '../../../resume/ActivityResumeBoundary';
import { useLocalizedAlert } from '../../../localization/useLocalizedAlert';
import React, { useEffect, useRef, useState } from 'react';

import { useRouter } from 'expo-router';

import { topicCheckpoints } from '../../../../content/characterActivities/checkpoints';
import { approvedCurriculum } from '../../../../content/approvedCurriculum';
import { getBaybayinCharacterTopic } from '../../../../content/baybayinCharactersData';
import { localLearnerService } from '../../../../application/services/localLearnerService';
import { LearnerAppShell } from '../LearnerAppShell';
import { ActivityHeader } from '../activity/ActivityHeader';
import { StoryNavigation } from '../story/StoryNavigation';
import { modifierLesson } from '../../../../content/modifierLessons';
import { useResponsiveLayout } from '../../../hooks/useResponsiveLayout';
import { ModifierIntroduction } from './ModifierIntroduction';
import { CharacterViewer } from './CharacterViewer';

export function CharacterTopicScreen({ topicId }: { topicId: string }) {
  const module = approvedCurriculum.find(m => m.topics.some(t => t.id === topicId))!;
  const intro = modifierLesson(topicId);
  const { width, isPhonePortrait } = useResponsiveLayout();
  const docked = module.id === 'module-kudlit' && (width < 500 || isPhonePortrait);
  const stepCounts = module.topics.map(t => modifierLesson(t.id)?.pages.length ?? getBaybayinCharacterTopic(t.id)?.characters.length ?? 0);
  const totalSteps = stepCounts.reduce((n, count) => n + count, 0);
  const resume = useActivityResume();
  const localizedAlert = useLocalizedAlert();
  const router = useRouter();
  const [isAdvancing, setIsAdvancing] = useState(false);
  const advancing = useRef(false);
  const [selection, setSelection] = useState({ topicId, index: resume?.initial.draft.kind === 'characters' ? resume.initial.draft.index : 0 });
  const topic = getBaybayinCharacterTopic(topicId);
  const index = module.topics.findIndex(item => item.id === topicId);
  const selectedIndex = selection.topicId === topicId ? selection.index : 0;
  const updateResume = resume?.update;
  useEffect(() => { updateResume?.({ kind: 'characters', index: selectedIndex }, true); }, [selectedIndex, updateResume]);
  const isLastStep = selectedIndex === stepCounts[index] - 1;
  const checkpoint = topicCheckpoints.find(c => c.topicId === topicId);
  const isLastTopic = index === module.topics.length - 1;
  const backToLessons = () => router.dismissTo('/learner/lessons');
  const openTopic = (id: string) => {
    setSelection({ topicId: id, index: 0 });
    router.setParams({ topicId: id });
  };

  const selectStep = (stepIndex: number) => {
    setSelection({ topicId, index: stepIndex });
    const id = topic?.characters[stepIndex]?.id;
    if (id) void localLearnerService.getActiveLearner()
      .then(p => p && exploreCharacter(topicId, id, p.profile_id))
      .catch(error => console.warn('[BAYA achievements] Exploration could not be saved.', error));
  };

  const previous = () => {
    if (selectedIndex > 0) selectStep(selectedIndex - 1);
    else if (index > 0) openTopic(module.topics[index - 1].id);
  };

  const completeAndNext = async () => {
    if (advancing.current || (!topic && !intro)) return;
    if (!isLastStep) {
      selectStep(selectedIndex + 1);
      return;
    }
    advancing.current = true;
    setIsAdvancing(true);
    const target = checkpoint?.id ?? module.topics[index + 1]?.id ?? '/learner/lessons';
    try {
      if (__DEV__) console.info('[BAYA Progress] request topicId=%s source=character_next target=%s', topicId, target);
      if (resume) await localLearnerService.completeTopic(topicId, undefined, resume.initial.profileId);
      else await localLearnerService.completeTopic(topicId);
      if (resume && !resume.isActive()) return;
      if (__DEV__) console.info('[BAYA Progress] navigate topicId=%s target=%s', topicId, target);
      if (checkpoint) router.push({ pathname: '/learner/character-activities', params: { checkpointId: checkpoint.id } });
      else if (!isLastTopic) openTopic(module.topics[index + 1].id);
      else backToLessons();
    } catch (error) {
      if (__DEV__) console.warn('[BAYA Progress] request topicId=%s status=failed', topicId, { error });
      localizedAlert('Could not save progress', 'Please try again.');
    } finally {
      advancing.current = false;
      setIsAdvancing(false);
    }
  };

  if (!topic && !intro) return null;
  return (
    <LearnerAppShell
      activeRoute="/learner/lessons"
      backgroundColor="#FFFDF7"
      showBottomNavigation={false}
      header={<ActivityHeader
        currentStep={stepCounts.slice(0, index).reduce((total, count) => total + count, 0) + selectedIndex + 1}
        totalSteps={totalSteps} onBack={backToLessons} onOpenSettings={() => openLearnerSettings()}
        subtitle={module.topics[index].title} title={module.title}
      />}
      floatingFooter={!docked}
      footer={<StoryNavigation
        docked={docked} disabled={isAdvancing}
        onPrevious={selectedIndex > 0 || index > 0 ? previous : undefined}
        onNext={completeAndNext} isLast={!checkpoint && isLastTopic && isLastStep}
        previousAccessibilityLabel={selectedIndex === 0 ? 'Bumalik sa nakaraang paksa'
          : intro ? 'Nakaraang hakbang' : 'Bumalik sa nakaraang simbolo'}
        nextAccessibilityLabel={!isLastStep ? (intro ? 'Next' : 'Susunod na simbolo')
          : checkpoint ? 'Next' : isLastTopic ? 'Bumalik sa mga paksa' : 'Susunod na paksa'}
      />}
      testID={`character-topic-screen-${topicId}`}
    >
      {intro && <ModifierIntroduction key={selectedIndex} page={intro.pages[selectedIndex]} />}
      {topic && <CharacterViewer topicId={topic.id} characters={topic.characters} selectedIndex={selectedIndex} onSelectCharacter={selectStep} />}
    </LearnerAppShell>
  );
}

export function Topic2_1Screen() { return <CharacterTopicScreen topicId="topic-2-1" />; }
export function Topic2_2Screen() { return <CharacterTopicScreen topicId="topic-2-2" />; }
