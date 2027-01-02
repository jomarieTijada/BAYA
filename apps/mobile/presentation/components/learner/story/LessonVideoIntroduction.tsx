import { Text } from '../../../localization/components';
import React from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import type { VideoIntroduction } from '../../../../content/types';
import { Colors, FontFamily, Spacing } from '../../../../constants/theme';
import { BayaMascot } from '../../branding/BayaMascot';

export function LessonVideoIntroduction({ introduction, badge, visual, compact = false, landscapeCompact = false }: { introduction: VideoIntroduction; badge?: React.ReactNode; visual?: React.ReactNode; compact?: boolean; landscapeCompact?: boolean }) {
  const { width, height } = useWindowDimensions();
  const landscape = width > height;
  const [available, setAvailable] = React.useState({ width, height });
  const dense = landscapeCompact || (!!badge && !landscape && available.height < 520);
  const mascotSize = Math.floor(Math.min(440, available.width * (landscape ? 0.39 : 0.72),
    available.height * (landscape ? 0.86 : dense ? 0.36 : 0.5)));
  return <ScrollView style={styles.slide} onLayout={({ nativeEvent: { layout } }) => {
    if (layout.width && layout.height) setAvailable({ width: layout.width, height: layout.height });
  }} contentContainerStyle={[styles.introduction, compact && styles.compact, dense && styles.landscape]} testID="lesson-video-introduction">
    <View style={[styles.content, !landscape && styles.portrait]}>
      <View style={[landscape ? styles.copy : styles.portraitCopy, dense && styles.tightCopy]}>
        {badge}
        <Text accessibilityRole="header" style={[styles.title, compact && styles.titleCompact, dense && styles.titleLandscape]}>{introduction.title}</Text>
        <Text style={[styles.body, compact && styles.bodyCompact, dense && styles.bodyLandscape]}>{introduction.body}</Text>
      </View>
      {visual ? <View style={{ width: Math.min(200, mascotSize) }}>{visual}</View> : <View style={[styles.mascot, { width: mascotSize, height: mascotSize * 0.92, paddingTop: mascotSize * 0.1 }]}>
        <BayaMascot decorative size={mascotSize} state="wave" autoplay={process.env.NODE_ENV !== 'test'} />
      </View>}
    </View>
  </ScrollView>;
}

const styles = StyleSheet.create({
  slide: { flex: 1, minHeight: 0 },
  introduction: { padding: Spacing.lg, flexGrow: 1, justifyContent: 'center', alignItems: 'center' },
  compact: { padding: Spacing.md },
  landscape: { paddingVertical: Spacing.xs },
  content: { flexDirection: 'row', alignItems: 'center', gap: 24, maxWidth: 1040, width: '100%' },
  portrait: { flexDirection: 'column', gap: 16 },
  copy: { flex: 1, minWidth: 0, gap: 14 },
  tightCopy: { gap: 6 },
  portraitCopy: { gap: 12, width: '100%' },
  mascot: { justifyContent: 'center', alignItems: 'center', flexShrink: 0 },
  title: { fontFamily: FontFamily.rounded, fontWeight: '900', color: Colors.accent, fontSize: 42, lineHeight: 50, textAlign: 'left' },
  titleCompact: { fontSize: 28, lineHeight: 34 },
  titleLandscape: { fontSize: 24, lineHeight: 29 },
  body: { fontFamily: FontFamily.body, fontWeight: '500', color: '#342214', fontSize: 22, lineHeight: 34, textAlign: 'left' },
  bodyCompact: { fontSize: 18, lineHeight: 28 },
  bodyLandscape: { fontSize: 16, lineHeight: 21 },
});
