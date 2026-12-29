import { useLayoutMetrics } from '../../../hooks/useLayoutMetrics';
import { Text } from '../../../localization/components';
import React, { type PropsWithChildren } from 'react';
import { type StyleProp, StyleSheet, Pressable, View, type ViewStyle } from 'react-native';

import { Colors, FontFamily, Radius } from '../../../../constants/theme';

type DashboardCardTone = 'goal' | 'adventure' | 'achievement';

type DashboardCardProps = PropsWithChildren<{
  onPress?: () => void;
  accessibilityLabel?: string;
  compact?: boolean;
  label: string;
  style?: StyleProp<ViewStyle>;
  tone: DashboardCardTone;
}>;

export function DashboardCard({ onPress, accessibilityLabel, children, compact = false, label, style, tone }: DashboardCardProps) {
  const { inset, gap, control } = useLayoutMetrics();
  const Container = onPress ? Pressable : View;
  return (
    <Container onPress={onPress} accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={accessibilityLabel}
      style={[
        styles.card,
        styles[`${tone}Card`],
        compact && styles.cardCompact,
        style,
        { minHeight: control * 2 + gap * 2, gap, paddingHorizontal: inset, paddingVertical: gap },
      ]}
      testID={`dashboard-card-${tone}`}
    >
      <View
        style={[
          styles.label,
          styles[`${tone}Label`],
          compact && styles.labelCompact,
        ]}
      >
        <Text style={[styles.labelText, compact && styles.labelTextCompact]}>{label}</Text>
      </View>
      <View style={styles.body}>
        {children}
      </View>
    </Container>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
    borderRadius: Radius.xl,
    borderWidth: 2,
    justifyContent: 'space-between',
    minWidth: 0,
    overflow: 'visible',
    position: 'relative',
  },
  cardCompact: {
    borderRadius: 16,
    borderWidth: 2,
  },
  body: {
    alignItems: 'center',
    flexGrow: 1,
    justifyContent: 'center',
    width: '100%',
  },
  goalCard: {
    backgroundColor: Colors.goalSurface,
    borderColor: Colors.goal,
  },
  adventureCard: {
    backgroundColor: Colors.adventureSurface,
    borderColor: Colors.adventure,
  },
  achievementCard: {
    backgroundColor: Colors.achievementSurface,
    borderColor: Colors.achievement,
  },
  label: {
    alignItems: 'center',
    borderRadius: Radius.full,
    justifyContent: 'center',
    maxWidth: '100%',
    paddingHorizontal: 10,
    paddingVertical: 7,

  },
  labelCompact: {
    minHeight: 20,
    minWidth: 0,
    paddingHorizontal: 6,
    paddingVertical: 1,

  },
  goalLabel: {
    backgroundColor: Colors.goal,
  },
  adventureLabel: {
    backgroundColor: Colors.adventure,
  },
  achievementLabel: {
    backgroundColor: Colors.achievement,
  },
  labelText: {
    color: Colors.surface,
    fontFamily: FontFamily.rounded,
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 1.1,
    textAlign: 'center',
  },
  labelTextCompact: {
    fontSize: 11,
    includeFontPadding: false,
    letterSpacing: 0.15,
    lineHeight: 14,
  },
});
