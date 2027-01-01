import React, { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { findCheckpoint, topicCheckpoints } from '../../../../content/characterActivities/checkpoints';
import { curriculumService } from '../../../../application/services/curriculumService';
import { localLearnerService } from '../../../../application/services/localLearnerService';
import { characterActivityService } from '../../../../application/services/characterActivityService';
import { ActivityStart } from '../activity/ActivityStart';
import { TopicLayout } from '../activity/TopicLayout';
import { checkpointEligibility } from '../../../../application/characterActivities/curriculum';
import { CharacterActivityHub } from './CharacterActivityHub';
import { useCharacterCopy } from './copy';
import { useLocalization } from '../../../localization/LocalizationProvider';
import { PendingScreen } from '../../ui/PendingIndicator';
import { AppButton } from '../../ui/AppButton';

export function AssessmentRoute() {
  const params = useLocalSearchParams<{ checkpointId?: string; activityId?: string; activity?: string; fromLesson?: string }>();
  const fromLesson = params.fromLesson === '1';
  const id = params.checkpointId;
  const activity = findCheckpoint(id ?? '');
  const legacy = params.activityId ?? params.activity;
  const legacyOwner = topicCheckpoints.find(c => c.questions.some(q => q.id.startsWith(`${legacy}-`)));
  const [access, setAccess] = useState<{
    id: string; profileId: string; eligible: boolean; missing: string[]; status: 'start' | 'resume' | 'review';
  } | null>(null);
  const [started, setStarted] = useState<string>();
  const [error, setError] = useState(false);
  const router = useRouter(), copy = useCharacterCopy(), { language, text } = useLocalization();
  useFocusEffect(useCallback(() => {
    let active = true;
    setAccess(null); setError(false);
    if (activity) void (async () => {
      try {
        const profile = await localLearnerService.getActiveLearner();
        const modules = await curriculumService.getCurriculumModules();
        const eligibility = checkpointEligibility(activity.id, modules);
        const missing = eligibility.missingTopicIds.map(id => text(modules.flatMap(m => m.topics).find(t => t.id === id)?.title ?? id));
        const eligible = !!profile && eligibility.eligible;
        const saved = eligible && fromLesson
          ? (await characterActivityService.list()).filter(a => a.setId === activity.id && a.profileId === profile.profile_id)
          : [];
        const status = !saved.length ? 'start' : saved.some(a => a.cursor < activity.questions.length) ? 'resume' : 'review';
        if (active) setAccess({ id: activity.id, profileId: profile?.profile_id ?? '', eligible, missing, status });
      } catch { if (active) setError(true); }
    })();
    return () => { active = false; };
  }, [activity, fromLesson, text]));
  if (!activity) return <Redirect href={{ pathname: '/learner/lessons', params: legacyOwner ? { moduleId: legacyOwner.moduleId } : {} }} />;
  if (!error && access?.id !== activity.id) return <PendingScreen label={copy.loading} />;
  if (access?.id === activity.id && access.eligible) {
    const key = `${access.profileId}:${activity.id}`;
    // The player opens or resumes an attempt as soon as it mounts.
    if (!fromLesson || started === key) return <CharacterActivityHub key={key} checkpoint={activity} />;
    const tl = language === 'tl';
    const quiz = activity.questions[0].type !== 'handwriting';
    const back = () => router.replace({ pathname: '/learner/activities/[topicId]', params: { topicId: activity.topicId, lessonPage: 'last' } });
    const description = access.status === 'review'
      ? (tl ? 'Tingnan ang resulta mo o subukan muli.' : 'Review your results or try again.')
      : quiz ? (tl ? 'Itugma ang bawat tunog o pantig sa tamang simbolo ng Baybayin.' : 'Match each sound or syllable to its Baybayin character.')
      : (tl ? 'Isulat sa Baybayin ang bawat tunog na may salungguhit.' : 'Write each underlined sound in Baybayin.');
    return (
      <TopicLayout title={copy.level} subtitle={activity.title[language]} onBack={back}>
        <ActivityStart quiz={quiz} title={activity.title[language]} count={activity.questions.length}
          description={description} status={access.status} onStart={() => setStarted(key)} onBack={back} />
      </TopicLayout>
    );
  }
  return <View style={{ flex: 1, padding: 24, gap: 16, backgroundColor: '#FFFDF7', justifyContent: 'center' }}>
    <Text accessibilityRole="header">{activity.title[language === 'tl' ? 'tl' : 'en']}</Text>
    <Text accessibilityLiveRegion="polite">{error || !access ? copy.error : `${language === 'tl' ? 'Naka-lock — tapusin: ' : 'Locked — complete: '}${access.missing.join(', ')}`}</Text>
    <AppButton label={copy.back} accessibilityLabel={copy.back} onPress={() => router.replace({ pathname: '/learner/lessons', params: { moduleId: activity.moduleId } })} />
  </View>;
}
