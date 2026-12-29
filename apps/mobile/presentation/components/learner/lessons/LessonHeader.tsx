import { useLayoutMetrics } from '../../../hooks/useLayoutMetrics';
import { openLearnerSettings } from '../settings/LearnerSettingsOverlay';
import React from 'react';
import { type LayoutChangeEvent, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { LearnerPageHeader } from '../LearnerPageHeader';
import { Colors, FontFamily, Radius } from '../../../../constants/theme';
import { useResponsiveLayout } from '../../../hooks/useResponsiveLayout';
import { Pressable, Text } from '../../../localization/components';
import { useLocalization } from '../../../localization/LocalizationProvider';

import { curriculumLevels } from '../../../../content/approvedCurriculum';

export type LessonLevel = typeof curriculumLevels[number]['id'];

type LessonHeaderProps = {
  onBack?: () => void;
  onLayout?: (event: LayoutChangeEvent) => void;
  onOpenSettings?: () => void;
  progressPercentage: number;
  level?: LessonLevel;
  onLevelChange?: (level: LessonLevel) => void;
  subtitle?: string;
  title?: string;
};

export function LessonHeader({
  onBack,
  onLayout,
  onOpenSettings,
  progressPercentage,
  level = 'characters',
  onLevelChange,
  subtitle = 'Learn the foundation before starting your adventures.',
  title = 'Baybayin Basics',
}: LessonHeaderProps) {
  const router = useRouter();
  const { chars } = useLayoutMetrics();
  const { width, isPhoneLandscape } = useResponsiveLayout();
  const { language } = useLocalization();
  const stacked = width < chars(78);
  const small = isPhoneLandscape && stacked;
  const selector = onLevelChange && (
    <View style={[styles.switch, stacked && styles.stacked]} testID="lesson-level">
      {curriculumLevels.map(({ id: value, en, tl }) => {
        const selected = level === value;
        const label = language === 'tl' ? tl : en;
        return (
          <Pressable key={value} accessibilityRole="button" accessibilityLabel={label}
            accessibilityState={{ selected, disabled: false }} testID={`level-${value}`}
            hitSlop={{ top: 6, bottom: 6 }}
            onPress={() => onLevelChange(value)}
            style={({ pressed }) => [styles.option, isPhoneLandscape && styles.short,
              small && styles.small, selected && styles.active, pressed && styles.pressed]}>
            <Text numberOfLines={1} style={[styles.label, isPhoneLandscape && styles.shortLabel,
              selected && styles.activeLabel]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
  const handleBack = onBack ?? (() => router.dismissTo('/learner/home'));

  return (
    <LearnerPageHeader
      onBack={handleBack}
      onLayout={onLayout}
      onOpenSettings={onOpenSettings ?? (() => openLearnerSettings())}
      progressPercentage={level === 'characters' ? progressPercentage : undefined}
      action={!stacked && selector}
      belowRow={stacked && selector}
      subtitle={small && selector ? undefined : subtitle}
      testID="lesson-header"
      title={small && selector ? 'Lessons' : title}
    />
  );
}

const styles = StyleSheet.create({
  switch: { flexDirection: 'row', flexShrink: 0, padding: 2, gap: 2, borderWidth: 1,
    borderRadius: Radius.full, borderColor: Colors.border, backgroundColor: Colors.surface },
  stacked: { alignSelf: 'center', maxWidth: '100%', marginVertical: 2 },
  option: { flexShrink: 1, minHeight: 38, justifyContent: 'center', alignItems: 'center', borderRadius: Radius.full, paddingHorizontal: 10 },
  short: { minHeight: 30, paddingHorizontal: 8 },
  small: { paddingHorizontal: 4 },
  active: { backgroundColor: '#B9470D' },
  pressed: { opacity: 0.8 },
  label: { color: Colors.textSecondary, fontFamily: FontFamily.rounded, fontSize: 16, fontWeight: '700' },
  shortLabel: { fontSize: 13 },
  activeLabel: { color: Colors.surface },
});
