import React, { useState } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useRouter } from 'expo-router';
import { Colors, FontFamily } from '../../../../constants/theme';
import { stories } from '../../../../content/adventureStories';
import { Pressable, Text } from '../../../localization/components';
import { useLocalization } from '../../../localization/LocalizationProvider';
import { AppIcon } from '../../ui/AppIcon';
import { BackButton } from '../../ui/BackButton';
import { LearnerAppShell } from '../LearnerAppShell';
import { openLearnerSettings } from '../settings/LearnerSettingsOverlay';

export const scenarios = [
  { story: 2, title: 'Kindness', action: 'Help a classmate', value: 'Mabait', cover: 0 },
  { story: 1, title: 'Respect', action: 'Use polite words', value: 'Magalang', cover: 0 },
  { story: 3, title: 'Honesty', action: 'Tell the truth', value: 'Tapat', cover: 1 },
  { story: 0, title: 'Diligence', action: 'Make your bed', value: 'Masipag', cover: 0 },
  { story: 4, title: 'Responsibility', action: 'Get ready for tomorrow', value: 'Handa', cover: 0 },
];

function Landscape() {
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>
    <Svg width="100%" height="100%" viewBox="0 0 900 400" preserveAspectRatio="none">
      <Defs><LinearGradient id="sky" x1="0%" y1="0%" x2="0%" y2="100%">
        <Stop offset="0" stopColor="#D7F4FF" /><Stop offset=".55" stopColor="#D3F9EE" /><Stop offset="1" stopColor="#B6EC99" />
      </LinearGradient></Defs>
      <Rect width="900" height="400" fill="url(#sky)" />
      <Circle cx="119" cy="13" r="9" fill="#FFD45A" stroke="#FFE998" strokeWidth="3" />
      <Path fill="#FFFFFF" opacity=".85" d="M58 43 Q64 22 82 30 Q96 13 116 28 Q134 21 142 43 Z M690 58 Q703 28 728 40 Q748 20 775 44 Q795 34 800 58 Z" />
      <Path fill="#A1E587" d="M0 320 Q180 274 403 323 T900 301 V400 H0Z" />
      <Path fill="#81D665" d="M0 348 Q250 308 441 355 T900 329 V400 H0Z" />
      {Array.from({length:14}, (_, i) => <Rect key={i} x={10+i*67} y="337" width="14" height="58" rx="3" fill="#DCC284" />)}
      <Path stroke="#BE9D5B" strokeWidth="9" d="M10 366H890 M10 388H890" />
    </Svg>
  </View>;
}

type Props = { positions: Record<number, number>; onSelect: (story: number) => void };

export function ScenarioPicker({ positions, onSelect }: Props) {
  const router = useRouter();
  const [{width, height}, measure] = useState({width: 800, height: 320});
  const small = height < 370;
  const gap = small ? 10 : 17;
  const cardWidth = Math.min(440, (width - 3 * gap) / (width < 540 ? 1.1 : width < 720 ? 2.1 : 2.9));
  return <LearnerAppShell activeRoute="/learner/lessons" backgroundColor="#D7F4FF">
    <View style={styles.screen} onLayout={e => measure(e.nativeEvent.layout)}>
      <Landscape />
      <View style={[styles.header, {paddingVertical: small ? 5 : 14}]}>
        <BackButton size="landscape" accessibilityLabel="Back" onPress={() => router.dismissTo('/learner/home')} />
        <View style={styles.heading}>
          <Text accessibilityRole="header" style={[styles.title, {fontSize: small ? 20 : 27}]}>Choose a Scenario</Text>
          <Text style={[styles.subtitle, {fontSize: small ? 12 : 16}]}>Pick a value scenario and continue your learning adventure.</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={openLearnerSettings} style={styles.settings}>
          <AppIcon name="settings" color="accent" size={21} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        <ScrollView horizontal snapToInterval={cardWidth + gap} decelerationRate="fast"
          contentContainerStyle={{ gap, paddingHorizontal: gap, alignItems: 'center', paddingVertical: small ? 5 : 16 }}>
          {scenarios.map(item => <ScenarioCard key={item.story} item={item} width={cardWidth}
            height={Math.min(470, Math.max(202, height - (small ? 74 : 116)))}
            position={positions[item.story] ?? 0} onPress={() => onSelect(item.story)} />)}
        </ScrollView>
      </ScrollView>
    </View>
  </LearnerAppShell>;
}

