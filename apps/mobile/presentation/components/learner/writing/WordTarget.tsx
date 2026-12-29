import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { FontFamily } from '../../../../constants/theme';

type Props = {
  title: string;
  label: string;
  disabled: boolean;
  compact: boolean;
  maxWidth: number;
  onPress?: () => void;
};

export function WordTarget({ title, label, disabled, compact, maxWidth, onPress }: Props) {
  const paddingHorizontal = maxWidth < 170 ? 10 : 20;
  const available = maxWidth - paddingHorizontal * 2;
  const fontSize = Math.max(
    13,
    Math.min(
      onPress ? (compact ? 34 : 40) : 22,
      Math.floor(available / (title.length * (onPress ? 0.8 : 0.58)))
    )
  );

  if (!onPress) {
    return (
      <Text accessibilityRole="header" style={[local.word, { maxWidth, fontSize }]}>
        {title}
      </Text>
    );
  }

  return (
    <Pressable
      testID="word-target"
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityValue={{ text: title }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        local.badge,
        { maxWidth, paddingHorizontal, minHeight: compact ? 48 : 56 },
        pressed && { backgroundColor: '#FFDE78' },
      ]}
    >
      <Text numberOfLines={1} style={[local.word, { fontSize }]}>
        {title}
      </Text>
    </Pressable>
  );
}

const local = StyleSheet.create({
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFEA9F',
    borderRadius: 16,
  },
  word: {
    fontFamily: FontFamily.rounded,
    fontWeight: '900',
    letterSpacing: 0.6,
    color: '#78370F',
    textAlign: 'center',
  },
});
