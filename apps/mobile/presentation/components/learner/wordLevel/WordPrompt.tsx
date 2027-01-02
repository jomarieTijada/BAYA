import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { promptRecordings } from '../../../../application/wordLevel/items';
import { Colors, FontFamily } from '../../../../constants/theme';
import { vocabulary, type Target } from '../../../../content/wordLevel';
import { usePronunciation } from '../../../audio/usePronunciation';
import { useContentWidth } from '../../../hooks/useLayoutMetrics';
import { useLocalization } from '../../../localization/LocalizationProvider';
import { BayaMascot } from '../../branding/BayaMascot';
import { AppIcon } from '../../ui/AppIcon';
import { WordCue } from './WordCue';

export function WordPrompt({ target }: { target: Target }) {
  const { language } = useLocalization();
  const tl = language === 'tl';
  const [width, measure] = useContentWidth(280);
  const { pronounce, speaking, loading, available, error } = usePronunciation(promptRecordings(target));
  const fontSize = Math.max(18, Math.min(52, width * .128, (width - 76) / (target.length * .76)));
  return (
    <View style={styles.card} testID="word-reference" onLayout={measure}>
      <View style={styles.art}>
        {target in vocabulary ? <WordCue target={target} fill /> : (
          <BayaMascot size={Math.round(width * .42)} decorative
            state={speaking ? 'wave' : 'ambient'} loop={!speaking} />
        )}
      </View>
      <Pressable accessibilityRole={available ? 'button' : 'text'}
        accessibilityLabel={available ? (tl ? 'Pakinggan ang ' : 'Play pronunciation of ') + target : target}
        accessibilityState={{ busy: loading, selected: speaking }} disabled={!available}
        onPress={pronounce} style={({ pressed }) => [styles.caption, pressed && styles.pressed]}>
        <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.word, { fontSize }]}>{target}</Text>
        {available && (
          <View style={[styles.speaker, (speaking || loading) && styles.playing]}>
            <AppIcon name="sound" size={25} color="onPrimary" />
          </View>
        )}
      </Pressable>
      {error && <Text accessibilityRole="alert" style={styles.error}>
        {tl ? 'Hindi tumugtog. Subukan muli.' : 'Could not play. Try again.'}
      </Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, maxWidth: 540, width: '94%', alignSelf: 'center', marginVertical: '3%', gap: 8 },
  art: { flex: 1, minHeight: 0, alignItems: 'center', justifyContent: 'center' },
  caption: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12,
    paddingTop: 4, paddingHorizontal: 6, borderRadius: 18 },
  word: { fontWeight: '900', fontFamily: FontFamily.rounded, color: '#40291F', flexShrink: 1 },
  speaker: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#1575B6', justifyContent: 'center', alignItems: 'center' },
  playing: { backgroundColor: '#248454' },
  pressed: { backgroundColor: '#EAF7FF' },
  error: { fontSize: 13, color: Colors.error, textAlign: 'center' },
});