function ScenarioCard({ item, position, width, height, onPress }: {
  item: typeof scenarios[number]; position: number; width: number; height: number; onPress: () => void;
}) {
  const { text } = useLocalization();
  const story = stories[item.story];
  const compact = height < 300;
  const coverHeight = Math.max(56, Math.min(width * .52, height - (compact ? 146 : 207)));
  const imageHeight = Math.max(coverHeight, (width - (compact ? 19 : 31)) * .72);
  const done = position < 0;
  const steps = story.pages.flatMap(page => page.word ? [false, true] : [false]);
  const count = steps.filter(Boolean).length;
  const completed = done ? count : steps.slice(0, position).filter(Boolean).length;
  return <Pressable accessibilityRole="button" testID={'topic-card-story-' + (item.story + 1)}
    onPress={onPress} style={({pressed}) => [styles.card, {width, minHeight: height, padding: compact ? 7 : 13,
      gap: compact ? 3 : 7, opacity: pressed ? .84 : 1}]}>
    <View style={[styles.cover, {height: coverHeight}]}>
      <Image source={story.pages[item.cover].image} testID={'scenario-art-' + item.story} resizeMode="cover"
        style={{width: '100%', height: imageHeight, top: (coverHeight - imageHeight) * (item.story === 3 ? .26 : .36)}} />
    </View>
    <Text style={[styles.title, {fontSize: compact ? 18 : 23}]}>{item.title}</Text>
    <Text style={[styles.subtitle, {fontSize: compact ? 13 : 16}]}>{item.action}</Text>
    <Text verbatim style={styles.badge}>{text('Current: {value}').replace('{value}', item.value)}</Text>
    <View style={styles.dots} accessibilityLabel={completed + ' / ' + count}>
      {Array.from({length: count}, (_, i) => <View key={i} style={[styles.dot, i < completed && styles.earned]} />)}
    </View>
    <View style={[styles.button, {minHeight: compact ? 34 : 44}]}>
      <Text style={styles.label}>{done ? 'Play again' : 'Continue'}</Text>
      <AppIcon name="chevronRight" color="onPrimary" size={17} />
    </View>
  </Pressable>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { flexGrow: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 8 },
  heading: { flex: 1, alignItems: 'center' },
  title: { fontFamily: FontFamily.rounded, fontWeight: '900', color: '#321B12', textAlign: 'center' },
  subtitle: { color: Colors.textSecondary, textAlign: 'center', fontWeight: '600' },
  settings: { width: 38, height: 38, borderRadius: 20, backgroundColor: Colors.surface, borderColor: Colors.border,
    borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: 22, backgroundColor: Colors.surface, borderColor: '#FFDAB2', borderWidth: 2.5,
    alignItems: 'center', justifyContent: 'space-between' },
  cover: { width: '100%', overflow: 'hidden', borderRadius: 14, backgroundColor: '#FFF4EA' },
  badge: { borderRadius: 18, backgroundColor: '#FFF4E2', borderColor: '#FFD3A5', borderWidth: 1,
    paddingVertical: 3, paddingHorizontal: 10, color: '#AF4200', fontSize: 12, fontWeight: '700' },
  dots: { flexDirection: 'row', gap: 7, paddingVertical: 3 },
  dot: { width: 11, height: 11, borderRadius: 6, backgroundColor: '#FFD6A6' },
  earned: { backgroundColor: Colors.accent },
  button: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', flexDirection: 'row',
    gap: 6, borderRadius: 15, backgroundColor: Colors.accent },
  label: { color: Colors.surface, fontFamily: FontFamily.rounded, fontSize: 16, fontWeight: '900' },
});
