import { CompletionConfetti } from '../../ui/CompletionConfetti';
import React, { useEffect } from 'react';
import { View } from 'react-native';
import { playCue } from '../../../../application/audio/effects';
import { useResponsiveLayout } from '../../../hooks/useResponsiveLayout';
import { useLocalization } from '../../../localization/LocalizationProvider';
import { AppButton } from '../../ui/AppButton';
import { LessonVideoIntroduction } from '../story/LessonVideoIntroduction';
import { StoryNavigation } from '../story/StoryNavigation';
import { TopicLayout } from './TopicLayout';

export function ModuleComplete({ title, count, onTopics, onNext }: {
  title: string; count: number; onTopics: () => void; onNext?: () => void;
}) {
  const { language } = useLocalization();
  const tl = language === 'tl';
  const { isPhone, isTablet, isCompactHeight, isPhoneLandscape } = useResponsiveLayout();
  useEffect(() => { playCue('module'); }, []);
  const footer = onNext ? (
    <StoryNavigation docked isLast={false} position={{ current: count, total: count }}
      previousLabel="Topics" previousAccessibilityLabel="Bumalik sa mga paksa" onPrevious={onTopics}
      nextLabel={tl ? 'Magpatuloy' : 'Continue'} onNext={() => { playCue('next'); onNext(); }} />
  ) : (
    <View style={{ alignItems: 'center', padding: 8 }}>
      <AppButton compact pill fullWidth={false} label="Topics" accessibilityLabel="Bumalik sa mga paksa" onPress={onTopics} />
    </View>
  );
  return (
    <TopicLayout title={title} subtitle={tl ? 'Tapos na ang lahat ng paksa' : 'All topics completed'}
      currentStep={count} totalSteps={count} onBack={onTopics} testID="module-complete" footer={footer}>
      <CompletionConfetti />
      <LessonVideoIntroduction compact={isPhone || isTablet || isCompactHeight} landscapeCompact={isPhoneLandscape}
        introduction={{
          title: tl ? 'Tapos na ang modyul!' : 'Module complete!',
          body: tl ? `Mahusay! Natapos mo ang lahat ng ${count} paksa.` : `Well done! You finished all ${count} topics.`,
        }} />
    </TopicLayout>
  );
}
