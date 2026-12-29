import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Platform, StyleSheet, View } from 'react-native';
import { AccessibilityView } from '../../localization/components';
import { Colors } from '../../../constants/theme';
import { useReducedMotionPreference } from '../../hooks/useReducedMotionPreference';

export const pendingDelayMs = 180;

// Mount only while work is pending. A fast operation never paints a loader.
// The parent keeps its content and dimensions throughout the wait.
export function PendingIndicator({
  backgroundColor = 'transparent',
  color = Colors.accent,
  radius = 0,
}: {
  backgroundColor?: string;
  color?: string;
  radius?: number;
}) {
  const reduced = useReducedMotionPreference();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), pendingDelayMs);
    return () => clearTimeout(timer);
  }, []);

  const [opacity] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduced || !visible) return;
    const animation = Animated.timing(opacity, {
      toValue: 1,
      duration: 130,
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [opacity, reduced, visible]);

  if (!visible) return null;
  return (
    <Animated.View
      testID="pending-indicator"
      pointerEvents="none"
      aria-hidden
      style={[
        StyleSheet.absoluteFill,
        styles.center,
        { backgroundColor, borderRadius: radius, opacity: reduced ? 1 : opacity },
      ]}
    >
      {reduced ? (
        <View style={styles.dots}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={[styles.dot, { backgroundColor: color }]} />
          ))}
        </View>
      ) : (
        <ActivityIndicator color={color} size="small" />
      )}
    </Animated.View>
  );
}

export function PendingScreen({ label }: { label: string }) {
  return (
    <AccessibilityView
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityState={{ busy: true }}
      style={styles.screen}
    >
      <PendingIndicator />
    </AccessibilityView>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', gap: 3 },
  dot: { width: 4, height: 4, borderRadius: 2 },
  screen: { flex: 1, backgroundColor: '#FFFDF7' },
});
