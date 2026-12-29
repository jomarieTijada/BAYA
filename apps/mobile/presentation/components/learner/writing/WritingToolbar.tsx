import { Pressable } from '../../../localization/components';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors, Radius } from '../../../../constants/theme';
import { AppIcon } from '../../ui/AppIcon';

export function TracingHintButton({ onTracingHint, hintActive, hintDisabled, dense, largeTouch }: {
  onTracingHint: () => void;
  hintActive?: boolean;
  hintDisabled?: boolean;
  dense?: boolean;
  largeTouch?: boolean;
}) {
  return <Pressable accessibilityLabel="Show tracing hint" accessibilityState={{ selected: hintActive, disabled: hintDisabled }} disabled={hintDisabled} accessibilityRole="button" onPress={onTracingHint} style={[styles.button, dense && styles.denseButton, largeTouch && styles.touch, hintActive && styles.selected]}>
      <AppIcon name="help" color="accent" size={18} />
    </Pressable>;
}

export function WritingToolbar({ onClear, onUndo, hint, onTracingHint, canEdit, dense = false, largeTouch = false, hintActive, hintDisabled }: { largeTouch?: boolean; hintActive?: boolean; hintDisabled?: boolean; hint?: React.ReactNode; onTracingHint?: () => void; onClear: () => void; onUndo: () => void; canEdit: boolean; dense?: boolean }) {
  return <View style={styles.row}>
    {hint}
    {onTracingHint && <TracingHintButton onTracingHint={onTracingHint} hintActive={hintActive} hintDisabled={hintDisabled} dense={dense} largeTouch={largeTouch} />}
    <Pressable accessibilityLabel="Bawiin ang huling guhit" accessibilityRole="button" accessibilityState={{ disabled: !canEdit }} disabled={!canEdit} hitSlop={6} onPress={onUndo} style={[styles.button, dense && styles.denseButton, largeTouch && styles.touch, !canEdit && styles.disabled]} testID="writing-undo-button">
      <AppIcon name="undo" color="secondaryText" size={(() => {
        if (dense) {
          return 16;
        } else {
          return 18;
        }
      })()} />
    </Pressable>
    <Pressable accessibilityLabel="Burahin ang lahat ng guhit" accessibilityRole="button" accessibilityState={{ disabled: !canEdit }} disabled={!canEdit} hitSlop={6} onPress={onClear} style={[styles.button, dense && styles.denseButton, largeTouch && styles.touch, !canEdit && styles.disabled]} testID="writing-clear-button">
      <AppIcon name="trash" color="accent" size={(() => {
        if (dense) {
          return 16;
        } else {
          return 18;
        }
      })()} />
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, justifyContent: 'flex-end' },
  button: { flexDirection: 'row', gap: 6, paddingHorizontal: 6, alignItems: 'center', backgroundColor: '#FFF9EF', borderColor: Colors.border, borderRadius: Radius.md, borderWidth: 1, minHeight: 30, justifyContent: 'center', minWidth: 30 },
  touch: { width: 44, height: 44 },
  selected: { backgroundColor: '#FFE7CA', borderColor: Colors.rolePrimary },
  denseButton: { paddingHorizontal: 6 },
  disabled: { opacity: 0.5 },
});
