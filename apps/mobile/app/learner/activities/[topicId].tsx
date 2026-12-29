import { modifierLesson } from '../../../content/modifierLessons';
import { getBaybayinCharacterTopic } from '../../../content/baybayinCharactersData';
import { getWritingTopic } from '../../../content/writingLessonData';
import React from 'react';
import { ActivityResumeBoundary } from '../../../presentation/resume/ActivityResumeBoundary';
import { useLocalSearchParams } from 'expo-router';
import { StorybookTopicScreen } from '../../../presentation/components/learner/story/StorybookTopicScreen';
import { CharacterTopicScreen } from '../../../presentation/components/learner/characters/CharacterTopicScreen';
import { WritingPracticeScreen } from '../../../presentation/components/learner/writing/WritingPracticeScreen';

function ActivityContent() {
  const { topicId, lessonPage } = useLocalSearchParams<{ topicId: string; lessonPage?: string }>();
  if (modifierLesson(topicId) || getBaybayinCharacterTopic(topicId)) return <CharacterTopicScreen topicId={topicId} />;
  const writing = getWritingTopic(topicId);
  if (writing) return <WritingPracticeScreen topicId={writing.id} />;
  return <StorybookTopicScreen topicId={topicId ?? ''} initialPage={(() => {
    if (lessonPage === 'content') {
      return 'content';
    } else {
      return 'introduction';
    }
  })()} />;
}

export default function TopicActivityRoute() {
  const { topicId, lessonPage } = useLocalSearchParams<{ topicId: string; lessonPage?: string }>();
  return <ActivityResumeBoundary initialPage={lessonPage} key={topicId} topicId={topicId ?? ""}><ActivityContent /></ActivityResumeBoundary>;
}
