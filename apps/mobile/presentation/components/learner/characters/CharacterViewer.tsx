import { token, tokenizeBaybayin } from '../../../../application/wordRecognition/language';
import { GavinoGlyph } from '../../ui/GavinoGlyph';
import { AccessibilityView, Pressable, Text } from '../../../localization/components';
import { useLocalization } from '../../../localization/LocalizationProvider';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { Colors, FontFamily, Radius, Spacing } from '../../../../constants/theme';
import { getBaybayinTracingGuide } from '../../../../content/baybayinTracingGuides';
import type { BaybayinCharacter, LessonCharacter, ModifiedCharacter } from '../../../../content/baybayinCharactersData';
import { useResponsiveLayout } from '../../../hooks/useResponsiveLayout';
import { GlyphCard } from '../story/GlyphCard';
import { StorybookTopicLayout } from '../story/StorybookTopicLayout';
import { BayaMascot } from '../../branding/BayaMascot';
import { StorySpeechBubble } from '../story/StorySpeechBubble';
import { characterRecording } from '../../../../content/audio';
import { PronunciationButton } from '../../../audio/PronunciationButton';
import { StoryGuide } from '../story/StoryGuide';
import { useCharacterPronunciation } from './useCharacterPronunciation';
import { KudlitRecordings } from '../../../audio/KudlitRecordings';
import { WordCue } from '../wordLevel/WordCue';
import { PicturePractice } from './PicturePractice';

type Props = {
  characters: readonly LessonCharacter[];
  topicId: string;
  selectedIndex: number;
  onSelectCharacter: (index: number) => void;
};

function CharacterExampleGuide({ character, compact, large, short, isStacked }: { character: BaybayinCharacter; compact: boolean; large: boolean; short: boolean; isStacked: boolean }) {
  const { pronounce, speaking, loading, error, available } = useCharacterPronunciation(character);
  const { language } = useLocalization();
  const { width, height } = useResponsiveLayout();
  const tl = language === 'tl';
  return (
    <StoryGuide
      bubbleContent={<><ExampleWord character={character} large={large} short={short} />
        {(error || !available) && <Text accessibilityLiveRegion="polite">{!available ? (tl ? 'Wala pang recording.' : 'Recording unavailable.') : (tl ? 'Hindi mapatugtog. Subukang muli.' : 'Could not play. Try again.')}</Text>}
      </>}
      compact={compact}
      landscapeCompact={short}
      mascotAccessibilityLabel={tl ? `Pakinggan si BAYA sa pagbigkas ng ${character.latinEquivalent}` : `Play ${character.latinEquivalent} pronunciation`}
      mascotSpeaking={speaking}
      mascotLoading={loading}
      mascotDisabled={!available}
      mascotSize={Math.min(isStacked ? 200 : 280, width * (isStacked ? 0.44 : short ? 0.17 : 0.23), height * 0.6)}
      maxSpreadMascotWidth={(() => {
        if (large) {
          return 360;
        } else {
          return undefined;
        }
      })()}
      fullBodyMascot={false}
      onMascotPress={() => { void pronounce(); }}
      stackGuide={isStacked}
      style={[styles.exampleGuide, large && styles.exampleGuideLarge]}
    />
  );
}

function ModifierExample({ character, large, short, stacked }: {
  character: ModifiedCharacter; large: boolean; short: boolean; stacked: boolean;
}) {
  const { language } = useLocalization();
  const { width, height } = useResponsiveLayout();
  const clip = characterRecording(character.id);
  const mascot = Math.min(large ? 220 : 150, width * (stacked ? .26 : .15), height * .3);
  return <View style={[styles.modified, short && styles.modifiedShort]}>
    <View style={styles.recordings}>
      {character.form.position !== 'virama'
        ? <KudlitRecordings key={character.id} characterId={character.baseId} position={character.form.position} iconOnly />
        : clip ? <PronunciationButton audioId={clip.id} label={clip.label} />
        : <Text style={styles.exampleCaption}>{language === 'tl' ? 'Wala pang recording.' : 'Recording unavailable.'}</Text>}
    </View>
    <View style={styles.exampleRow}>
      <StorySpeechBubble takeawayText="" flat compact effectiveLandscape={short} isDesktop={false} isTablet={false} stackGuide={false}>
        <ExampleWord character={character} large={large} short={short || width < 680} />
      </StorySpeechBubble>
      <BayaMascot decorative state="wave" size={mascot} />
    </View>
  </View>;
}

