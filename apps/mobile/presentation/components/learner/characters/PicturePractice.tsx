import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { tokenizeBaybayin } from '../../../../application/wordRecognition/language';
import { Colors, FontFamily, Radius } from '../../../../constants/theme';
import { getBaybayinTracingGuide } from '../../../../content/baybayinTracingGuides';
import { picturePairs, pictureRounds, type PicturePair } from '../../../../content/characterActivities/picturePairs';
import { useLayoutMetrics } from '../../../hooks/useLayoutMetrics';
import { useLocalization } from '../../../localization/LocalizationProvider';
import { AppButton } from '../../ui/AppButton';
import { AppIcon } from '../../ui/AppIcon';
import { GavinoGlyph } from '../../ui/GavinoGlyph';
import { WordCue } from '../wordLevel/WordCue';
import { useCharacterPronunciation } from './useCharacterPronunciation';

function Picture({ pair, spelling, small }: { pair: PicturePair; spelling?: boolean; small?: boolean }) {
  const size = small ? 20 : 25;
  const inline = spelling && small;
  const word = (
    <Text style={s.word}>
      <Text style={s.initial}>{pair.initial}</Text>{pair.word.slice(pair.initial.length)}
    </Text>
  );
  return (
    <View style={[s.picture, spelling && { minWidth: 125 }]}>
      <View style={s.line}>
        <WordCue target={pair.picture} small={small} />
        {inline && word}
      </View>
      {spelling && (
        <View accessible accessibilityLabel={pair.baybayinWord} style={s.line}>
          {tokenizeBaybayin(pair.baybayinWord).map((id, i) => (
            <GavinoGlyph key={i} source={getBaybayinTracingGuide(id)} style={{ width: size, height: size }}
              tintColor={i === 0 ? ink : Colors.textPrimary} />
          ))}
        </View>
      )}
      {!inline && word}
    </View>
  );
}

function SoundCard({ pair, selected, matched, onSelect }: {
  pair: PicturePair; selected?: boolean; matched?: boolean; onSelect?: () => void;
}) {
  const { character } = pair;
  const { language } = useLocalization();
  const { pronounce, error, speaking, available } = useCharacterPronunciation(character);
  const { short } = useLayoutMetrics();
  const tl = language === 'tl';
  const size = short ? 44 : 62;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected, disabled: matched }}
      accessibilityLabel={tl ? `Pakinggan ang ${character.latinEquivalent}` : `Hear ${character.latinEquivalent}`}
      testID={`pair-sound-${character.id}`} disabled={matched}
      onPress={() => { pronounce(); onSelect?.(); }}
      style={[s.card, s.sound, selected && s.selected, matched && s.matched]}>
      <View style={s.line}>
        <GavinoGlyph source={character.imageAsset} style={{ width: size, height: size }} tintColor={Colors.textPrimary} />
        <AppIcon name={matched ? 'circleCheck' : 'sound'} color={matched ? 'success' : speaking ? 'accent' : 'primaryText'} size={20} />
      </View>
      {(error || !available) && <Text accessibilityRole="alert" style={s.error}>
        {tl ? 'Hindi tumugtog. Subukan muli.' : 'Could not play. Try again.'}
      </Text>}
    </Pressable>
  );
}

function Example({ pair, demo }: { pair: PicturePair; demo?: boolean }) {
  const { language } = useLocalization();
  const { width, short } = useLayoutMetrics();
  const tl = language === 'tl';
  return (
    <View style={[s.example, short && s.shortExample, width < 560 && s.stacked]}>
      <View style={[s.line, s.examplePair]}>
        <SoundCard pair={pair} />
        <AppIcon name="arrowRight" size={18} color="secondaryText" />
        <Picture pair={pair} spelling small={short || width < 380} />
      </View>
      <View style={s.description}>
        {demo ? (
          <Text style={s.body}>
            {tl ? 'Ang UNANG pantig ng ' : 'The FIRST syllable of '}
            <Text style={s.initial}>A</Text>raw{tl ? ' ay A. Itugma ang A sa larawan ng araw.' : ' is A. Match A to the sun.'}
          </Text>
        ) : <>
          <Text style={[s.body, short && { fontSize: 15 }]}>{pair.sentence}</Text>
          {!tl && <Text style={[s.translation, short && { fontSize: 14 }]}>{pair.translation}</Text>}
        </>}
      </View>
    </View>
  );
}

