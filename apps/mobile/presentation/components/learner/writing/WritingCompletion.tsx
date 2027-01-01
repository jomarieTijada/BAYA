import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors, FontFamily, Radius } from '../../../../constants/theme';
import { Text } from '../../../localization/components';
import { AppButton } from '../../ui/AppButton';
import { BayaDialog } from '../../ui/BayaDialog';
import { getConfidencePresentation } from './recognitionPresentation';

type Props = { confidence?: number; onRetry: () => void };

export function WritingCompletion({ confidence, onRetry }: Props) {
  const [confirm, setConfirm] = useState(false);
  const dismiss = () => setConfirm(false);
  return <View style={styles.panel} testID="writing-completion">
    <View style={styles.details} accessibilityLiveRegion="polite">
      <Text adjustsFontSizeToFit numberOfLines={1} style={styles.title}>Character complete!</Text>
      {confidence !== undefined && <>
        <Text verbatim style={styles.score}>{getConfidencePresentation(confidence).percentage}</Text>
        <Text style={styles.caption}>Recognition confidence</Text>
      </>}
      <AppButton compact pill fullWidth={false} label="Practice again" accessibilityLabel="Practice again"
        onPress={() => setConfirm(true)} style={styles.button} />
    </View>
    {confirm && <BayaDialog visible title="Retry this character?"
      description="This clears the canvas. Your two stars and last correct result will stay saved."
      primaryAction={{ label: 'Retry now', onPress: () => { dismiss(); onRetry(); } }}
      secondaryAction={{ label: 'Cancel', onPress: dismiss }} onDismiss={dismiss} />}
  </View>;
}

const styles = StyleSheet.create({
  panel: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(251,246,234,0.80)', borderWidth: 2,
    borderColor: Colors.progressTrack, borderRadius: Radius.xl, alignItems: 'center',
    justifyContent: 'center', paddingHorizontal: 10 },
  details: { alignItems: 'center', flexShrink: 1, minWidth: 0 },
  title: { fontFamily: FontFamily.rounded, color: Colors.primary, fontSize: 21, fontWeight: '900' },
  score: { fontFamily: FontFamily.rounded, color: Colors.success, fontSize: 32, fontWeight: '900' },
  caption: { color: Colors.textSecondary, fontSize: 12, fontWeight: '700', textAlign: 'center' },
  button: { marginTop: 8, minHeight: 40, height: 40 },
});
