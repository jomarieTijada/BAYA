import { clamp, useContentWidth, useLayoutMetrics } from '../../../hooks/useLayoutMetrics';
import { GavinoGlyph } from '../../ui/GavinoGlyph';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Colors, FontFamily, Radius } from '../../../../constants/theme';
import { baybayinAssets } from '../../../../content/baybayinAssets';
import { useLocalization } from '../../../localization/LocalizationProvider';
import { Pressable } from '../../../localization/components';
import { practiceLabels, practiceModes, type PracticeMode } from '../../../../application/wordRecognition/practiceModes';
import { AppIcon } from '../../ui/AppIcon';

const details = {
  guided: { color: '#35763A', paper: '#EAF6E6', en: 'Write one character in each box.', tl: 'Isulat ang bawat simbolo sa sariling kahon.' },
  freehand: { color: '#B9470D', paper: '#FFF0DE', en: 'Write the given word in one space.', tl: 'Isulat nang buo ang ibinigay na salita.' },
  open: { color: '#285FA5', paper: '#E8F2FF', en: 'Choose your own word and see what BAYA reads.', tl: 'Pumili ng salita at tingnan ang basa ng BAYA.' },
};

function Sample({ mode, size }: { mode: PracticeMode; size: number }) {
  const { color, paper } = details[mode];
  const frame = { borderColor: color, height: size, borderRadius: size / 5 };
  const glyph = (id: 'ba' | 'ta') => (
    <GavinoGlyph source={baybayinAssets[id]} style={{ width: size * 0.76, height: size * 0.76 }} />
  );
  return (
    <View aria-hidden style={[styles.sample, { backgroundColor: paper, height: size * 1.55 }]}>
      {mode === 'guided' && (['ba', 'ta'] as const).map(id => (
        <View key={id} style={[styles.box, frame, { width: size }]}>{glyph(id)}</View>
      ))}
      {mode === 'freehand' && (
        <View style={[styles.box, frame, { width: size * 2.15 }]}>{glyph('ba')}{glyph('ta')}</View>
      )}
      {mode === 'open' && (
        <Svg width={size * 2.15} height={size} viewBox="0 0 100 48">
          <Path d="M4 32 Q25 2 22 21 T35 27 Q47 13 45 27 T62 29" stroke={color} strokeWidth={3.5} fill="none" strokeLinecap="round" />
          <Path d="M65 29 L68 20 L86 2 Q88 0 90 2 L94 6 Q96 8 94 10 L76 28 L65 31 Z" fill="white" stroke={color} strokeWidth={2.5} strokeLinejoin="round" />
          <Path d="M69 20 L76 27 M83 6 L91 14 M5 43 H95" fill="none" stroke={color} strokeWidth={2.5} strokeLinecap="round" />
        </Svg>
      )}
    </View>
  );
}

export function WordPracticeCards({ onChoose }: { onChoose: (mode: PracticeMode) => void }) {
  const { language } = useLocalization();
  const { width, height, inset, chars, compact } = useLayoutMetrics();
  const [available, measure] = useContentWidth(width - 2 * inset);
  const stacked = available / practiceModes.length < chars(23);
  const size = Math.round(clamp(Math.min(height * 0.14, available / (stacked ? 5 : 14)), 34, 72));
  return (
    <View onLayout={measure} style={[styles.row, stacked && styles.stacked, compact && styles.tight]} testID="word-practice-cards">
      {practiceModes.map(mode => {
        const label = practiceLabels[language][mode];
        return (
          <Pressable key={mode} testID={`practice-${mode}`} accessibilityRole="button"
            accessibilityLabel={label} accessibilityHint={details[mode][language]}
            onPress={() => onChoose(mode)}
            style={({ pressed }) => [styles.card, !stacked && styles.column,
              compact && styles.compact, pressed && styles.pressed]}>
            <Sample mode={mode} size={size} />
            <View style={styles.titleRow}>
              <Text style={[styles.title, compact && styles.smallTitle]}>{label}</Text>
              <AppIcon name="arrowRight" size={compact ? 18 : 24} color="accent" />
            </View>
            <Text style={[styles.description, compact && styles.smallText]}>{details[mode][language]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 18, width: '100%' },
  stacked: { flexDirection: 'column' },
  tight: { gap: 10 },
  card: { backgroundColor: Colors.surface, borderRadius: Radius.lg, borderWidth: 1.5,
    borderColor: Colors.border, padding: 16, gap: 10 },
  column: { flex: 1, minWidth: 0 },
  compact: { padding: 9, gap: 6, borderRadius: 16 },
  pressed: { borderColor: Colors.accent, backgroundColor: Colors.roleSecondaryHover },
  sample: { flexDirection: 'row', borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center', gap: 6 },
  box: { backgroundColor: Colors.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  title: { flex: 1, color: Colors.textPrimary, fontFamily: FontFamily.rounded, fontWeight: '800', fontSize: 21 },
  smallTitle: { fontSize: 15 },
  description: { color: Colors.textSecondary, fontFamily: FontFamily.body, fontSize: 16, lineHeight: 22 },
  smallText: { fontSize: 13, lineHeight: 17 },
});
