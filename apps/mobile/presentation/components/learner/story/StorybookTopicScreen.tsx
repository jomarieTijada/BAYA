import { previewLessons } from '../../../../constants/lessonPolicy';
import { ModuleComplete } from '../activity/ModuleComplete';
import { playCue } from '../../../../application/audio/effects';
import { openLearnerSettings } from '../settings/LearnerSettingsOverlay';
import { useActivityResume } from '../../../resume/ActivityResumeBoundary';
import { useLocalizedAlert } from '../../../localization/useLocalizedAlert';
import { Text } from '../../../localization/components';
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { useResponsiveLayout } from '../../../hooks/useResponsiveLayout';
import { approvedCurriculum } from '../../../../content/approvedCurriculum';
import { getApprovedStorybookActivity } from '../../../../content/approvedStorybook';
import type { TopicActivityData } from '../../../../content/types';
import { activityContentService } from '../../../../application/services/activityContentService';
import { localLearnerService } from '../../../../application/services/localLearnerService';
import { LearnerAppShell } from '../LearnerAppShell';
import { LearnerPageHeader } from '../LearnerPageHeader';
import { ActivityHeader } from '../activity/ActivityHeader';
import { VideoPlayer } from '../../media/VideoPlayer';
import { BAYBAYIN_VIDEO_START_SECONDS } from '../../../../content/baybayinIntroduction';
import { StoryPage } from './StoryPage';
import { StoryNavigation } from './StoryNavigation';
import { LessonVideoIntroduction } from './LessonVideoIntroduction';

/** Renders every approved topic section inside one shared storybook shell. */
export function StorybookTopicScreen({ topicId, initialPage = 'introduction' }: { topicId: string; initialPage?: 'introduction' | 'content' }) {
  const resume = useActivityResume();
  if (initialPage !== 'content' && resume?.initial.draft.kind === 'story') initialPage = resume.initial.draft.page;
  return <StorybookTopicSession key={`${topicId}:${initialPage}`} topicId={topicId} initialPage={initialPage} />;
}

