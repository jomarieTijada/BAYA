import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors, FontFamily } from '../../../../constants/theme';
import { Pressable, Text } from '../../../localization/components';
import { AppIcon } from '../../ui/AppIcon';

export function CharacterNavigation({ index, total, locked, canAdvance, hasPreviousTopic, onPrevious, onNext }: {
  index: number; total: number; locked: boolean; canAdvance: boolean;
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
    <Text verbatim numberOfLines={1} style={styles.position}>{index + 1} / {total}</Text>
    {arrow(false)}
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', flexShrink: 0 },
  position: { width: 56, textAlign: 'center', color: Colors.textPrimary, fontFamily: FontFamily.rounded, fontWeight: '800', fontSize: 14 },
  arrow: { height: 40, width: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.avatarSurface, borderRadius: 20, borderWidth: 1, borderColor: Colors.border },
  disabled: { opacity: 0.38 },
  pressed: { backgroundColor: Colors.roleSecondaryHover },
});
