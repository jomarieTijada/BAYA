import React, { useMemo, useState } from 'react';
import { PanResponder, Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { getBaybayinTracingGuide } from '../../../../content/baybayinTracingGuides';
import { vocabulary, type Target, type WordId } from '../../../../content/wordLevel';
import { parts, type Tile } from '../../../../application/wordLevel/items';
import { resolvePronunciation } from '../../../../content/audio';
import { PronunciationButton } from '../../../audio/PronunciationButton';
import { useLocalization } from '../../../localization/LocalizationProvider';
import { Colors, FontFamily } from '../../../../constants/theme';
import { GavinoGlyph } from '../../ui/GavinoGlyph';
import { WordCue } from './WordCue';

export function Face({ tile, size = 50 }: { tile: Tile; size?: number }) {
  const { language } = useLocalization();
  return (
    <View style={s.row}>
      {tile.cue && <WordCue target={tile.cue} />}
      {tile.glyphs?.map((id, i) => (
        <GavinoGlyph key={i} source={getBaybayinTracingGuide(id)} style={{ width: size, height: size }} />
      ))}
      {tile.text && <Text style={s.heading}>{tile.text[language === 'tl' ? 1 : 0]}</Text>}
      {!tile.glyphs && !tile.text && <Text style={s.heading}> ___ </Text>}
    </View>
  );
}

export function Model({ target, compact = false }: { target: Target; compact?: boolean }) {
  const { language } = useLocalization();
  return (
    <View style={s.stack}>
      {!compact && <WordCue target={target} />}
      <View style={s.row}>
        {parts(target).map(({ sound, glyphs }, i) => {
          // A combined or base-only recording must never stand in for a closed syllable.
          const audio = resolvePronunciation(sound).entry;
          return (
            <View key={i} style={[s.part, i % 2 === 1 && s.blue]}>
              <Face tile={{ glyphs }} size={46} />
              <Text style={s.heading}>{sound}</Text>
              {audio && <PronunciationButton iconOnly label={sound} audioId={audio.id} />}
            </View>
          );
        })}
      </View>
      {target in vocabulary && (
        <Text style={s.body}>
          {target} · {vocabulary[target as WordId].meaning[language === 'tl' ? 1 : 0]}
        </Text>
      )}
    </View>
  );
}

export function Pick({
  tile,
  compact = false,
  label,
  selected,
  disabled,
  press,
  dropZone,
  id,
}: {
  tile: Tile;
  compact?: boolean;
  label: string;
  selected: boolean;
  disabled: boolean;
  press: () => void;
  dropZone?: (x: number, y: number) => void;
  id: string;
}) {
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
        onPress={press}
        style={({ pressed }) => [s.option, compact && s.smallOption, selected && s.selected, disabled && s.used, pressed && s.pressed]}
      >
        <Face tile={tile} size={compact ? 34 : 44} />
      </Pressable>
    </View>
  );
}
export const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 8 },
  stack: { gap: 12, alignItems: 'center', width: '100%' },
  part: {
    padding: 10,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 16,
    backgroundColor: '#FFF1C6',
    gap: 5,
  },
  blue: { backgroundColor: '#E4F3FF' },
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
    borderRadius: 16,
    borderWidth: 2,
    borderColor: Colors.border,
    backgroundColor: 'white',
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallOption: { padding: 5, minHeight: 48, minWidth: 56 },
  selected: { borderColor: Colors.accent, backgroundColor: Colors.roleSecondaryHover },
  pressed: { backgroundColor: Colors.progressTrack },
  used: { opacity: 0.4 },
});
