import { useLayoutMetrics } from '../../hooks/useLayoutMetrics';
import { useKeyboardFocus } from '../../hooks/useKeyboardFocus';
import { Pressable, Text } from '../../localization/components';
import React, { useState } from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle, type TextStyle } from 'react-native';

import { Colors, FontFamily, Radius } from '../../../constants/theme';
import { PendingIndicator } from './PendingIndicator';
import { AppIcon, type AppIconName } from './AppIcon';

type AppButtonProps = {
  accessibilityLabel: string;
  compact?: boolean;
  disabled?: boolean;
  busy?: boolean;
  fullWidth?: boolean;
  icon?: AppIconName;
  iconPosition?: 'leading' | 'trailing';
  label: string;
  onPress: () => void;
  tone?: 'primary' | 'success' | 'achievement' | 'muted' | 'outlinePrimary';
  density?: 'regular' | 'mobile' | 'compact' | 'heroCompact' | 'landscapeCompact';
  pill?: boolean;
  borderless?: boolean;
  style?: StyleProp<ViewStyle>;
  labelStyle?: StyleProp<TextStyle>;
};

/** Shared primary action with consistent pointer, touch, focus, and disabled states. */
export function AppButton({
  accessibilityLabel,
  compact = false,
  density,
  disabled = false,
  busy = false,
  fullWidth = true,
  icon,
  iconPosition = 'trailing',
  label,
  onPress,
  pill = false,
  borderless = false,
  style,
  labelStyle,
  tone = 'primary',
}: AppButtonProps) {
  const { focused, onFocus, onBlur, onPressIn } = useKeyboardFocus();
  const [hovered, setHovered] = useState(false);
  const layout = useLayoutMetrics();
  const isHeroCompact = density === 'heroCompact' || (!density && layout.compact);
  const isLandscapeCompact = density === 'landscapeCompact';
  const isCompact = compact || density === 'compact' || isHeroCompact || isLandscapeCompact;

  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      hitSlop={8}
      onBlur={onBlur}
      onFocus={onFocus} onPressIn={onPressIn}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        styles[tone],
        fullWidth && styles.fullWidth,
        isCompact && styles.compactButton,
        isHeroCompact && styles.heroCompactButton,
        isHeroCompact && { minHeight: layout.control, paddingHorizontal: layout.inset + 4 },
        isLandscapeCompact && styles.landscapeCompactButton,
        pill && styles.pillButton,
        hovered && !disabled && styles[`${tone}Hovered`],
        pressed && !disabled && styles[`${tone}Pressed`],
        focused && ((() => {
          if (tone === 'outlinePrimary') {
            return styles.outlinePrimaryFocused;
          } else {
            return styles.focused;
          }
        })()),
        disabled && !busy && tone !== 'muted' && tone !== 'outlinePrimary' && styles.disabledSolid,
        disabled && !busy && styles.disabled,
        style,
        borderless && !focused && styles.borderless,
      ]}
    >
      <View style={styles.content}>
        {(() => {
          if (icon && iconPosition === 'leading') {
            return (
          <AppIcon
            name={icon}
            size={(() => {
              if (isLandscapeCompact) {
                return 12;
              } else {
                if (isHeroCompact) {
                  return 16;
                } else {
                  if (isCompact) {
                    return 'md';
                  } else {
                    return 'lg';
                  }
                }
              }
            })()}
            color={(() => {
              if (tone === 'muted') {
                return 'secondaryText';
              } else {
                if (tone === 'outlinePrimary') {
                  return 'accent';
                } else {
                  return 'onPrimary';
                }
              }
            })()}
          />
        );
          } else {
            return null;
          }
        })()}
        {!!label && <Text
          style={[
            styles.label,
            isCompact && styles.compactLabel,
            isHeroCompact && styles.heroCompactLabel,
            isHeroCompact && { fontSize: layout.body, lineHeight: layout.body + 4 },
            isLandscapeCompact && styles.landscapeCompactLabel,
            tone === 'muted' && styles.mutedLabel,
            tone === 'outlinePrimary' && styles.outlinePrimaryLabel,
            disabled && !busy && styles.disabledLabel,
            labelStyle,
          ]}
        >
          {label}
        </Text>}
        {(() => {
          if (icon && iconPosition === 'trailing') {
            return (
          <AppIcon
            name={icon}
            size={(() => {
              if (isLandscapeCompact) {
                return 12;
              } else {
                if (isHeroCompact) {
                  return 16;
                } else {
                  if (isCompact) {
                    return 'md';
                  } else {
                    return 'lg';
                  }
                }
              }
            })()}
            color={(() => {
              if (tone === 'muted') {
                return 'secondaryText';
              } else {
                if (tone === 'outlinePrimary') {
                  return 'accent';
                } else {
                  return 'onPrimary';
                }
              }
            })()}
          />
        );
          } else {
            return null;
          }
        })()}
      </View>
      {busy && (
        <PendingIndicator
          backgroundColor={styles[tone].backgroundColor}
          color={tone === 'outlinePrimary' || tone === 'muted' ? Colors.accent : Colors.surface}
          radius={isCompact || pill ? Radius.full : Radius.lg}
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    maxWidth: '100%',
    outlineWidth: 0,
    alignItems: 'center',
    borderRadius: Radius.lg,
    borderWidth: 3,
    justifyContent: 'center',
    minHeight: 64,
    paddingHorizontal: 24,
  },
  fullWidth: {
    width: '100%',
  },
  pillButton: {
    borderRadius: Radius.full,
  },
  compactButton: {
    borderRadius: Radius.full,
    minHeight: 48,
    paddingHorizontal: 22,
  },
  heroCompactButton: {
    borderRadius: Radius.full,
    borderWidth: 2,
    minHeight: 38,
    paddingHorizontal: 18,
    paddingVertical: 3,
  },
  landscapeCompactButton: {
    borderRadius: Radius.full,
    borderWidth: 1.5,
    minHeight: 32,
    paddingHorizontal: 8,
    paddingVertical: 1,
  },
  content: {
    maxWidth: '100%',
    minWidth: 0,
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
  },
  primary: {
    backgroundColor: Colors.rolePrimary,
    borderColor: Colors.rolePrimary,
  },
  primaryHovered: {
    backgroundColor: Colors.rolePrimaryHover,
    borderColor: Colors.rolePrimaryHover,
  },
  primaryPressed: {
    backgroundColor: Colors.rolePrimaryPressed,
    borderColor: Colors.rolePrimaryPressed,
    transform: [{ scale: 0.995 }],
  },
  success: {
    backgroundColor: Colors.goal,
    borderColor: Colors.goal,
  },
  successHovered: {
    backgroundColor: Colors.goalHover,
    borderColor: Colors.goalHover,
  },
  successPressed: {
    backgroundColor: Colors.goalPressed,
    borderColor: Colors.goalPressed,
    transform: [{ scale: 0.995 }],
  },
  achievement: {
    backgroundColor: Colors.achievement,
    borderColor: Colors.achievement,
  },
  achievementHovered: {
    backgroundColor: Colors.achievementHover,
    borderColor: Colors.achievementHover,
  },
  achievementPressed: {
    backgroundColor: Colors.achievementPressed,
    borderColor: Colors.achievementPressed,
    transform: [{ scale: 0.995 }],
  },
  borderless: { borderColor: 'transparent' },
  muted: {
    backgroundColor: Colors.adventureControl,
    borderColor: Colors.adventure,
  },
  mutedHovered: {
    backgroundColor: Colors.adventureControl,
    borderColor: Colors.adventure,
  },
  mutedPressed: {
    backgroundColor: Colors.adventureControl,
    borderColor: Colors.adventure,
  },
  outlinePrimary: {
    backgroundColor: Colors.surface,
    borderColor: Colors.rolePrimary,
  },
  outlinePrimaryHovered: {
    backgroundColor: '#FFF4E8',
    borderColor: Colors.rolePrimaryHover,
  },
  outlinePrimaryPressed: {
    backgroundColor: '#FFE8D9',
    borderColor: Colors.rolePrimaryPressed,
  },
  outlinePrimaryFocused: {
    borderColor: Colors.rolePrimaryPressed,
  },
  focused: {
    borderColor: Colors.focus,
  },
  disabled: {
    opacity: 0.72,
  },
  disabledSolid: {
    backgroundColor: Colors.disabled,
    borderColor: Colors.disabled,
  },
  label: {
    flexShrink: 1,
    color: Colors.surface,
    fontFamily: FontFamily.rounded,
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: 1.5,
    textAlign: 'center',
  },
  compactLabel: {
    fontSize: 15,
    letterSpacing: 0.8,
  },
  heroCompactLabel: {
    fontSize: 14,
    fontWeight: '900',
    includeFontPadding: false,
    letterSpacing: 0.6,
    lineHeight: 18,
  },
  landscapeCompactLabel: {
    fontSize: 10,
    includeFontPadding: false,
    letterSpacing: 0.4,
    lineHeight: 12,
  },
  disabledLabel: {
    opacity: 0.9,
  },
  mutedLabel: {
    color: Colors.textSecondary,
  },
  outlinePrimaryLabel: {
    color: Colors.rolePrimary,
  },
});
