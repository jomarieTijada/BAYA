import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { parts, type Item } from '../../../../application/wordLevel/items';
import { Colors, FontFamily } from '../../../../constants/theme';
import { useLayoutMetrics } from '../../../hooks/useLayoutMetrics';
import { useLocalization } from '../../../localization/LocalizationProvider';
import { BayaMascot } from '../../branding/BayaMascot';
import { AppIcon } from '../../ui/AppIcon';
import { StorybookTopicLayout } from '../story/StorybookTopicLayout';
import { storyTextSegments } from '../story/storyText';
import { Model, Reference } from './Cards';

export function ExamplePage({ item, title, message }: { item: Item; title?: string; message: string }) {
  const { language } = useLocalization();
  const { compact, width, height, body } = useLayoutMetrics();
  const [expanded, setExpanded] = useState(false);
  const [space, setSpace] = useState(0);
  const pause = item.kind === 'break';
  const tl = language === 'tl';
  const enlarge = tl ? 'Palakihin ang larawan' : 'Enlarge diagram';
  const terms = [item.target, ...parts(item.target).map(p => p.sound),
    'pantig', 'syllable', 'syllables', 'kudlit', 'Baybayin', 'X'];
  const fontSize = compact ? body + 1 : 20;
  const owl = Math.min(compact ? 182 : 250, width > height ? width * .35 : width * .6, Math.floor(space / .65));
  return (
    <StorybookTopicLayout compactSpread={compact} readingLayout visualAspectRatio={4 / 3}
      visual={
        <Reference>
          {pause ? <BayaMascot decorative state="wave" loop={false} crop="upperBody" size={130} /> : <>
            <Model target={item.target} compact={compact} diagram />
            <Pressable accessibilityRole="button" accessibilityLabel={enlarge} hitSlop={5}
              style={styles.zoom} onPress={() => setExpanded(true)}>
              <AppIcon name="search" size={15} />
              <Text style={styles.label}>{enlarge}</Text>
            </Pressable>
            {expanded && (
              <Modal visible onRequestClose={() => setExpanded(false)} supportedOrientations={['portrait', 'landscape']}>
                <View style={styles.viewer}>
                  <Model target={item.target} enlarged />
                  <Pressable accessibilityRole="button" accessibilityLabel={tl ? 'Isara' : 'Close'}
                    style={styles.close} onPress={() => setExpanded(false)}>
                    <AppIcon name="close" size={26} />
                  </Pressable>
                </View>
              </Modal>
            )}
          </>}
        </Reference>
      }
      content={() => (
        <View testID="story-content" accessibilityLiveRegion="polite" style={[styles.copy, { paddingTop: compact ? 4 : 18 }]}>
          {title && <Text style={[styles.title, { fontSize: fontSize + 4 }]}>{title}</Text>}
          <Text style={[styles.body, { fontSize, lineHeight: Math.round(fontSize * 1.38) }]}>
            {storyTextSegments(message, terms).map((part, i) => part.highlighted
              ? <Text key={i} style={styles.highlight}>{part.text}</Text> : part.text)}
          </Text>
          {!pause && <View style={styles.owl} onLayout={e => setSpace(e.nativeEvent.layout.height)}>
            {owl > 0 && (
              <View style={{ height: owl * .65, overflow: 'hidden' }}>
                <BayaMascot decorative state="wave" loop={false} crop="upperBody" size={owl} />
              </View>
            )}
          </View>}
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  copy: { flex: 1, paddingHorizontal: 6, gap: 4, justifyContent: 'center' },
  title: { fontFamily: FontFamily.rounded, color: Colors.textPrimary, fontWeight: '900' },
  body: { fontFamily: FontFamily.rounded, color: '#342214', fontWeight: '600' },
  highlight: { color: '#B74912', fontWeight: '900' },
  owl: { flex: 1, minHeight: 0, alignItems: 'flex-end', justifyContent: 'flex-end', overflow: 'hidden' },
  zoom: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 30 },
  label: { fontFamily: FontFamily.rounded, color: Colors.textPrimary, fontSize: 14, fontWeight: '600' },
  viewer: { flex: 1, justifyContent: 'center', paddingHorizontal: 24, backgroundColor: '#FFFDF7' },
  close: { position: 'absolute', top: 8, right: 8, padding: 12 },
});
