import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Colors, FontFamily, Radius } from '../../../../constants/theme';
import { characterRecording } from '../../../../content/audio';
import { lessonCharacters } from '../../../../content/baybayinCharactersData';
import { characterLabel } from '../../../../content/traditionalCharacters';
import { kudlitChoices, type ModifierPage } from '../../../../content/modifierLessons';
import { KudlitRecordings } from '../../../audio/KudlitRecordings';
import { PronunciationButton } from '../../../audio/PronunciationButton';
import { useResponsiveLayout } from '../../../hooks/useResponsiveLayout';
import { useLocalization } from '../../../localization/LocalizationProvider';
import { GavinoGlyph } from '../../ui/GavinoGlyph';
import { BayaMascot } from '../../branding/BayaMascot';

// Highlight centers in the square GavinoGlyph frame, measured from the complete
// guides. The circles sit behind the ink and never replace or redraw a mark.
const highlights: Record<string, [number, number, number]> = {
  be_bi: [.5, .146, .18], bo_bu: [.5, .854, .18],
  b: [.835, .76, .25], k: [.844, .763, .25], n: [.84, .767, .25], t: [.832, .807, .27],
};

function ComparisonCard({ id, size, listen, ending, small }: {
  id: string; size: number; listen: boolean; ending: boolean; small: boolean;
}) {
  const { language } = useLocalization();
  const tl = language === 'tl';
  const character = lessonCharacters.find(c => c.id === id)!;
  const position = 'form' in character ? character.form.position : 'base';
  const label = characterLabel(id);
  const baseClip = characterRecording(id);
  const halo = highlights[id];
  const caption = {
    base: tl ? 'Walang kudlit' : 'No mark', upper: tl ? 'Itaas' : 'Above',
    lower: tl ? 'Ibaba' : 'Below', virama: 'Krus-Kudlit',
  }[position];
  const { word, highlightedSyllable } = character.example;
  return <View style={[s.card, small && s.smallCard, { minWidth: size + 6 }]} testID={'intro-card-' + id}>
    {!ending && <Text style={[s.caption, small && s.smallCaption]}>{caption}</Text>}
    <View style={{ width: size, height: size }}>
      {halo && <View style={[s.halo, {
        left: (halo[0] - halo[2] / 2) * size, top: (halo[1] - halo[2] / 2) * size,
        width: halo[2] * size, height: halo[2] * size,
      }]} />}
      <GavinoGlyph accessibilityLabel={label} source={character.imageAsset} style={{ width: size, height: size }} />
    </View>
    <Text style={[s.reading, small && s.smallReading]}>
      {ending ? <>{word.slice(0, -highlightedSyllable.length)}<Text style={s.last}>{highlightedSyllable}</Text></> : label}
    </Text>
    {listen && baseClip && <View style={s.baseAudio}><PronunciationButton audioId={baseClip.id} label={baseClip.label} /></View>}
    {listen && 'baseId' in character && position !== 'virama' && position !== 'base' &&
      <KudlitRecordings characterId={character.baseId} position={position} iconOnly />}
  </View>;
}