function ExampleWord({ character, large, short }: { character: BaybayinCharacter; large: boolean; short: boolean }) {
  const { word, baybayinWord, highlightedSyllable, highlightIndex } = character.example;
  const [availableWidth, setAvailableWidth] = useState(0);
  const glyphs = tokenizeBaybayin(baybayinWord);
  const limit = short ? 32 : large ? 58 : 48;
  const size = availableWidth ? Math.min(limit, Math.floor(availableWidth / glyphs.length)) : limit;
  const start = word.toLowerCase().indexOf(highlightedSyllable.toLowerCase());
  const end = start + highlightedSyllable.length;
  const latinSize = (short || 'form' in character) && availableWidth
    ? Math.max(14, Math.min(short ? 24 : large ? 38 : 32, Math.floor(availableWidth / (word.length * .78))))
    : undefined;
  return (
    <View onLayout={({ nativeEvent: { layout } }) => setAvailableWidth(previous => {
      if (previous === layout.width) {
        return previous;
      } else {
        return layout.width;
      }
    })} style={[styles.exampleWord, short && styles.exampleWordShort]} testID="character-example-container">
      <View style={styles.captionRow}>
        <WordCue target={word} small={!large || short} />
        <Text style={[styles.exampleCaption, large && styles.exampleCaptionLarge]}>Halimbawa</Text>
      </View>
      <AccessibilityView accessible accessibilityRole="text" accessibilityLabel={`Baybayin: ${baybayinWord}`}
        style={[styles.exampleGlyphRow, 'form' in character && { minHeight: limit + 3, alignItems: 'center' }]} testID="character-example-baybayin">
        {glyphs.map((id, index) => (
          <AccessibilityView key={index} accessibilityLabel={token(id).unicode} style={[styles.exampleGlyphCell, { width: size }]}>
            <GavinoGlyph source={getBaybayinTracingGuide(id)} style={{ width: size, height: size }}
              tintColor={index === highlightIndex ? Colors.rolePrimary : Colors.textPrimary}
              testID={index === highlightIndex ? 'character-example-highlighted-glyph' : 'character-example-glyph'} />
            {index === highlightIndex && <View style={styles.exampleGlyphGuide} testID="character-example-guide-line" />}
          </AccessibilityView>
        ))}
      </AccessibilityView>
      <Text verbatim accessibilityLabel={word} style={[
        styles.exampleLatin, large && styles.exampleLatinLarge, short && styles.exampleLatinShort,
        latinSize !== undefined && { fontSize: latinSize, lineHeight: short ? 29 : large ? 46 : 39 },
      ]} testID="character-example-latin">
        {(() => {
          if (start >= 0) {
            return <>
          {word.slice(0, start)}
          <Text verbatim style={styles.highlightedSyllable} testID="character-example-syllable">{word.slice(start, end)}</Text>
          {word.slice(end)}
        </>;
          } else {
            return word;
          }
        })()}
      </Text>
    </View>
  );
}

