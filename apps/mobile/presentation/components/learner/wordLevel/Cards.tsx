import React, { useMemo, useState } from 'react';
import { PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { getBaybayinTracingGuide } from '../../../../content/baybayinTracingGuides';
import { vocabulary, type Target, type WordId } from '../../../../content/wordLevel';
import { parts, promptRecordings, type Tile } from '../../../../application/wordLevel/items';
import { usePronunciation } from '../../../audio/usePronunciation';
import { AppIcon } from '../../ui/AppIcon';
import { resolvePronunciation } from '../../../../content/audio';
import { PronunciationButton } from '../../../audio/PronunciationButton';
import { useLocalization } from '../../../localization/LocalizationProvider';
import { Colors, FontFamily } from '../../../../constants/theme';
import { GavinoGlyph } from '../../ui/GavinoGlyph';
import { useContentWidth, useLayoutMetrics } from '../../../hooks/useLayoutMetrics';
import { WordCue } from './WordCue';

export function Face({ tile, size = 50, compact = false, large = false }: { tile: Tile; size?: number; compact?: boolean; large?: boolean }) {
  const { language } = useLocalization();
  return (
    <View style={[s.row, s.face, tile.cue && s.cue]}>
      {tile.cue && <WordCue target={tile.cue} small={compact} />}
      {tile.glyphs?.map((id, i) => (
        <GavinoGlyph key={i} source={getBaybayinTracingGuide(id)} style={{ width: size, height: size }} />
      ))}
      {tile.text && <Text style={[s.heading, compact && s.smallLabel, large && (compact ? s.phoneChoice : s.bigChoice)]}>{tile.text[language === 'tl' ? 1 : 0]}</Text>}
      {!tile.glyphs && !tile.text && <View style={[s.blank, { width: size, height: size }]} />}
    </View>
  );
}

export function Reference({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView style={s.frame} contentContainerStyle={s.reference} testID="word-reference">
      {children}
    </ScrollView>
  );
}

export function Model({ target, compact = false, enlarged = false, diagram = false }: {
  target: Target; compact?: boolean; enlarged?: boolean; diagram?: boolean;
}) {
  const { language } = useLocalization();
  const { height } = useLayoutMetrics();
  const groups = parts(target);
  const [width, measure] = useContentWidth(240);
  const signs = groups.reduce((total, group) => total + group.glyphs.length, 0);
  // Leave room for 44-point audio buttons in a four-syllable example.
  const narrow = width < 250;
  const small = !enlarged && (compact || width < 440);
  // The diagram sits in a 4:3 frame. Reserve space for audio, caption and zoom.
  const diagramLimit = Math.floor((width + 10) * .75) - (groups.length > 2 ? 152 : 148);
  const limit = enlarged ? Math.min(220, height - 150)
    : diagram && small ? Math.min(100, diagramLimit)
    : narrow ? (groups.length === 4 ? 28 : 42) : small ? 56 : 100;
  const size = Math.max(24, Math.min(narrow && !enlarged && groups.length === 4 ? 28 : limit, Math.floor((width - groups.length * 17) / signs)));
  return (
    <View onLayout={measure} style={[s.stack, small && s.tight]}>
      {!small && !enlarged && <WordCue target={target} />}
      <View style={[s.row, s.parts]}>
        {groups.map(({ sound, glyphs }, i) => {
          // A combined or base-only recording must never stand in for a closed syllable.
          const audio = resolvePronunciation(sound).entry;
          return (
            <View key={i} style={[s.part, narrow && s.narrowPart]}>
              <Face tile={{ glyphs }} size={size} />
              <Text style={[s.sound, small && s.compactSound]}>{sound}</Text>
              {audio && <PronunciationButton iconOnly label={sound} audioId={audio.id} />}
            </View>
          );
        })}
      </View>
      {target in vocabulary && (
        <View style={[s.row, s.labelRow]}>
          {small && <WordCue target={target} small />}
          <Text style={[s.body, small && s.caption]}>
            {target} · {vocabulary[target as WordId].meaning[language === 'tl' ? 1 : 0]}
          </Text>
        </View>
      )}
    </View>
  );
}

export function Pick({
  tile,
  tone = 0,
  large,
  compact = false,
  size,
  label,
  selected,
  disabled,
  press,
  dropZone,
  id,
}: {
  tile: Tile;
  tone?: number;
  large?: boolean;
  compact?: boolean;
  size?: number;
  label: string;
  selected: boolean;
  disabled: boolean;
  press: () => void;
  dropZone?: (x: number, y: number) => void;
  id: string;
}) {
  const { width, height } = useLayoutMetrics();
  const side = Math.min(122, Math.max(56, Math.round(Math.min(width * (width <= height ? .23 : .126), height * .215))));
  const sound = usePronunciation(tile.text && !tile.cue ? promptRecordings(tile.text[0]) : undefined);
  const [delta, setDelta] = useState({ x: 0, y: 0 });
  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, g) => !!dropZone && !disabled && Math.hypot(g.dx, g.dy) > 7,
        onPanResponderMove: (_, g) => setDelta({ x: g.dx, y: g.dy }),
        onPanResponderRelease: (_, g) => {
          const { moveX, moveY } = g;
          setDelta({ x: 0, y: 0 });
          dropZone?.(moveX, moveY);
        },
        onPanResponderTerminate: () => setDelta({ x: 0, y: 0 }),
      }),
    [disabled, dropZone]
  );
  // The responder owns the drag for the full gesture, including rerenders.
  const active = !!(delta.x || delta.y);
  return (
    <View
      {...(dropZone ? responder.panHandlers : {})}
      style={[
        { maxWidth: '100%' },
        tile.cue && { flex: 1, minWidth: 66, maxWidth: 160 },
        active && { zIndex: 10, transform: [{ translateX: delta.x }, { translateY: delta.y }] },
        dropZone && Platform.OS === 'web' && ({ touchAction: 'none' } as ViewStyle),
      ]}
    >
      <Pressable
        testID={id}
        accessibilityRole="button"
        accessibilityLabel={label}
        disabled={disabled}
        accessibilityState={{ selected, disabled }}
        onPress={() => {
          if (sound.available) sound.pronounce();
          press();
        }}
        style={({ pressed }) => [
          s.option, compact && s.smallOption, compact && tile.text && !tile.cue && s.textOption,
          tones[tone % tones.length], large && { minWidth: side, minHeight: side, gap: 3 },
          tile.cue && s.meaning, selected && s.selected, disabled && s.used, pressed && s.pressed,
        ]}
      >
        <Face tile={tile} large={large} compact={large ? side < 90 : compact} size={size ?? (compact ? 36 : 50)} />
        {large && sound.available && <AppIcon name="sound" size={side < 90 ? 16 : 20} color={sound.speaking ? 'accent' : 'secondaryText'} />}
      </Pressable>
    </View>
  );
}
const tones = [
  { backgroundColor: '#E5F4FF' },
  { backgroundColor: '#E6F8E9' },
  { backgroundColor: '#F2EAFF' },
];
export const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 8 },
  stack: { gap: 12, alignItems: 'center', width: '100%' },
  frame: { flex: 1, width: '100%' },
  reference: { flexGrow: 1, width: '100%', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5, paddingVertical: 2, gap: 6 },
  parts: { gap: 8, alignItems: 'flex-start' },
  tight: { gap: 4 },
  face: { gap: 2, flexWrap: 'nowrap' },
  cue: { flexDirection: 'column', maxWidth: '100%' },
  blank: { borderBottomWidth: 3, borderColor: Colors.rolePrimary },
  labelRow: { flexWrap: 'nowrap', maxWidth: '100%' },
  caption: { fontSize: 13, lineHeight: 16, fontWeight: '600' },
  smallLabel: { fontSize: 16, lineHeight: 20 },
  phoneChoice: { fontSize: 23, lineHeight: 28, fontWeight: '900' },
  bigChoice: { fontSize: 32, lineHeight: 38, fontWeight: '900' },
  sound: { fontSize: 22, fontFamily: FontFamily.rounded, fontWeight: '900', color: Colors.rolePrimary },
  compactSound: { fontSize: 16, lineHeight: 19 },
  part: {
    paddingHorizontal: 3,
    justifyContent: 'center',
    alignItems: 'center',

    gap: 2,
  },
  narrowPart: { paddingHorizontal: 0, minWidth: 34 },
  heading: {
    fontFamily: FontFamily.rounded,
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
    color: Colors.textPrimary,
    flexShrink: 1,
  },
  body: {
    fontFamily: FontFamily.body,
    fontSize: 16,
    lineHeight: 22,
    color: Colors.textSecondary,
    textAlign: 'center',
    flexShrink: 1,
  },
  option: {
    padding: 10,
    minHeight: 58,
    minWidth: 70,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallOption: { padding: 2, minHeight: 46, minWidth: 44, borderRadius: 13 },
  textOption: { minWidth: 64, minHeight: 52, paddingHorizontal: 8 },
  meaning: { flexGrow: 1 },
  selected: { backgroundColor: '#FFCA73', transform: [{ translateY: -3 }] },
  pressed: { backgroundColor: Colors.progressTrack, transform: [{ scale: .95 }] },
  used: { opacity: 0.4 },
});