function Round({ pairs, onNext, last }: { pairs: PicturePair[]; onNext: () => void; last: boolean }) {
  const { language } = useLocalization();
  const tl = language === 'tl';
  const { short } = useLayoutMetrics();
  // A nonzero rotation keeps every picture away from its answer for groups of two or three.
  const [shift] = useState(() => 1 + Math.floor(Math.random() * (pairs.length - 1)));
  const [selected, setSelected] = useState<PicturePair>();
  const [matched, setMatched] = useState<PicturePair[]>([]);
  const [wrong, setWrong] = useState<PicturePair>();
  const done = matched.length === pairs.length;
  const action = last ? (tl ? 'Bumalik sa aralin' : 'Back to lesson') : (tl ? 'Susunod na pangkat' : 'Next round');

  function match(picture: PicturePair) {
    if (!selected || matched.includes(picture)) return;
    if (selected !== picture) {
      setWrong(picture);
      return;
    }
    setMatched([...matched, picture]);
    setWrong(undefined);
    setSelected(undefined);
  }

  if (done) return <>
    <Text accessibilityLiveRegion="polite" style={s.title}>{tl ? 'Tama ang lahat ng pares!' : 'All pairs matched!'}</Text>
    {pairs.map(pair => <Example key={pair.picture} pair={pair} />)}
    <AppButton label={action} accessibilityLabel={action} onPress={onNext} />
  </>;

  const prompt = wrong ? (tl ? 'Iba ang unang pantig. Subukan muli.' : 'Different first syllable. Try again.')
    : selected ? (tl ? 'Piliin ang katugmang larawan.' : 'Tap the matching picture.')
    : matched.length ? (tl ? 'Tama! Pumili ng isa pang simbolo.' : 'Correct! Tap another character.')
    : (tl ? 'Pumili ng simbolo at pakinggan ang tunog.' : 'Tap a character to hear its sound.');
  return <>
    <Text accessibilityLiveRegion="polite" style={[s.body, s.center, !!wrong && s.error]}>{prompt}</Text>
    {pairs.map((pair, i) => {
      const picture = pairs[(i + shift) % pairs.length];
      const paired = matched.includes(picture);
      return (
        <View key={pair.picture} style={s.row}>
          <SoundCard pair={pair} selected={selected === pair} matched={matched.includes(pair)}
            onSelect={() => { setSelected(pair); setWrong(undefined); }} />
          <Pressable accessibilityRole="button" accessibilityLabel={picture.word}
            testID={`pair-picture-${picture.character.id}`} disabled={!selected || paired}
            accessibilityState={{ disabled: !selected || paired }}
            style={[s.card, s.target, paired && s.matched, wrong === picture && s.wrong]}
            onPress={() => match(picture)}>
            <Picture pair={picture} small={short} />
            {paired && <View style={s.check}><AppIcon name="circleCheck" color="success" size={20} /></View>}
          </Pressable>
        </View>
      );
    })}
  </>;
}

export function PicturePractice({ category, onClose }: {
  category: PicturePair['character']['category']; onClose: () => void;
}) {
  const { language } = useLocalization();
  const { short } = useLayoutMetrics();
  const tl = language === 'tl';
  const [round, setRound] = useState(-1);
  const rounds = pictureRounds(category);
  const last = round === rounds.length - 1;
  const start = tl ? 'Simulan' : 'Start matching';
  return (
    <Modal visible onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      <SafeAreaView style={s.page}>
        <View style={s.header}>
          <Text style={s.title} accessibilityRole="header">
            {tl ? 'Gawain 5 · Itugma ang larawan' : 'Activity 5 · Picture pairs'}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel={tl ? 'Isara' : 'Close'} style={s.close} onPress={onClose}>
            <AppIcon name="close" size={24} />
          </Pressable>
        </View>
        <ScrollView key={round} contentContainerStyle={[s.content, short && round >= 0 && s.shortContent]}>
          {round < 0 ? <>
            <Text style={s.body}>
              {tl ? 'Pindutin ang simbolo para marinig ang tunog nito. Itugma ito sa larawan na ang pangalan ay nagsisimula sa tunog na iyon.'
                : 'Tap a Baybayin character to hear it. Then tap the picture whose Filipino name starts with that sound.'}
            </Text>
            <Text style={s.title}>{tl ? 'Halimbawa' : 'Example'}</Text>
            <Example pair={picturePairs[0]} demo />
            {category === 'katinig' && <Text style={s.body}>
              {tl ? 'Pareho ang UNANG pantig ng ' : 'Notice the same FIRST syllable in '}
              <Text style={s.initial}>MA</Text>ta{tl ? ' at ' : ' and '}<Text style={s.initial}>MA</Text>kadiyos.
            </Text>}
            <AppButton label={start} accessibilityLabel={start} onPress={() => setRound(0)} />
          </> : <Round pairs={rounds[round]} last={last} onNext={last ? onClose : () => setRound(round + 1)} />}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const ink = '#A53D0D';
const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: Colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, backgroundColor: Colors.surface },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  content: { flexGrow: 1, width: '100%', maxWidth: 660, alignSelf: 'center', justifyContent: 'center', padding: 14, gap: 12 },
  shortContent: { paddingVertical: 6, gap: 6 },
  title: { flexShrink: 1, fontFamily: FontFamily.rounded, fontSize: 19, fontWeight: '900', color: Colors.textPrimary },
  body: { fontFamily: FontFamily.rounded, fontSize: 17, fontWeight: '600', color: Colors.textPrimary },
  translation: { fontSize: 15, color: Colors.textSecondary },
  center: { textAlign: 'center' },
  picture: { alignItems: 'center', gap: 2 },
  word: { fontFamily: FontFamily.rounded, fontSize: 18, fontWeight: '800', color: Colors.textPrimary },
  initial: { color: ink, fontWeight: '900', textDecorationLine: 'underline' },
  line: { gap: 3, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  example: { flexDirection: 'row', gap: 12, padding: 12, backgroundColor: Colors.surface, borderRadius: Radius.lg, alignItems: 'center' },
  shortExample: { paddingVertical: 4, paddingHorizontal: 6, gap: 8 },
  stacked: { flexDirection: 'column' },
  examplePair: { gap: 6 },
  description: { flexShrink: 1, flexGrow: 1, gap: 4 },
  row: { flexDirection: 'row', gap: 16, justifyContent: 'center' },
  card: { alignItems: 'center', justifyContent: 'center', padding: 6, borderRadius: Radius.lg, backgroundColor: '#E5F4FF' },
  sound: { minWidth: 80, minHeight: 62 },
  target: { width: '52%', maxWidth: 230 },
  check: { position: 'absolute', right: 5, top: 5 },
  selected: { backgroundColor: '#FFCA73' },
  matched: { backgroundColor: '#D5F5DF' },
  wrong: { backgroundColor: '#FFDAD0' },
  error: { color: Colors.error },
});
