import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Radius, Spacing } from '../../../../constants/theme';

export function GlyphCard({ compact, children }: { compact: boolean; children: React.ReactNode }) {
  return (
    <View style={[styles.glyphCard, compact && styles.glyphCardCompact]}>
      <View style={styles.glyphFrame}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  glyphCard: { flex: 1, minHeight: 0, padding: Spacing.md, width: '100%' },
  glyphCardCompact: { padding: Spacing.sm },
  glyphFrame: { alignItems: 'center', backgroundColor: '#FFF2DA', borderRadius: Radius.lg, flex: 1, justifyContent: 'center', minHeight: 0, overflow: 'hidden', width: '100%' },
});