export function CharacterViewer({ characters, topicId, selectedIndex, onSelectCharacter }: Props) {
  const { text, language } = useLocalization();
  const [practice, setPractice] = useState(false);
  const { isCompactHeight, isDesktop, isPhone, isTablet } = useResponsiveLayout();
  const compact = isCompactHeight || isPhone || isTablet;
  const large = isDesktop && !isCompactHeight;
  const selector = useRef<ScrollView>(null);
  const [selectorWidth, setSelectorWidth] = useState(0);
  const [contentWidth, setContentWidth] = useState(0);
  const chipLayouts = useRef<Record<number, { x: number; width: number }>>({});
  const [activeScale] = useState(() => new Animated.Value(1));

  useEffect(() => {
    chipLayouts.current = {};
    selector.current?.scrollTo({ x: 0, animated: false });
  }, [topicId]);

  useEffect(() => {
    activeScale.setValue(0.94);
    const animation = Animated.timing(activeScale, { toValue: 1, duration: 180, useNativeDriver: Platform.OS !== 'web' });
    animation.start();
    return () => animation.stop();
  }, [selectedIndex, activeScale]);

  // Re-measure after a rotation or a restored selection, not only on a tap.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const chip = chipLayouts.current[selectedIndex];
      if (chip) selector.current?.scrollTo({ x: Math.max(0, chip.x - 8), animated: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [selectedIndex, selectorWidth, contentWidth, topicId]);

  const character = characters[selectedIndex];
  if (!character) return null;
  const modified = 'form' in character;
  const label = character.latinEquivalent;
  const reference = character.imageAsset;

  return (
    <View style={styles.root} testID="character-viewer">
      <StorybookTopicLayout
        compactSpread={compact}
        visualAspectRatio={4 / 3}
        visual={(
          <GlyphCard compact={compact}>
            <GavinoGlyph accessibilityLabel={text(`Simbolo ng ${label}`)} source={reference} tintColor={Colors.textPrimary} style={modified ? styles.modifiedGlyph : styles.glyphImage} testID="character-glyph" />
            <View style={[styles.latinBadgeAnchor, large && styles.latinBadgeAnchorLarge, modified && styles.readingAnchor]}>
              <View style={[styles.latinBadge, compact && styles.latinBadgeCompact, large && styles.latinBadgeLarge]}>
                <Text style={[styles.latinBadgeText, large && styles.latinBadgeTextLarge, modified && styles.readingText]} verbatim>{label}</Text>
              </View>
            </View>
          </GlyphCard>
        )}
        content={(isStacked) => (
          <ScrollView style={styles.contentScroll} contentContainerStyle={[styles.content, isStacked && styles.contentStacked, modified && styles.modifiedContent]} showsVerticalScrollIndicator>
            <View style={[styles.selectorSection, large && styles.selectorSectionLarge]}>
              <View style={!modified && styles.selectorHeading}>
                <Text style={[styles.selectorTitle, large && styles.selectorTitleLarge, modified && styles.modifiedTitle]}>Mga simbolo</Text>
                {!modified && <Pressable accessibilityRole="button" testID="open-picture-practice"
                  onPress={() => setPractice(true)} style={({ pressed }) => [styles.practice, pressed && styles.pressed]}>
                  <Text verbatim style={styles.practiceLabel}>{language === 'tl' ? 'Itugma ang larawan' : 'Match pictures'}</Text>
                </Pressable>}
              </View>
              <ScrollView horizontal ref={selector} onLayout={event => setSelectorWidth(event.nativeEvent.layout.width)} onContentSizeChange={width => setContentWidth(width)} showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.selectorContent, large && contentWidth <= selectorWidth && styles.selectorContentCentered]} style={styles.selector} testID="character-selector">
                {characters.map((item, index) => {
                  const selected = index === selectedIndex;
                  return (
                    <Animated.View key={item.id} onLayout={event => { chipLayouts.current[index] = { x: event.nativeEvent.layout.x, width: event.nativeEvent.layout.width }; }} style={(() => {
                      if (selected) {
                        return { transform: [{ scale: activeScale }] };
                      } else {
                        return undefined;
                      }
                    })()}>
                      <Pressable
                        accessibilityLabel={`Piliin ang ${item.latinEquivalent}`}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => onSelectCharacter(index)}
                        style={({ pressed }) => [styles.chip, large && styles.chipLarge, compact && styles.chipShort, selected && styles.chipSelected, pressed && styles.pressed]}
                        testID={`character-chip-${'baseId' in item ? item.baseId : item.id}`}
                      >
                        <GavinoGlyph source={item.imageAsset} tintColor={Colors.textPrimary} style={[styles.chipGlyph, large && styles.chipGlyphLarge, compact && styles.chipGlyphShort]} />
                        <Text style={[styles.chipLabel, large && styles.chipLabelLarge, selected && styles.chipLabelSelected]} verbatim>{item.latinEquivalent}</Text>
                      </Pressable>
                    </Animated.View>
                  );
                })}
              </ScrollView>
            </View>
            <View style={[styles.exampleRegion, isStacked && styles.exampleRegionStacked, modified && styles.modifiedRegion]}>
              {modified ? <ModifierExample character={character} large={large} short={isCompactHeight} stacked={isStacked} /> : <CharacterExampleGuide character={character} compact={compact} large={large} short={isCompactHeight} isStacked={isStacked} />}
            </View>
          </ScrollView>
        )}
      />
      {practice && !modified && <PicturePractice key={topicId} category={character.category} onClose={() => setPractice(false)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, width: '100%' },
  glyphImage: { height: '85%', width: '85%' },
  latinBadgeAnchor: { bottom: Spacing.sm, left: Spacing.sm, position: 'absolute' },
  latinBadgeAnchorLarge: { alignItems: 'center', bottom: Spacing.md, left: 0, right: 0 },
  latinBadge: { backgroundColor: '#FFF0E4', borderRadius: Radius.full, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm },
  latinBadgeCompact: { paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs },
  latinBadgeLarge: { paddingHorizontal: Spacing.lg, paddingVertical: Spacing.xs },
  latinBadgeText: { color: Colors.rolePrimary, fontFamily: FontFamily.rounded, fontSize: 17, fontWeight: '900' },
  latinBadgeTextLarge: { fontSize: 32 },
  contentScroll: { flex: 1, minHeight: 0, minWidth: 0, width: '100%' },
  content: { flexGrow: 1, justifyContent: 'flex-start', paddingBottom: Spacing.xs, paddingRight: 0, width: '100%' },
  contentStacked: { gap: Spacing.md, justifyContent: 'flex-start', paddingTop: Spacing.sm },
  exampleRegion: { flex: 1, justifyContent: 'center', minHeight: 0 },
  exampleRegionStacked: { flexBasis: 'auto', flexGrow: 0, flexShrink: 0 },
  exampleGuide: { marginTop: 0 },
  exampleGuideLarge: { justifyContent: 'center', paddingRight: 0 },
  modifiedTitle: { textAlign: 'center' },
  modifiedGlyph: { flex: 1, minHeight: 0, width: '96%' },
  readingAnchor: { position: 'relative', alignItems: 'center', left: 0, bottom: 0, paddingVertical: 4 },
  readingText: { color: '#A5400D', textAlign: 'center' },
  modifiedContent: { justifyContent: 'center', gap: 6, paddingVertical: 4 },
  modifiedRegion: { flexBasis: 'auto', flexGrow: 0, flexShrink: 0 },
  modified: { gap: 16, alignItems: 'center', width: '100%' },
  modifiedShort: { gap: 2 },
  recordings: { minHeight: 52, justifyContent: 'center', alignItems: 'center', width: '100%' },
  exampleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, width: '100%', maxWidth: 620 },

  exampleWord: { alignItems: 'center', gap: Spacing.xs, justifyContent: 'center', minHeight: 96, minWidth: 0, width: '100%' },
  exampleWordShort: { gap: 1, minHeight: 68 },
  captionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  exampleCaption: { color: Colors.textSecondary, fontFamily: FontFamily.body, fontSize: 14, fontWeight: '700' },
  exampleCaptionLarge: { fontSize: 17 },
  exampleGlyphRow: { flexDirection: 'row', justifyContent: 'center' },
  exampleGlyphCell: { paddingBottom: 3 },
  exampleGlyphGuide: { backgroundColor: Colors.textMuted, bottom: 0, height: 1, left: 0, position: 'absolute', right: 0 },
  exampleLatin: { color: Colors.textPrimary, fontFamily: FontFamily.rounded, fontSize: 32, fontWeight: '800' },
  exampleLatinLarge: { fontSize: 38 },
  exampleLatinShort: { fontSize: 24 },
  highlightedSyllable: { color: Colors.rolePrimary, textDecorationLine: 'underline' },
  selectorSection: { flexShrink: 0, gap: Spacing.xs, minWidth: 0 },
  selectorSectionLarge: { gap: Spacing.sm },
  selectorHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4 },
  practice: { borderRadius: Radius.full, backgroundColor: '#FFE8D5', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  practiceLabel: { color: '#963909', fontSize: 14, fontWeight: '800', fontFamily: FontFamily.rounded },
  selectorTitle: { color: Colors.textPrimary, fontFamily: FontFamily.rounded, fontSize: 17, fontWeight: '900' },
  selectorTitleLarge: { fontSize: 22, textAlign: 'center' },
  selector: { flexGrow: 0, flexShrink: 0 },
  selectorContent: { gap: Spacing.xs, paddingBottom: 2, paddingHorizontal: 2, paddingTop: 2 },
  selectorContentCentered: { flexGrow: 1, justifyContent: 'center' },
  chip: { alignItems: 'center', backgroundColor: '#E5F4FF', borderRadius: Radius.lg, gap: 2, justifyContent: 'center', minHeight: 82, minWidth: 74, paddingHorizontal: Spacing.sm },
  chipLarge: { minHeight: 104, minWidth: 100, paddingHorizontal: Spacing.md },
  chipShort: { minHeight: 66, minWidth: 64, paddingHorizontal: Spacing.xs },
  chipSelected: { backgroundColor: '#FFCA73' },
  chipGlyph: { height: 42, width: 48 },
  chipGlyphLarge: { height: 60, width: 68 },
  chipGlyphShort: { height: 30, width: 40 },
  chipLabel: { color: Colors.textSecondary, fontFamily: FontFamily.rounded, fontSize: 12, fontWeight: '800' },
  chipLabelLarge: { fontSize: 15 },
  chipLabelSelected: { color: '#71300D' },
  pressed: { opacity: 0.75 },
});
