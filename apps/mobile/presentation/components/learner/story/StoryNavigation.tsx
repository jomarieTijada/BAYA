import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors } from '../../../../constants/theme';
import { useLayoutMetrics } from '../../../hooks/useLayoutMetrics';
import { useLocalization } from '../../../localization/LocalizationProvider';
import { AppButton } from '../../ui/AppButton';

export function StoryNavigation({
  onPrevious,
  onNext,
  isLast,
  previousAccessibilityLabel,
  previousLabel = 'Back',
  nextAccessibilityLabel,
  nextLabel,
  nextDisabled = false,
  disabled = false,
  docked = false,
}: {
  onPrevious?: () => void;
  onNext: () => void;
  isLast: boolean;
  previousAccessibilityLabel?: string;
  previousLabel?: string;
  nextAccessibilityLabel?: string;
  nextLabel?: string;
  nextDisabled?: boolean;
  disabled?: boolean;
  docked?: boolean;
}) {

  const { short } = useLayoutMetrics();
  const { language } = useLocalization();
  const forward = nextLabel ?? (isLast ? (language === 'tl' ? 'Tapusin' : 'Finish') : 'Next');
  const buttonStyle = docked ? [styles.action, short && styles.shortAction] : styles.button;
  return (
    <View
      pointerEvents="box-none"
      style={docked ? [styles.docked, short && styles.shortDock] : styles.navigation}
      testID="story-navigation"
    >
      <AppButton
        accessibilityLabel={previousAccessibilityLabel ?? 'Bumalik sa nakaraang paksa'}
        compact
        disabled={disabled || !onPrevious}
        fullWidth={false}
        label={docked ? previousLabel : ''}
        icon="chevronLeft"
        iconPosition="leading"
        tone={docked ? 'muted' : 'outlinePrimary'}
        borderless={docked}
        onPress={() => onPrevious?.()}
        pill
        style={buttonStyle}
      />
      <AppButton
        accessibilityLabel={nextAccessibilityLabel ?? nextLabel ?? (isLast ? forward : 'Susunod na paksa')}
        compact
        disabled={disabled || nextDisabled}
        busy={disabled}
        fullWidth={false}
        label={docked ? forward : ''}
        icon={isLast ? "check" : "chevronRight"}
        onPress={onNext}
        pill
        style={buttonStyle}
      />
    </View>
  );
}
const styles = StyleSheet.create({
  docked: {
    alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', gap: 8,
    paddingHorizontal: 18, paddingVertical: 10,
    backgroundColor: Colors.surface,
  },
  shortDock: { paddingHorizontal: 10, paddingVertical: 4 },
  action: { minHeight: 48, flexShrink: 1, paddingHorizontal: 18, borderWidth: 2 },
  shortAction: { minHeight: 44, paddingHorizontal: 14 },
  navigation: { position: 'absolute', left: 5, right: 5, top: '50%', marginTop: -20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', zIndex: 6 },
  button: { width: 38, height: 40, minHeight: 40, paddingHorizontal: 0, borderWidth: 1 },
});
