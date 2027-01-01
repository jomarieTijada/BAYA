import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { useReducedMotionPreference } from '../../hooks/useReducedMotionPreference';

const colors = ['#FC7323', '#FFB300', '#21B990', '#528DF6', '#F55886', '#A46CE8'];
const steps = Array.from({ length: 17 }, (_, i) => i / 16);

export function CompletionConfetti() {
  const reduced = useReducedMotionPreference();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [done, setDone] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;
  const ready = size.width > 0 && size.height > 0;

  useEffect(() => {
    if (reduced || !ready || done) return;
    const burst = Animated.timing(progress, {
      toValue: 1, duration: 1850, easing: Easing.linear,
      useNativeDriver: Platform.OS !== 'web', isInteraction: false,
    });
    burst.start(({ finished }) => { if (finished) setDone(true); });
    return () => burst.stop();
  }, [ready, reduced, done, progress]);

  if (reduced || done) return null;
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}
      onLayout={({ nativeEvent: { layout } }) => setSize(layout)}>
      {ready && Array.from({ length: 36 }, (_, i) => {
        const side = i % 2 ? 1 : -1;
        const delay = (i % 5) * 0.032;
        const reach = size.width * (0.07 + ((i * 13) % 31) / 75);
        const rise = size.height * (0.46 + ((i * 7) % 17) / 45);
        const inputRange = steps.map(t => delay + t * (1 - delay));
        const dot = i % 3 === 0;
        return <Animated.View key={i} style={{
          position: 'absolute', top: '84%', left: side === 1 ? '0%' : '98%',
          width: dot ? 8 : 6, height: dot ? 8 : 13, borderRadius: dot ? 4 : 2,
          backgroundColor: colors[(i + Math.floor(i / 6)) % colors.length],
          opacity: progress.interpolate({ inputRange: [delay, delay + 0.05, 0.63, 0.96], outputRange: [0, 0.95, 0.85, 0], extrapolate: 'clamp' }),
          transform: [
            { translateX: progress.interpolate({ inputRange, outputRange: steps.map(t => side * reach * (1 - (1 - t) ** 2)) }) },
            { translateY: progress.interpolate({ inputRange, outputRange: steps.map(t => -4 * rise * t * (1 - t) + size.height * 0.24 * t * t) }) },
            { rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${side * (420 + i * 13)}deg`] }) },
          ],
        }} />;
      })}
    </View>
  );
}
