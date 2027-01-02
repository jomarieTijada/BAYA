import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors } from '../../../../constants/theme';
import { Pressable } from '../../../localization/components';
import { AppIcon } from '../../ui/AppIcon';

export function CharacterNavigation({ index, locked, canAdvance, hasPreviousTopic, onPrevious, onNext }: {
  index: number; locked: boolean; canAdvance: boolean;
  hasPreviousTopic: boolean;
  onPrevious: () => void; onNext: () => void;
}) {
  function arrow(previous: boolean) {
    const disabled = locked || (previous ? index === 0 && !hasPreviousTopic : !canAdvance);
    return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
      accessibilityLabel={previous ? (index === 0 && hasPreviousTopic ? 'Bumalik sa nakaraang paksa' : 'Previous character') : 'Susunod na simbolo'}
      onPress={previous ? onPrevious : onNext}
      style={({ pressed }) => [styles.arrow, disabled && styles.disabled, pressed && styles.pressed]}>
      <AppIcon name={previous ? 'chevronLeft' : 'chevronRight'} size={22} color="primaryText" />
    </Pressable>;
  }
  return <View style={styles.row} testID="character-navigation">
    {arrow(true)}
    {arrow(false)}
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', flexShrink: 0, gap: 10 },
  arrow: { height: 40, width: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.avatarSurface, borderRadius: 20, borderWidth: 1, borderColor: Colors.border },
  disabled: { opacity: 0.38 },
  pressed: { backgroundColor: Colors.roleSecondaryHover },
});
