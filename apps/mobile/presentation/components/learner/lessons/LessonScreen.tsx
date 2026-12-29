import { canPractice } from '../../../../application/wordRecognition/gates';
import { useLocalization } from '../../../localization/LocalizationProvider';
import {localLearnerService} from '../../../../application/services/localLearnerService';
import {readWallet} from '../../../../application/rewards/wallet';
import { openLearnerSettings } from '../settings/LearnerSettingsOverlay';
import React, { useCallback, useState } from 'react';
import {
  StyleSheet,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import { LearnerScreenContainer } from '../LearnerScreenContainer';
import { LearnerAppShell } from '../LearnerAppShell';
import { LessonHeader, type LessonLevel } from './LessonHeader';
import { WordPracticeCards } from './WordPracticeCards';
import { WordLevelMap } from '../wordLevel/WordLevelMap';
import { LessonJourney } from './LessonJourney';
import { createApprovedModules, getLessonProgress, type LessonItem } from './lessonData';
import { activityResumeService } from '../../../../application/services/activityResumeService';
import { curriculumService } from '../../../../application/services/curriculumService';
import { characterActivityService } from '../../../../application/services/characterActivityService';
import type { SetAttempt } from '../../../../application/characterActivities/assessment';
import { ModuleAssessments } from '../characterActivities/ModuleAssessments';

/**
 * BAYA Learner Lessons Screen — Baybayin Basics Learning Journey Map.
 * Recreates the progression map from Basics.png with high fidelity,
 * full responsiveness, and accessibility.
 */
export function LessonScreen() {
  const { moduleId, section } = useLocalSearchParams<{ moduleId?: string; section?: string }>();
  const router = useRouter();
  const { language } = useLocalization();
  const [level, setLevel] = useState<LessonLevel>(section === 'syllables' || section === 'words' ? section : 'characters');
  const [attempts, setAttempts] = useState<SetAttempt[]>([]);
  const [lastTopics, setLastTopics] = useState<Record<string, string | null>>({});
  const [availableHeight, setAvailableHeight] = useState(0);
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

  const progress = getLessonProgress(lessons);
  const available = canPractice(lessons);
  const showWords = available && level === 'words';
  const pilot = available && level !== 'characters';
  const subtitle = pilot
    ? (language === 'tl' ? 'Pagsulat · Walang puntos' : 'Handwriting · Unscored')
    : (language === 'tl'
      ? `${progress.completedTopicsCount} sa ${progress.totalTopicsCount} paksa ang natapos`
      : `${progress.completedTopicsCount} of ${progress.totalTopicsCount} topics completed`);

  const handleContinueLesson = (lesson: LessonItem) => {
    if (lesson.status === 'locked') return;
    const topic = lesson.topics.find(item => item.id === lastTopics[lesson.id] && item.status !== 'locked' && item.contentAvailable)
      ?? lesson.topics.find((item) => !item.completed && item.status !== 'locked' && item.contentAvailable)
      ?? lesson.topics.find((item) => item.status !== 'locked' && item.contentAvailable);
    if (topic) router.push({ pathname: '/learner/activities/[topicId]', params: { topicId: topic.id } });
  };

  const handleBack = () => {
    router.dismissTo('/learner/home');
  };

  const handleOpenSettings = () => {
    openLearnerSettings();
  };

  return (
    <LearnerAppShell
      activeRoute="/learner/lessons"
      header={(
        <LessonHeader
          onBack={handleBack}
          onOpenSettings={handleOpenSettings}
          progressPercentage={progress.percentage}
          level={pilot ? level : 'characters'}
          title={pilot ? (language === 'tl' ? 'Antas ng Salita' : 'Word Level') : undefined}
          onLevelChange={available ? setLevel : undefined}
          subtitle={available ? subtitle : undefined}
        />
      )}
      testID="learner-lessons-root"
    >
      {/* Friendly Organic Background Shapes */}
      <View
        accessibilityElementsHidden
        aria-hidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        style={styles.backgroundCanvas}
      >
        <View style={styles.organicBlob1} />
        <View style={styles.organicBlob2} />
        <View style={styles.organicBlob3} />
      </View>

      <LearnerScreenContainer key={pilot ? level : 'characters'} alignTop testID="lesson-scroll" onViewportHeightChange={setAvailableHeight}>
        {pilot ? (
          <>
            <WordLevelMap words={showWords} />
            {showWords && <WordPracticeCards onChoose={mode => router.push({ pathname: '/learner/word-practice', params: { mode } })} />}
          </>
        ) : (
          <LessonJourney
            lessons={lessons}
            renderAssessments={id => <ModuleAssessments topicId={id} modules={lessons} attempts={attempts} />}
            moduleId={moduleId}
            availableHeight={availableHeight}
            onTopicPress={topicId => router.push({ pathname: '/learner/activities/[topicId]', params: { topicId } })}
            onContinueLesson={handleContinueLesson}
          />
        )}
      </LearnerScreenContainer>

    </LearnerAppShell>
  );
}

const styles = StyleSheet.create({
  backgroundCanvas: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
  },
  organicBlob1: {
    backgroundColor: '#EAF4E7',
    borderRadius: 9999,
    height: 480,
    left: -120,
    opacity: 0.85,
    position: 'absolute',
    top: -100,
    width: 520,
  },
  organicBlob2: {
    backgroundColor: '#EDF6EB',
    borderRadius: 9999,
    height: 560,
    opacity: 0.9,
    position: 'absolute',
    right: -160,
    top: 60,
    width: 620,
  },
  organicBlob3: {
    backgroundColor: '#F3F9F1',
    borderRadius: 9999,
    bottom: -180,
    height: 420,
    left: '25%',
    opacity: 0.7,
    position: 'absolute',
    width: 580,
  },
});
