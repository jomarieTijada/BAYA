import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { LearnerAppShell } from '../LearnerAppShell';
import { LearnerScreenContainer } from '../LearnerScreenContainer';
import { LessonJourney } from './LessonJourney';
import type { LearnerNavRoute } from '../home/LearnerBottomNav';

type Props = Omit<React.ComponentProps<typeof LessonJourney>, 'availableHeight'> & {
  header: React.ReactNode;
  journeyKey?: string;
  activeRoute?: LearnerNavRoute;
  notice?: React.ReactNode;
  testID?: string;
};

export function LessonMap({ journeyKey, header, activeRoute, notice, testID, ...journey }: Props) {
  const [availableHeight, setAvailableHeight] = useState(0);
  return (
    <LearnerAppShell activeRoute={activeRoute} header={header} testID={testID}>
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

      <LearnerScreenContainer key={journeyKey} alignTop testID="lesson-scroll" onViewportHeightChange={setAvailableHeight}>
        {notice}
        {!!journey.lessons.length && <LessonJourney {...journey} availableHeight={availableHeight} />}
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