export function ModifierIntroduction({ page }: { page: ModifierPage }) {
  const { language } = useLocalization();
  const { width, height } = useResponsiveLayout();
  const [choice, setChoice] = useState(0);
  const [space, setSpace] = useState(width - 100);
  const small = space < 550 || height < 510;
  const interactive = page.kind === 'try';
  const demo = kudlitChoices[choice];
  const columns = page.groups[0].length;
  const pairs = page.kind === 'cancel';
  const wrap = pairs && space < 470;
  const twoRows = wrap || (columns === 4 && space < 440);
  const listen = page.kind === 'change' || interactive || (page.kind === 'compare' && columns === 3);
  const count = interactive ? 1 : pairs && !wrap ? 4 : columns === 4 && space < 440 ? 2 : columns;
  const size = Math.floor(Math.max(40, Math.min(
    interactive ? 215 : 200, height * (twoRows ? (pairs ? .14 : .16) : small ? .24 : .27),
    (space - (pairs ? 74 : page.kind === 'change' ? 34 : 0)) / count - (small ? 19 : 48),
  )));
  function card(id: string) {
    return <ComparisonCard key={id} id={id} size={size} listen={listen} ending={page.kind === 'endings'} small={small} />;
  }
  return <ScrollView style={s.scroll} contentContainerStyle={s.center} testID="modifier-introduction">
    <View style={[s.lesson, small && s.tight]} onLayout={e => setSpace(e.nativeEvent.layout.width)}>
      <Text style={[s.heading, small && s.smallHeading]} accessibilityRole="header">{page.heading[language]}</Text>
      <Text style={[s.body, small && s.smallBody]}>{page.body[language]}</Text>
      {interactive ? <>
        <View style={s.row}>
          {kudlitChoices.map((item, i) => <Pressable key={item.id} accessibilityRole="button"
            accessibilityState={{ selected: i === choice }} onPress={() => setChoice(i)} testID={'choose-' + item.id}
            style={({ pressed }) => [s.option, i === choice && s.selected, pressed && s.pressed]}>
            <Text style={[s.optionText, i === choice && s.chosen]}>{item.label[language]}</Text>
          </Pressable>)}
        </View>
        <View style={s.row}>{card(demo.id)}</View>
        <View style={s.feedback}>
          <BayaMascot size={small ? 64 : 96} state="wave" decorative />
          <Text accessibilityLiveRegion="polite" style={[s.body, s.answer, small && s.smallBody]}>{demo.feedback[language]}</Text>
        </View>
      </> : <>
        <View style={[s.row, wrap && s.column]}>
          {page.groups.map(group => <View key={group[0]} style={[s.group, small && s.tight, wrap && s.pairRow, columns === 4 && count === 2 && s.wrap]}>
            {group.map((id, i) => <React.Fragment key={id}>
              {i > 0 && (page.kind === 'change' || pairs) && <Text style={[s.arrow, small && s.smallHeading]}>→</Text>}
              {card(id)}
            </React.Fragment>)}
          </View>)}
        </View>
        {page.kind === 'cancel' && <Text style={[s.body, s.note, small && s.smallBody]}>{page.note[language]}</Text>}
      </>}
    </View>
  </ScrollView>;
}

const s = StyleSheet.create({
  scroll: { flex: 1, minHeight: 0 },
  center: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 8 },
  lesson: { width: '100%', maxWidth: 1050, alignItems: 'center', gap: 18, paddingVertical: 8 },
  heading: { color: Colors.textPrimary, textAlign: 'center', fontFamily: FontFamily.rounded, fontSize: 32, fontWeight: '900' },
  smallHeading: { fontSize: 20 },
  body: { textAlign: 'center', maxWidth: 700, fontSize: 20, lineHeight: 28, color: Colors.textSecondary, fontWeight: '500' },
  smallBody: { fontSize: 16, lineHeight: 21 },
  row: { flexDirection: 'row', justifyContent: 'center', gap: 8, width: '100%' },
  group: { flex: 1, minWidth: 0, flexDirection: 'row', justifyContent: 'center', alignItems: 'stretch', gap: 16 },
  column: { flexDirection: 'column', alignItems: 'center' },
  wrap: { flexWrap: 'wrap', maxWidth: '96%' },
  pairRow: { flex: 0, flexBasis: 'auto', width: '100%' },
  tight: { gap: 6 },
  arrow: { alignSelf: 'center', color: Colors.rolePrimaryPressed, fontSize: 36, fontWeight: '900' },
  card: { minWidth: 0, maxWidth: 312, flexBasis: '30%', flexGrow: 1, flexShrink: 1, alignItems: 'center', gap: 10, paddingVertical: 18, paddingHorizontal: 10, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface, borderRadius: Radius.xl },
  smallCard: { paddingHorizontal: 2, paddingVertical: 7, gap: 3, borderRadius: Radius.lg },
  caption: { color: Colors.textSecondary, fontWeight: '700', fontSize: 18, textAlign: 'center' },
  smallCaption: { fontSize: 13 },
  halo: { position: 'absolute', borderRadius: Radius.full, backgroundColor: '#FFDA79' },
  reading: { fontSize: 28, fontWeight: '900', color: Colors.textPrimary, textAlign: 'center' },
  smallReading: { fontSize: 17 },
  last: { color: '#B5470C', textDecorationLine: 'underline' },
  baseAudio: { paddingVertical: 4 },
  option: { minHeight: 44, maxWidth: 140, flex: 1, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', borderColor: Colors.border, borderRadius: 18, borderWidth: 2, backgroundColor: Colors.surface },
  selected: { backgroundColor: '#FFF0E4', borderColor: Colors.accent },
  optionText: { color: Colors.textPrimary, fontWeight: '700', fontSize: 16 },
  chosen: { color: '#973709' },
  pressed: { opacity: .75 },
  feedback: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  answer: { flexShrink: 1, fontWeight: '700', color: Colors.goalText },
  note: { backgroundColor: Colors.achievementSurface, borderRadius: Radius.lg, padding: 10 },
});
