import { useLayoutMetrics } from '../../../hooks/useLayoutMetrics';
import { learnerAvatar, type Avatar } from '../../../../application/profile/profileService';
import {metalName,tierProgress} from '../../../../content/achievements/tiers';
import {readWallet,type Wallet} from '../../../../application/rewards/wallet';
import { useWorkspaceStatus } from '../../../cloud/workspaceStatus';
import { activeMembership } from '../../../../application/cloud/workspaceStatus';
import { subscribeAchievements, reconcileAchievements } from '../../../../application/achievements/service';
import { useLocalization } from '../../../localization/LocalizationProvider';
import { openLearnerSettings } from '../settings/LearnerSettingsOverlay';
import { activityResumeService } from '../../../../application/services/activityResumeService';
import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';

import { LearnerAppShell } from '../LearnerAppShell';
import { WorkspaceApproval } from '../WorkspaceApproval';
import { ContinueLessonHero } from './ContinueLessonHero';
import { DashboardCards } from './DashboardCards';
import { LearnerHeader } from './LearnerHeader';
import { learnerHomeDemo } from './learnerHomeDemo';
import type { LearnerHomeViewModel } from './learnerHomeDemo';
import { buildLearnerHomeModel } from './learnerHomeModel';
import { curriculumService } from '../../../../application/services/curriculumService';
import { localLearnerService } from '../../../../application/services/localLearnerService';

export function LearnerHomeScreen() {
  const router = useRouter();
  const { language } = useLocalization();
  const { status } = useWorkspaceStatus();
  const memberships = status?.memberships;
  const mode = memberships?.ok
    ? memberships.data.some(activeMembership) ? 'Workspace Learner' : 'Independent Learner'
    : '';
  const [avatar, setAvatar] = useState<Avatar>('personFilled');
  const [wallet,setWallet]=useState<Wallet|null>(null);
  const [loadedHome, setData] = useState<LearnerHomeViewModel>();
  const data = loadedHome ?? learnerHomeDemo;
  const [laidOut, setLaidOut] = useState(false);
  const { inset, gap } = useLayoutMetrics();

  useFocusEffect(useCallback(() => {
    let active = true;
    async function hydrate() {
      try {
        const [profile, modules, completedToday] = await Promise.all([
          localLearnerService.getActiveLearner(),
          curriculumService.getCurriculumModules(),
          localLearnerService.getTodayCompletedTopicCount(),
        ]);
        const model = buildLearnerHomeModel(profile, modules, completedToday);
        if (profile) {
          const icon = await learnerAvatar(profile.profile_id);
          if (active) setAvatar(icon);
          const achievements = await reconcileAchievements(profile.profile_id);
          const currentWallet=await readWallet(profile.profile_id).catch(() => null);
          if(active)setWallet(currentWallet);
          const recent = achievements.filter(a => a.unlockedAt).sort((a, b) => b.unlockedAt!.localeCompare(a.unlockedAt!) || b.definition.sortOrder - a.definition.sortOrder)[0];
          const tier = recent && tierProgress(recent)?.earned;
          model.recentAchievement = recent ? { title: recent.definition.title[language], description: tier ? `${metalName(tier.metal,language==='tl')} · ${recent.current}/${recent.target} ${tier.unit[language]}` : recent.definition.description[language], iconKey: recent.definition.iconKey } : null;
        }
        const checkpoint = profile ? await activityResumeService.read(profile.profile_id).catch(() => null) : null;
        const savedModule = modules.find(m => m.topics.some(t => t.id === checkpoint?.topicId));
        const savedTopic = savedModule?.topics.find(t => t.id === checkpoint?.topicId);
        if (savedModule && savedTopic && !savedTopic.completed) model.currentLesson = {
          ...model.currentLesson, moduleId: savedModule.id, topicId: savedTopic.id, course: savedModule.title, title: savedTopic.title,
          currentStep: savedModule.topics.indexOf(savedTopic) + 1, totalSteps: savedModule.topics.length, status: 'in_progress',
          steps: savedModule.topics.map((t, i) => ({ id: i + 1, status: t.completed ? 'completed' : t.id === savedTopic.id ? 'current' : 'upcoming' })),
        };
        if (active) setData(model);
      } catch (error) {
        if (__DEV__) console.warn('[LearnerHomeScreen] Could not read local learner data', error);
      }
    }
    let pending = Promise.resolve();
    const refresh = () => { pending = pending.then(() => active ? hydrate() : undefined); };
    refresh();
    const unsubscribe = subscribeAchievements(refresh);
    return () => { active = false; unsubscribe(); };
  }, [language]));

  return (
    <LearnerAppShell
      activeRoute="/learner/home"
      header={(
        <LearnerHeader
          avatar={avatar} learner={{ ...data.learner, mode }} wallet={wallet}
          onOpenSettings={() => openLearnerSettings()}
        />
      )}
      testID="learner-home-root"
    >
      <ScrollView
        bounces={false}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: inset, paddingVertical: gap },
        ]}
        showsVerticalScrollIndicator={false}
        style={styles.scrollView}
        testID="learner-home-scroll"
      >
        <View
          style={[
            styles.content,
            { gap },
          ]}
          testID="learner-home-content"
          onLayout={({ nativeEvent: { layout } }) => setLaidOut(layout.width > 0 && layout.height > 0)}
        >
          <ContinueLessonHero
            lesson={data.currentLesson}
            onContinue={() => {
              if (data.currentLesson.topicId) {
                return router.push({ pathname: '/learner/activities/[topicId]', params: { topicId: data.currentLesson.topicId } });
              } else {
                return router.dismissTo('/learner/lessons');
              }
            }}
          />
          <DashboardCards
            adventure={data.adventure}
            dailyGoal={data.dailyGoal}
            onStartAdventure={() => router.push('/learner/adventure')}
            onGoToLessons={() => router.dismissTo('/learner/lessons')}
            onViewRewards={() => router.dismissTo('/learner/achievements')}
            recentAchievement={data.recentAchievement}
          />
        </View>
      </ScrollView>
      {loadedHome && laidOut && <WorkspaceApproval status={status} />}
    </LearnerAppShell>
  );
}

const styles = StyleSheet.create({
  scrollView: {
    alignSelf: 'stretch',
    flex: 1,
    minWidth: 0,
    width: '100%',
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  content: {
    flexShrink: 0,
    maxWidth: 1360,
    minWidth: 0,
    width: '100%',
  },

});
