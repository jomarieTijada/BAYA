import React from 'react';
import { Pressable, StyleSheet, Text, type ViewStyle } from 'react-native';
import { Colors, FontFamily, Radius } from '../../../../constants/theme';
import { AppIcon, type AppIconName } from '../../ui/AppIcon';

export type Copy = (english: string, filipino: string) => string;

type ToolProps = {
  label: string;
  icon?: AppIconName;
  selected?: boolean;
  disabled?: boolean;
  hideText?: boolean;
  onPress: () => void;
  style?: ViewStyle;
  testID?: string;
};
export function Tool({ label, icon, selected, disabled, hideText, onPress, style, testID }: ToolProps) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tool,
        hideText && { paddingHorizontal: 0 },
        selected && styles.active,
        style,
        disabled && styles.disabled,
        pressed && { opacity: 0.75 },
      ]}
    >
      {icon && <AppIcon name={icon} size={19} color={selected ? 'accent' : 'secondaryText'} />}
      {!hideText && (
        <Text numberOfLines={2} style={[styles.caption, selected && { color: '#9D3B08' }]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}
export const styles = StyleSheet.create({
  tool: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 11,
    paddingVertical: 3,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    backgroundColor: '#FFF9EF',
  },
  active: { borderColor: '#FFBB7D', backgroundColor: '#FFF0E0' },
  disabled: { opacity: 0.55 },
  caption: {
    fontFamily: FontFamily.rounded,
    fontSize: 15,
    fontWeight: '700',
    color: Colors.primary,
    textAlign: 'center',
    flexShrink: 1,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heading: {
    fontFamily: FontFamily.rounded,
    fontSize: 23,
    fontWeight: '800',
    color: Colors.primary,
    flexShrink: 1,
  },
  body: { fontFamily: FontFamily.body, fontSize: 16, color: Colors.textSecondary, flexShrink: 1 },
  panel: {
    backgroundColor: Colors.surface,
    borderColor: '#E9E0D4',
    borderWidth: 1,
    borderRadius: 24,
    padding: 18,
    boxShadow: '0 5px 16px rgba(89,61,26,0.06)',
    minWidth: 0,
    minHeight: 0,
  },
});
