import { useState } from 'react';
import { ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { WritingCanvas } from '../../components/learner/writing/WritingCanvas';
import { WritingToolbar } from '../../components/learner/writing/WritingToolbar';
import { BayaWritingGuide } from '../../components/learner/writing/BayaWritingGuide';
import { ConfidenceCard } from '../../components/learner/writing/ConfidenceCard';
import { AppButton } from '../../components/ui/AppButton';
import { Colors, Radius, Spacing } from '../../constants/theme';
import type { StrokeData } from '../../content/writingEngine';

const pages = [
  { text: 'Ikaw ay nagising ng maaga para maghanda na pumasok sa paaralan. Pagkagising mo, nagligpit ka ng iyong pinaghigaan.', word: 'higaan', answer: 'ᜑᜒᜄᜀᜈ᜔' },
  { text: 'Lumuhod ka sa tabi ng iyong kama para magdasal. Ipinasalamat mo sa Diyos ang lahat ng biyaya na kaniyang ibinigay at humingi ka ng gabay para sa araw na ito.', word: 'dasal', answer: 'ᜇᜐᜎ᜔' },
  { text: 'Pagkatapos mong magdasal, lumabas ka ng iyong kwarto para kumain ng agahan. Binati mo ng magandang umaga ang iyong mga magulang.\n\nIkaw: “Magandang umaga po Inay! Magandang umaga din po sa inyo Itay!”\nTatay: “Magandang umaga din sayo anak! Halika at umupo ka na sa hapagkainan. Maraming iniluto ang iyong Inay para sa ating agahan.”\n\nIkaw ay nagdasal at nagpasalamat sa Diyos bago kumain.\n\nIkaw: “Masarap po ang luto niyo Inay!”\nInay: “Masaya ako nagustuhan mo ang luto ko. Dalian mo para makapaghanda ka nang umalis.”\n\nNang matapos kang kumain, dumeretso ka na naligo at nagsipilyo. Pagkatapos ay nagbihis ka ng iyong uniporme at binitbit ang iyong mga gamit. Nagpaalam ka sa iyong mga magulang at naglakad na papunta sa paaralan.' },
];

export default function AdventureScreen() {
  const [index, setIndex] = useState(0);
  const [strokes, setStrokes] = useState<StrokeData>([]);
  const [checked, setChecked] = useState(false);
  const wide = useWindowDimensions().width >= 700;
  const page = pages[index];
  const last = index === pages.length - 1;
  const clear = () => { setStrokes([]); setChecked(false); };
  const card = { backgroundColor: Colors.surface, borderColor: Colors.border, borderWidth: 1, borderRadius: Radius.xl, padding: Spacing.md, gap: Spacing.sm };

  const next = () => {
    if (page.word && !checked) { if (strokes.length) setChecked(true); return; }
    if (last) { router.replace('/learner/home'); return; }
    setIndex(index + 1); clear();
  };

  return (
    <ScrollView style={{ backgroundColor: '#FFF9EE' }} contentContainerStyle={{ padding: Spacing.md, gap: Spacing.md, width: '100%', maxWidth: 1100, alignSelf: 'center' }}>
      <Text style={{ fontSize: 22, fontWeight: 'bold', color: Colors.textPrimary }}>Story 1: Ang Paggising ({index + 1}/{pages.length})</Text>
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: Spacing.md }}>
        <View style={[card, wide && { flex: 1 }]}>
          <Text style={{ fontSize: 18, lineHeight: 28, color: Colors.textPrimary }}>{page.text}</Text>
        </View>
        {page.word && (
          <View style={[card, wide && { flex: 1.3 }]}>
            <Text style={{ fontSize: 18, fontWeight: 'bold', color: Colors.textPrimary }}>Isulat sa Baybayin: {page.word}</Text>
            <WritingToolbar canEdit={strokes.length > 0} onClear={clear} onUndo={() => { setStrokes(strokes.slice(0, -1)); setChecked(false); }} />
            <WritingCanvas key={index} strokes={strokes} onChange={setStrokes} compact />
            {checked && <Text style={{ fontSize: 40, textAlign: 'center', color: Colors.textPrimary }}>{page.answer}</Text>}
          </View>
        )}
        {page.word && (
          <View style={[card, wide && { flex: 0.8 }]}>
            {/* TODO: connect handwriting recognition. No accuracy checking yet. */}
            <ConfidenceCard embedded>
              <BayaWritingGuide fillHeight recognition={{ status: 'idle' }} targetClass="A" mascotSize={120} />
            </ConfidenceCard>
          </View>
        )}
      </View>
      <AppButton label={page.word && !checked ? 'Tingnan ang sagot' : last ? 'Tapusin' : 'Susunod'} onPress={next} fullWidth pill />
    </ScrollView>
  );
}