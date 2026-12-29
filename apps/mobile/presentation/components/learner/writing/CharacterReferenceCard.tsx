import { KudlitRecordings } from '../../../audio/KudlitRecordings';
import { GavinoGlyph } from '../../ui/GavinoGlyph';
import { Pressable, Text } from '../../../localization/components';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors, FontFamily, Radius, Spacing } from '../../../../constants/theme';
import type { WritingExercise } from '../../../../content/writingLessonData';
import { useKeyboardFocus } from '../../../hooks/useKeyboardFocus';
import { PendingIndicator } from '../../ui/PendingIndicator';
import { AppIcon } from '../../ui/AppIcon';
import { useCharacterPronunciation } from '../characters/useCharacterPronunciation';
import { useLocalization } from '../../../localization/LocalizationProvider';

export function CharacterReferenceCard({ exercise, prompt, horizontal, fullHeight = false, compact = false, dense = false }: { horizontal?: boolean; exercise: WritingExercise; prompt?: React.ReactNode; fullHeight?: boolean; compact?: boolean; dense?: boolean }) {
  const { pronounce, speaking, loading, error, available } = useCharacterPronunciation(exercise.pronunciation);
  const variant = 'form' in exercise.pronunciation ? exercise.pronunciation : null;
  const { language } = useLocalization();
  const { focused, ...focus } = useKeyboardFocus();
  return <View style={[styles.card, compact && styles.compactCard, fullHeight && styles.fullHeight, horizontal && styles.horizontal]} testID="writing-reference-card">
    {!horizontal && <Text style={styles.eyebrow}>SIMBOLO</Text>}
    {prompt ?? <View style={[styles.glyphFrame, compact && styles.compactGlyphFrame, dense && styles.denseGlyphFrame, !!variant && fullHeight && styles.shrinkGlyph, horizontal && {width: 84}]}>
      <GavinoGlyph testID="writing-reference-glyph" accessibilityLabel={`Simbolo ng ${exercise.romanization}`} source={exercise.referenceImage} style={styles.glyph} />
    </View>}
    <View style={[styles.labelRow, horizontal && {flex: 1, minWidth: 0}]}>
      <View style={styles.labelText}>
        <Text verbatim style={[styles.romanization, compact && styles.compactRomanization, dense && styles.denseRomanization]}>{exercise.romanization}</Text>
        {!variant && <Text style={[styles.sound, dense && styles.denseSound]}>{exercise.sound}</Text>}
      </View>
      {!variant && <Pressable accessibilityLabel={language === 'tl' ? `Pakinggan ang tunog ng ${exercise.romanization}` : `Play ${exercise.romanization} pronunciation`} accessibilityRole="button" disabled={!available} accessibilityState={{ disabled: !available, busy: loading, selected: speaking }} {...focus} onPress={pronounce} style={({ pressed }) => [styles.soundButton, speaking && styles.speaking, focused && { borderColor: Colors.focus, borderWidth: 2 }, pressed && styles.pressed]} testID="writing-sound-button">
        <AppIcon name="sound" color="accent" size={(() => {
          if (dense) {
            return 18;
          } else {
            return 22;
          }
        })()} />
        {loading && <PendingIndicator backgroundColor="#FFF0E4" radius={22} />}
      </Pressable>}
    </View>
    {variant && variant.form.position !== 'virama' && <KudlitRecordings key={variant.id} characterId={variant.baseId} position={variant.form.position} iconOnly />}
    {!variant && (error || !available) && <Text accessibilityLiveRegion="polite">{!available ? (language === 'tl' ? 'Wala pang recording.' : 'Recording unavailable.') : (language === 'tl' ? 'Hindi mapatugtog. Subukang muli.' : 'Could not play. Try again.')}</Text>}
  </View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: Colors.surface, borderColor: Colors.border, borderRadius: Radius.xl, borderWidth: 1, gap: Spacing.sm, minWidth: 0, padding: Spacing.md, width: '100%' },
  compactCard: { gap: Spacing.xs, padding: Spacing.sm },
  horizontal: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  fullHeight: { flex: 1, justifyContent: 'space-between' },
  eyebrow: { alignSelf: 'center', backgroundColor: '#FFF0E4', borderRadius: Radius.md, color: Colors.accent, fontFamily: FontFamily.rounded, fontSize: 12, fontWeight: '900', letterSpacing: 1, overflow: 'hidden', paddingHorizontal: 10, paddingVertical: 5 },
  glyphFrame: { alignItems: 'center', alignSelf: 'center', aspectRatio: 1, backgroundColor: '#FFF9EE', borderColor: '#F1E6D3', borderRadius: Radius.lg, borderWidth: 1, justifyContent: 'center', maxWidth: 320, overflow: 'hidden', width: '100%' },
  shrinkGlyph: { flexShrink: 1, minHeight: 0 },
  compactGlyphFrame: { maxWidth: 280 },
  denseGlyphFrame: { maxWidth: 320 },
  glyph: { height: '90%', width: '90%' },
  labelRow: { alignItems: 'center', flexDirection: 'row', gap: 4, justifyContent: 'space-between', width: '100%' },
  labelText: { alignItems: 'center', flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 4, minWidth: 0 },
  romanization: { color: Colors.textPrimary, fontFamily: FontFamily.rounded, fontSize: 25, fontWeight: '900' },
  compactRomanization: { fontSize: 21 },
  denseRomanization: { fontSize: 18 },
  sound: { borderColor: Colors.border, borderRadius: Radius.sm, borderWidth: 1, color: Colors.textSecondary, fontSize: 16, paddingHorizontal: 8, paddingVertical: 3 },
  denseSound: { fontSize: 12, paddingHorizontal: 4, paddingVertical: 1 },
  soundButton: { alignItems: 'center', backgroundColor: '#FFF0E4', borderColor: '#F6D7C3', borderRadius: Radius.full, borderWidth: 1, height: 44, justifyContent: 'center', width: 44 },
  denseSoundButton: { height: 32, width: 32 },
  speaking: { borderColor: Colors.accent, backgroundColor: '#FFE4D1' },
  pressed: { opacity: 0.7 },
});
