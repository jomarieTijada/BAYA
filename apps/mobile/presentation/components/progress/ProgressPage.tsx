import { useLayoutMetrics } from '../../hooks/useLayoutMetrics';
import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LearnerPageHeader } from '../learner/LearnerPageHeader';
import { Text } from '../../localization/components';
import { Colors, FontFamily, Shadows } from '../../../constants/theme';

export function ProgressPage({ title, subtitle, onBack, action, compact = false, children }: React.PropsWithChildren<{
  compact?: boolean; title: string; subtitle?: string; onBack: () => void; action?: React.ReactNode;
}>) {
  const { inset, gap, body } = useLayoutMetrics();
  return <SafeAreaView style={p.screen}>
    <LearnerPageHeader title={title} onBack={onBack} action={action} testID="progress-page-header" />
    <ScrollView contentContainerStyle={[p.page, { padding: compact ? gap : inset, gap }]}>
      {!!subtitle && <Text style={[p.text, { fontSize: body, lineHeight: body + 5 }]}>{subtitle}</Text>}
      {children}
    </ScrollView>
  </SafeAreaView>;
}
export const p = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  page: { flexGrow: 1, padding: 28, gap: 22, width: '100%', maxWidth: 1700, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 26, marginBottom: 20 },
  title: { fontFamily: FontFamily.rounded, fontWeight: '800', fontSize: 32, color: Colors.textPrimary },
  subtitle: { fontFamily: FontFamily.body, fontSize: 20, color: Colors.textMuted, marginTop: 3 },
  card: { ...Shadows.card, borderWidth: 1.5, borderColor: Colors.border, backgroundColor: Colors.surface, borderRadius: 18, padding: 14 },
  text: { fontFamily: FontFamily.body, color: Colors.textSecondary, fontSize: 15 },
  name: { fontFamily: FontFamily.rounded, fontWeight: '800', color: Colors.textPrimary, fontSize: 19 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
});
