import { useEffect, useState } from 'react';
import { localLearnerService } from '../../../../application/services/localLearnerService';
import { Image, ScrollView, Text, useWindowDimensions, View, type ImageSourcePropType } from 'react-native';
import { router } from 'expo-router';
import { WritingCanvas } from '../writing/WritingCanvas';
import { WritingToolbar } from '../writing/WritingToolbar';
import { WritingFeedback } from '../writing/BayaWritingGuide';
import { AppButton } from '../../ui/AppButton';
import { Colors, Radius, Spacing } from '../../../../constants/theme';
import type { StrokeData } from '../../../../content/writingEngine';

import { stories, type Page } from '../../../../content/adventureStories';

const background = { backgroundColor: '#FFF9EE' };
const content = { padding: Spacing.md, gap: Spacing.md, width: '100%' as const, maxWidth: 1100, alignSelf: 'center' as const };
const card = { backgroundColor: Colors.surface, borderColor: Colors.border, borderWidth: 1, borderRadius: Radius.xl, padding: Spacing.md, gap: Spacing.sm };
const center = { textAlign: 'center' as const };
const heading = { fontSize: 22, fontWeight: 'bold' as const, color: Colors.textPrimary };

export default function AdventureScreen() {
  const [selected, setSelected] = useState<number | null>(null);
  if (selected !== null) return <StoryPlayer number={selected} onExit={() => setSelected(null)} />;
  return (
    <ScrollView style={background} contentContainerStyle={content}>
      <AppButton label="Bumalik" accessibilityLabel="Bumalik" onPress={() => router.dismissTo('/learner/home')} tone="muted" pill />
      <Text style={[heading, center]}>Pumili ng Kuwento</Text>
      <Text style={[center, { color: Colors.textPrimary }]}>Ang Araw ng Isang Mag-aaral</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: Spacing.md }}>
        {stories.map((story, i) => (
          <View key={story.title} style={[card, { width: 190, borderColor: Colors.accent, borderWidth: 2, alignItems: 'center', justifyContent: 'space-between' }]}>
            <Picture source={story.pages[0]?.image} />
            <Text style={[center, { fontSize: 17, fontWeight: 'bold', color: Colors.textPrimary }]}>{story.title}</Text>
            <Text style={{ color: Colors.textPrimary }}>Kuwento {i + 1}</Text>
            <AppButton label="Simulan" accessibilityLabel={`Simulan: ${story.title}`} onPress={() => setSelected(i)} fullWidth pill />
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

// Shows a gray box until the Figma picture is added.
function Picture({ source, height = 150 }: { source?: ImageSourcePropType; height?: number }) {
  if (source) return <Image source={source} resizeMode="contain" style={{ width: '100%', height }} />;
  return <View style={{ width: '100%', height: 150, borderRadius: Radius.xl, backgroundColor: '#EEE7DC' }} />;
}

function StoryPlayer({ number, onExit }: { number: number; onExit: () => void }) {
  const [index, setIndex] = useState(0);
  const [strokes, setStrokes] = useState<StrokeData>([]);
  const [checked, setChecked] = useState(false);
  const wide = useWindowDimensions().width >= 700;
  const story = stories[number];
  const [name, setName] = useState('');
  useEffect(() => {
    localLearnerService.getActiveLearner()
      .then(profile => setName(profile?.display_name?.trim() ?? ''))
      .catch(() => setName(''));
  }, []);
  const intro = name ? `Ako nga pala si ${name}.` : 'Ako nga pala ang bago mong kaklase.';
  // Each story part gets its own screen, followed by its writing screen.
  const pages: Page[] = story.pages.flatMap(p => p.word ? [{ text: p.text }, p] : [p]);
  const page: Page = pages[index] ?? { text: 'Malapit na ang kuwentong ito.' };
  const last = index >= pages.length - 1;
  const clear = () => { setStrokes([]); setChecked(false); };

  const next = () => {
    if (page.word && !checked) { if (strokes.length) setChecked(true); return; }
    if (last) { onExit(); return; }
    setIndex(index + 1); clear();
  };

  const nextLabel = page.word && !checked ? 'Tingnan ang sagot' : last ? 'Tapusin' : pages[index + 1]?.word ? 'Isulat ang salita' : 'Susunod';
  return (
    <ScrollView key={index} style={background} contentContainerStyle={content}>
      <AppButton label="Mga Kuwento" accessibilityLabel="Mga Kuwento" onPress={onExit} tone="muted" pill />
      <Text style={[heading, center]}>{story.title}</Text>
      <Text style={[center, { color: Colors.textPrimary }]}>Hakbang {index + 1} ng {Math.max(pages.length, 1)}</Text>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
        {pages.map((_, i) => <View key={i} style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: i <= index ? Colors.accent : Colors.border }} />)}
      </View>
      {!page.word ? (
        <View style={{ flexDirection: wide ? 'row' : 'column', gap: Spacing.md }}>
          <View style={[card, wide && { flex: 1 }]}>
            <Picture source={page.image ?? pages[index + 1]?.image} height={300} />
            <Text style={[center, { fontSize: 18, lineHeight: 28, color: Colors.textPrimary }]}>{page.text.replace('{intro}', () => intro)}</Text>
          </View>
          {pages[index + 1]?.word && (
            <View style={[card, { alignItems: 'center', justifyContent: 'center' }, wide && { flex: 1 }]}>
              <Text style={{ color: Colors.textPrimary }}>Salitang isusulat</Text>
              <Text style={{ fontSize: 40, fontWeight: 'bold', color: Colors.accent }}>{pages[index + 1].word?.toUpperCase()}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
                {pages[index + 1].syllables?.map((syllable, i) => (
                  <Text key={i} style={{ fontSize: 18, fontWeight: 'bold', padding: 10, borderRadius: 8, backgroundColor: '#FDEFC8', color: Colors.textPrimary }}>{syllable}</Text>
                ))}
              </View>
            </View>
          )}
        </View>
      ) : (
        <View style={{ flexDirection: wide ? 'row' : 'column', gap: Spacing.md }}>
          <View style={[card, wide && { flex: 2 }]}>
            <Text style={{ fontSize: 18, fontWeight: 'bold', color: Colors.textPrimary }}>Isulat sa Baybayin: {page.word}</Text>
            <WritingToolbar canEdit={strokes.length > 0} onClear={clear} onUndo={() => { setStrokes(strokes.slice(0, -1)); setChecked(false); }} />
            <WritingCanvas strokes={strokes} onChange={setStrokes} compact />
            {checked && <Text style={{ fontSize: 40, textAlign: 'center', color: Colors.textPrimary }}>{page.answer}</Text>}
          </View>
          <View style={[card, { justifyContent: 'center' }, wide && { flex: 1 }]}>
            <WritingFeedback checked={false} mascotSize={120}
              displayMessage={checked ? 'Ihambing ang iyong sulat sa sagot.' : 'Isulat ang salita bago tingnan ang sagot.'} />
          </View>
        </View>
      )}
      <AppButton label={nextLabel} accessibilityLabel={nextLabel} disabled={!!page.word && !checked && !strokes.length} onPress={next} fullWidth pill />
    </ScrollView>
  );
}
