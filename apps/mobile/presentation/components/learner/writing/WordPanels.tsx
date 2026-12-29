import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { type Copy, styles } from './WordControls';
import { AppIcon } from '../../ui/AppIcon';
import { BayaMascot } from '../../branding/BayaMascot';
import { GavinoGlyph } from '../../ui/GavinoGlyph';
import { getBaybayinTracingGuide } from '../../../../content/baybayinTracingGuides';
import { resolvePronunciation } from '../../../../content/audio';
import { PronunciationButton } from '../../../audio/PronunciationButton';
import { token } from '../../../../application/wordRecognition/language';
import type { wordGuide } from '../../../../application/wordRecognition/notebook';
import { type feedback, message } from '../../../../application/wordRecognition/feedback';
import { WordDiagnostics, type WordCheck } from '../../../wordRecognition/WordDiagnostics';
import { Colors } from '../../../../constants/theme';

const colors = [
  ['#FFF0C1', '#F5C356', '#8F4906'],
  ['#DAEFFF', '#8DCCF9', '#124F83'],
  ['#DCF7EB', '#8AD7B6', '#155F49'],
  ['#EFE6FF', '#C8AEFA', '#593095'],
  ['#FFE4DC', '#FFB299', '#933E24'],
];

type GuideProps = {
  dense: boolean;
  guide: ReturnType<typeof wordGuide>;
  title: string;
  copy: Copy;
  active?: number;
  matched: number[];
  issues: number[];
};