function StorybookTopicSession({ topicId, initialPage }: { topicId: string; initialPage: 'introduction' | 'content' }) {
  const resume = useActivityResume();
  const localizedAlert = useLocalizedAlert();
  const router = useRouter();
  const { isCompactHeight, isPhone, isPhoneLandscape, isTablet } = useResponsiveLayout();
  const compact = isPhone || isTablet || isCompactHeight;
  const [loaded, setLoaded] = useState<TopicActivityData | null>(null);
  const [isAdvancing, setIsAdvancing] = useState(false);
  const [finished, setFinished] = useState(false);
  const [videoTopic, setVideoTopic] = useState<string | null>((() => {
    if (initialPage === 'content') {
      return topicId;
    } else {
      return null;
    }
  })());
  const advancing = useRef(false);
  const data = getApprovedStorybookActivity(topicId) ?? ((() => {
    if (loaded?.id === topicId) {
      return loaded;
    } else {
      return null;
    }
  })());
  const module = approvedCurriculum.find((item) => item.topics.some((topic) => topic.id === topicId));
  const index = module?.topics.findIndex((topic) => topic.id === topicId) ?? -1;
  const hasIntroduction = Boolean(data?.video.introduction && data.video.isAvailable && data.video.source);
  const showIntroduction = hasIntroduction && videoTopic !== topicId;
  const updateResume = resume?.update;
  useEffect(() => { updateResume?.({ kind: 'story', page: showIntroduction ? 'introduction' : 'content' }, true); }, [showIntroduction, updateResume]);

  useEffect(() => {
    // Approved story content is already available synchronously. Avoid starting
    // a database read on every topic change while the transition is running.
    if (getApprovedStorybookActivity(topicId)) return;

    let active = true;
    activityContentService.getByTopicId(topicId).then((value) => { if (active) setLoaded(value); });
    return () => { active = false; };
  }, [topicId]);

  const backToTopics = () => router.dismissTo('/learner/lessons');
  const openTopic = (id: string) => {
    router.setParams({ topicId: id, lessonPage: 'content' });
  };
  const completeAndNext = async () => {
    if (advancing.current || !module) return;
    if (previewLessons) return backToTopics();
    advancing.current = true;
    setIsAdvancing(true);
    let target;
    if (index < module.topics.length - 1) {
      target = module.topics[index + 1].id;
    } else {
      target = '/learner/lessons';
    }
    try {
      if (__DEV__) console.info('[BAYA Progress] request topicId=%s source=story_next target=%s', topicId, target);
      if (resume) await localLearnerService.completeTopic(topicId, undefined, resume.initial.profileId);
      else await localLearnerService.completeTopic(topicId);
      if (resume && !resume.isActive()) return;
      if (__DEV__) console.info('[BAYA Progress] navigate topicId=%s target=%s', topicId, target);
      if (index < module.topics.length - 1) {
        playCue('next');
        openTopic(module.topics[index + 1].id);
      } else setFinished(true);
    } catch (error) {
      if (__DEV__) console.warn('[BAYA Progress] request topicId=%s status=failed', topicId, { error, stack: (() => {
        if (error instanceof Error) {
          return error.stack;
        } else {
          return undefined;
        }
      })() });
      localizedAlert('Could not save progress', 'Please try again.');
    } finally {
      advancing.current = false;
      setIsAdvancing(false);
    }
  };

  if (finished && module) {
    const next = approvedCurriculum[approvedCurriculum.indexOf(module) + 1]?.topics[0];
    return <ModuleComplete title={module.title} count={module.topics.length} onTopics={backToTopics}
      onNext={next && (() => router.replace({ pathname: '/learner/activities/[topicId]', params: { topicId: next.id } }))} />;
  }
  const step = data?.steps[0] ?? null;
  let content;
  if (step && ['story', 'slide', 'concept'].includes(step.type) && step.content && 'content' in step.content) {
    content = step.content;
  } else {
    content = null;
  }
  if (!module || !data || !content) {
    return (
      <LearnerAppShell
        showBottomNavigation={false}
        activeRoute="/learner/lessons"
        backgroundColor="#FFFDF7"
        header={(
          <LearnerPageHeader
            onBack={backToTopics}
            onOpenSettings={() => openLearnerSettings()}
            testID="topic-unavailable-header"
            title="Aralin"
          />
        )}
        testID="storybook-topic-screen"
      >
        <View style={styles.unavailable}>
          <Text testID="story-unavailable">Hindi available ang araling ito.</Text>
        </View>
      </LearnerAppShell>
    );
  }

  return (
    <LearnerAppShell
      showBottomNavigation={false}
      activeRoute="/learner/lessons"
      backgroundColor="#FFFDF7"
      footer={(
        <StoryNavigation
          docked
          position={{ current: index + 1, total: module.topics.length }}
          disabled={isAdvancing}
          onPrevious={!showIntroduction && hasIntroduction ? () => setVideoTopic(null)
            : index > 0 ? () => openTopic(module.topics[index - 1].id) : backToTopics}
          previousAccessibilityLabel={!showIntroduction && hasIntroduction ? 'Bumalik sa panimula'
            : index === 0 ? 'Bumalik sa mga paksa' : undefined}
          onNext={showIntroduction ? () => setVideoTopic(topicId) : completeAndNext}
          nextLabel={showIntroduction ? 'Panoorin ang Video' : undefined}
          isLast={index === module.topics.length - 1}
        />
      )}
      header={(
        <ActivityHeader
          currentStep={index + 1}
          onBack={backToTopics}
          onOpenSettings={() => openLearnerSettings()}
          subtitle={data.title}
          title={module.title}
          totalSteps={module.topics.length}
        />
      )}
      testID="storybook-topic-screen"
    >
      {(() => {
        if (showIntroduction && data.video.introduction) {
          return (
        <LessonVideoIntroduction introduction={data.video.introduction} compact={compact} landscapeCompact={isPhoneLandscape} />
      );
        } else {
          return <StoryPage
        content={content}
        headerTitle={data.title}
        compact={compact}
        landscapeCompact={isPhoneLandscape}
        visual={(() => {
          if (data.video.isAvailable && data.video.source) {
            return (
          <VideoPlayer
            compact={compact}
            isLandscapeCompact={isPhoneLandscape}
            source={data.video.source}
            startAtSeconds={(() => {
              if (data.id === 'topic-1-1') {
                return BAYBAYIN_VIDEO_START_SECONDS;
              } else {
                return 0;
              }
            })()}
            title={data.video.title}
            testID="topic-intro-video-player"
          />
        );
          } else {
            return undefined;
          }
        })()}
      />;
        }
      })()}
    </LearnerAppShell>
  );
}

const styles = StyleSheet.create({
  unavailable: { alignItems: 'center', flex: 1, justifyContent: 'center', padding: 24 },
});
