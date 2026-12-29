import { canPractice } from '../../../../application/wordRecognition/gates';
import { useLocalization } from '../../../localization/LocalizationProvider';
import { localLearnerService } from '../../../../application/services/localLearnerService';
import { readWallet } from '../../../../application/rewards/wallet';
import { openLearnerSettings } from '../settings/LearnerSettingsOverlay';
import React, { useCallback, useRef, useState } from 'react';
import { Text } from 'react-native';
import { AppButton } from '../../ui/AppButton';
import { openPilot, type Pilot } from '../../../../application/wordLevel/progress';
import { practiceModes } from '../../../../application/wordRecognition/practiceModes';
import { wordModules, notebookModule } from '../wordLevel/wordModules';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import { LessonMap } from './LessonMap';
import { LessonHeader, type LessonLevel } from './LessonHeader';
import { createApprovedModules, getLessonProgress, type LessonItem } from './lessonData';
import { activityResumeService } from '../../../../application/services/activityResumeService';
import { curriculumService } from '../../../../application/services/curriculumService';
import { characterActivityService } from '../../../../application/services/characterActivityService';
import type { SetAttempt } from '../../../../application/characterActivities/assessment';
import { ModuleAssessments } from '../characterActivities/ModuleAssessments';

export function LessonScreen() {
  const { moduleId, section } = useLocalSearchParams<{ moduleId?: string; section?: string }>();
  const router = useRouter();
  const { language } = useLocalization();
  const level: LessonLevel = section === 'syllables' || section === 'words' ? section : 'characters';
  const setLevel = (next: LessonLevel) => router.setParams({ section: next, moduleId: undefined });
  const [attempts, setAttempts] = useState<SetAttempt[]>([]);
  const [lastTopics, setLastTopics] = useState<Record<string, string | null>>({});
  const [pilot, setPilot] = useState<Pilot | null>();
  const request = useRef(0);
  const loadPilot = useCallback(() => {
    const id = ++request.current;
    setPilot(undefined);
    openPilot().then(value => {
      if (request.current === id) setPilot(value);
    }).catch(() => {
      if (request.current === id) setPilot(null);
    });
  }, []);
  const [lessons, setLessons] = useState<readonly LessonItem[]>(createApprovedModules);

  useFocusEffect(useCallback(() => {
    let isMounted = true;
    setLessons(createApprovedModules());
    setAttempts([]);
    async function hydrateLessonsFromDatabase() {
      try {
        const modules = await curriculumService.getCurriculumModules();
        if (isMounted && modules && modules.length > 0) {
          setLessons(modules);
          const saved = await characterActivityService.list();
          if (isMounted) setAttempts(saved);
          const bookmarks = await Promise.all(modules.map(async module => [module.id, await activityResumeService.lastOpened(module.id)] as const));
          if (isMounted) setLastTopics(Object.fromEntries(bookmarks));
          const learner=await localLearnerService.getActiveLearner();
          if(learner) {
            const wallet=await readWallet(learner.profile_id);
            if(isMounted) setLessons(modules.map(m=>({...m,topics:m.topics.map(t=>({...t,bestStars:wallet.best[t.id]}))})));
          }
        }
      } catch (err) {
        if (__DEV__) {
          console.warn('[LessonScreen] Failed to hydrate lessons from database:', err);
        }
      }
    }
    hydrateLessonsFromDatabase();
    return () => {
      isMounted = false;
    };
  }, []));

  const available = canPractice(lessons);
  const selected = available ? level : 'characters';
  const isPractice = selected !== 'characters';
  useFocusEffect(useCallback(() => {
    if (!isPractice) return;
    loadPilot();
    return () => { request.current++; };
  }, [isPractice, loadPilot]));

  const tl = language === 'tl';
  const modules = selected === 'characters' ? lessons
    : pilot ? wordModules(selected, pilot.runs, language) : [];
  // The notebook remains available independently of the scored reading checks.
  const displayed = selected === 'words' && pilot !== undefined ? [...modules, notebookModule(modules.length + 1, language)] : modules;
  const progress = getLessonProgress(modules);
  const lockedWords = selected === 'words' && modules[0]?.status === 'locked';
  const subtitle = lockedWords
    ? (tl ? 'Tapusin ang Pagsasanay sa Pantig para magbukas.' : 'Finish Syllable practice to unlock words.')
    : tl
      ? `${progress.completedTopicsCount} sa ${progress.totalTopicsCount} paksa ang natapos`
      : `${progress.completedTopicsCount} of ${progress.totalTopicsCount} topics completed`;
  const title = selected === 'syllables' ? (tl ? 'Antas ng Pantig' : 'Syllable Level')
    : selected === 'words' ? (tl ? 'Antas ng Salita' : 'Word Level') : undefined;

  function openTopic(id: string) {
    if (selected === 'characters') {
      router.push({ pathname: '/learner/activities/[topicId]', params: { topicId: id } });
      return;
    }
    const mode = practiceModes.find(value => id === 'practice-' + value);
    if (mode) router.push({ pathname: '/learner/word-practice', params: { mode } });
    else router.push({ pathname: '/learner/word-level', params: { topic: id } });
  }

  function handleContinueLesson(lesson: LessonItem) {
    if (lesson.status === 'locked') return;
    const unlocked = lesson.topics.filter(item => item.status !== 'locked' && item.contentAvailable);
    const topic = unlocked.find(item => item.id === lastTopics[lesson.id])
      ?? unlocked.find(item => item.status === 'in_progress')
      ?? unlocked.find(item => !item.completed) ?? unlocked[0];
    if (topic) openTopic(topic.id);
  }

  const notice = isPractice && !pilot && (pilot === undefined
    ? <Text>{tl ? 'Sandali…' : 'Loading…'}</Text>
    : <AppButton label={tl ? 'Hindi mabuksan ang pagsasanay. Subukan ulit.' : 'Practice unavailable. Tap to retry.'}
        accessibilityLabel={tl ? 'Subukan ulit' : 'Retry'} onPress={loadPilot} />);
  return (
    <LessonMap
      journeyKey={selected}
      activeRoute="/learner/lessons"
      testID="learner-lessons-root"
      header={<LessonHeader
        onBack={() => router.dismissTo('/learner/home')}
        onOpenSettings={() => openLearnerSettings()}
        progressPercentage={modules.length ? progress.percentage : undefined}
        level={selected}
        title={title}
        onLevelChange={available ? setLevel : undefined}
        subtitle={available && modules.length ? subtitle : isPractice ? '' : undefined}
      />}
      notice={notice}
      lessons={displayed}
      moduleId={moduleId}
      renderAssessments={isPractice ? undefined : id => <ModuleAssessments topicId={id} modules={lessons} attempts={attempts} />}
      onTopicPress={openTopic}
      onContinueLesson={handleContinueLesson}
    />
  );
}