// Only the current word is supplied. Opening, exploring or closing the
// guide cannot change the exercise, selection or ink on the canvas.
export function WordGuide({ dense, guide, title, copy, active, matched, issues }: GuideProps) {
  const glyphSize = dense ? 54 : 78;
  const owlSize = dense ? 66 : 84;
  return (
    <ScrollView testID="word-guide" contentContainerStyle={{ gap: dense ? 10 : 16 }}>
      <View style={panel.intro}>
        <View style={[panel.owl, { width: owlSize, height: owlSize }]}>
          <BayaMascot decorative state="wave" loop={false} crop="upperBody" size={owlSize} />
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <View style={[styles.row, { gap: 4 }]}>
            <AppIcon name="lessons" color="accent" size={16} />
            <Text style={panel.kicker}>{copy('WORD GUIDE', 'GABAY')}</Text>
          </View>
          <Text style={[styles.heading, { fontSize: dense ? 25 : 30 }]}>{title}</Text>
        </View>
        <View style={panel.sounds}>
          <Text style={[styles.caption, { color: '#8F4906', fontSize: dense ? 16 : 19 }]}>
            {guide.pantig}
          </Text>
        </View>
      </View>
      <View style={panel.cards}>
        {guide.units.map(({ id, sound, modifier, baseLabel }, i) => {
          const audio = resolvePronunciation(sound, true).entry;
          const detail =
            modifier === 'above'
              ? baseLabel + copy(' + upper kudlit', ' + kudlit sa itaas')
              : modifier === 'below'
                ? baseLabel + copy(' + lower kudlit', ' + kudlit sa ibaba')
                : modifier === 'virama'
                  ? baseLabel + ' + kudlit (X)'
                  : modifier === 'not_applicable'
                    ? copy('Vowel', 'Patinig')
                    : copy('Base letter', 'Batayang titik');
          const [backgroundColor, edge, color] = colors[i % colors.length];
          const done = matched.includes(i);
          const borderColor = issues.includes(i)
            ? Colors.error
            : done
              ? Colors.success
              : active === i
                ? Colors.accent
                : edge;
          return (
            <View key={i} style={[panel.unit, { backgroundColor, borderColor }]}>
              <View style={[panel.num, { backgroundColor: done ? '#FFFFFF' : edge }]}>
                {done ? (
                  <AppIcon name="check" color="success" size={16} />
                ) : (
                  <Text style={styles.caption}>{i + 1}</Text>
                )}
              </View>
              <View style={[panel.glyph, { marginTop: guide.units.length > 3 ? 12 : 0 }]}>
                <GavinoGlyph
                  testID="guide-glyph"
                  source={getBaybayinTracingGuide(id)}
                  style={{ width: glyphSize, height: glyphSize }}
                />
              </View>
              <Text style={[styles.heading, { fontSize: dense ? 21 : 25, color }]}>
                {sound.toUpperCase()}
              </Text>
              <Text
                style={[styles.body, { fontSize: dense ? 13 : 15, color, textAlign: 'center', flexGrow: 1 }]}
              >
                {detail}
              </Text>
              {!!audio && <PronunciationButton iconOnly audioId={audio.id} label={audio.label} />}
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

export type Reading = { tokens: readonly string[]; unicode: string; latin?: string };
export function Readout({ reading }: { reading: Reading }) {
  return (
    <View style={{ alignItems: 'center', gap: 8 }}>
      <View
        accessible
        accessibilityLabel={reading.unicode}
        style={[styles.row, { flexWrap: 'wrap', justifyContent: 'center' }]}
      >
        {reading.tokens.map((id, i) => (
          <GavinoGlyph key={i} source={getBaybayinTracingGuide(id)} style={{ width: 38, height: 38 }} />
        ))}
      </View>
      <Text style={[styles.caption, { color: '#145642' }]}>
        {reading.tokens.map((id) => token(id).displayLabel).join(' · ')}
      </Text>
      {!!reading.latin && (
        <Text style={[styles.heading, { fontSize: 20, textAlign: 'center' }]}>{reading.latin}</Text>
      )}
    </View>
  );
}

type ResultProps = {
  copy: Copy;
  language: 'en' | 'tl';
  notice: ReturnType<typeof feedback> | null;
  reading: Reading | null;
  title: string;
  detail: string;
  check: WordCheck | null;
  size: number;
  success: boolean;
};
export function WordResults({
  copy,
  language,
  title,
  detail,
  notice,
  reading,
  check,
  size,
  success,
}: ResultProps) {
  return (
    <>
      <View style={[styles.row, { paddingBottom: 14, borderBottomWidth: 1, borderColor: '#EDE6DA' }]}>
        <View style={panel.star}>
          <AppIcon name="star" color="accent" size={22} />
        </View>
        <Text style={[styles.heading, { fontSize: 20 }]}>{copy('Your writing', 'Iyong sulat')}</Text>
      </View>
      <ScrollView contentContainerStyle={{ gap: 14, paddingVertical: 16, flexGrow: 1 }}>
        <View accessibilityLiveRegion="polite" style={{ gap: 12 }}>
          <Text style={[styles.heading, { textAlign: 'center' }]}>{title}</Text>
          <View style={[panel.note, !!reading && panel.good]}>
            {!!reading && <Readout reading={reading} />}
            {!!detail && <Text style={[styles.body, { textAlign: 'center' }]}>{detail}</Text>}
            {!!notice &&
              Object.entries(notice.fields).map(([i, reason]) => (
                <Text key={i} style={styles.body}>
                  {Number(i) + 1}. {message(reason, language)}
                </Text>
              ))}
          </View>
        </View>
        {check && <WordDiagnostics check={check} language={language} />}
        {size > 0 && (
          <View
            style={{
              flex: 1,
              alignItems: 'center',
              justifyContent: 'flex-end',
              minHeight: size * 0.8,
              overflow: 'hidden',
            }}
          >
            <BayaMascot decorative crop="upperBody" size={size} state={success ? 'wave' : 'ambient'} />
          </View>
        )}
      </ScrollView>
    </>
  );
}
const panel = StyleSheet.create({
  intro: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, paddingRight: 52 },
  owl: { backgroundColor: '#FFE59A', borderRadius: 48, overflow: 'hidden' },
  kicker: { ...styles.caption, letterSpacing: 1.3, fontSize: 12, color: '#A44609' },
  sounds: { borderRadius: 14, backgroundColor: '#FFF2C8', paddingHorizontal: 12, paddingVertical: 7 },
  cards: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  unit: {
    flexGrow: 1,
    flexBasis: 90,
    maxWidth: 245,
    alignItems: 'center',
    paddingHorizontal: 5,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1.5,
    borderBottomWidth: 4,
    gap: 3,
  },
  num: {
    position: 'absolute',
    left: 7,
    top: 7,
    width: 24,
    height: 24,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  glyph: { padding: 5, borderRadius: 22, backgroundColor: '#FFFFFF' },
  star: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    height: 40,
    width: 40,
    backgroundColor: '#FFEDD6',
  },
  note: {
    backgroundColor: '#FFFAF0',
    padding: 14,
    borderRadius: 18,
    gap: 12,
    borderWidth: 1,
    borderColor: '#F3E3C8',
  },
  good: { backgroundColor: '#EEFCF6', borderColor: '#9DE9CA' },
});
