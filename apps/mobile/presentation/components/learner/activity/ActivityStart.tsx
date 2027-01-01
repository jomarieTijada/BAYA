import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Colors, FontFamily } from '../../../../constants/theme';
import { useResponsiveLayout } from '../../../hooks/useResponsiveLayout';
import { useLocalization } from '../../../localization/LocalizationProvider';
import { LessonVideoIntroduction } from '../story/LessonVideoIntroduction';
import { StoryNavigation } from '../story/StoryNavigation';

import { AppIcon } from '../../ui/AppIcon';

type Props = {
  quiz: boolean;
  title: string;
  description: string;
  count: number;
  visual?: React.ReactNode;
  status?: 'start' | 'resume' | 'review';
  busy?: boolean;
  onBack: () => void;
  onStart: () => void;
};

export function ActivityStart({ quiz, title, description, count, visual, status = 'start', busy, onBack, onStart }: Props) {
  const { language } = useLocalization();
  const tl = language === 'tl';
  const { isPhone, isTablet, isCompactHeight, isPhoneLandscape } = useResponsiveLayout();
  const kind = quiz ? (tl ? 'Pagsusulit' : 'Quiz') : (tl ? 'Gawain' : 'Activity');
  const unit = quiz ? (tl ? 'tanong' : 'questions') : (tl ? 'pagsasanay' : 'tasks');
  const action = status === 'review' ? (tl ? 'Tingnan ang resulta' : 'Review results')
    : status === 'resume' ? (tl ? 'Ipagpatuloy' : 'Resume') : (tl ? 'Simulan' : 'Start');
  const label = status === 'review' ? action : tl ? `${action} ang ${kind.toLowerCase()}` : `${action} ${kind.toLowerCase()}`;
  return (
    <View style={{ flex: 1 }} testID="activity-start">
      <LessonVideoIntroduction introduction={{ title, body: description }} visual={visual}
        compact={isPhone || isTablet || isCompactHeight} landscapeCompact={isPhoneLandscape}
        badge={<View style={styles.badge}>
          <AppIcon name={quiz ? 'checkboxChecked' : 'pencil'} size={16} />
          <Text style={styles.kind}>{kind} · {count} {unit}</Text>
        </View>} />
      <StoryNavigation docked disabled={busy} isLast={false} onPrevious={onBack}
        previousAccessibilityLabel="Nakaraang hakbang" nextLabel={label} onNext={onStart} />
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, backgroundColor: '#FFF1D4',
    borderRadius: 18, paddingHorizontal: 12, paddingVertical: 6,
  },
  kind: { color: Colors.textPrimary, fontFamily: FontFamily.rounded, fontSize: 14, fontWeight: '700' },
});
