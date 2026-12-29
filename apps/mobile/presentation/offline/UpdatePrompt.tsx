import React, { useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { installUpdate } from '../../application/offline/installation';
import type { OfflineState } from '../../application/offline/package';
import { Colors } from '../../constants/theme';
import { BayaDialog } from '../components/ui/BayaDialog';
import { Text } from '../localization/components';

function failureMessage(error: string) {
  switch (error) {
    case 'STORAGE_FULL': return 'Not enough storage. Free some device space and retry. Your learning progress is safe.';
    case 'OTHER_WINDOWS': return 'Close your other BAYA tabs and windows, then retry here.';
    case 'ACTIVATION_TIMEOUT': return 'Close and reopen BAYA to finish the update.';
    default: return 'The update stopped. Check your connection and retry. Your saved progress is safe.';
  }
}

export function UpdatePrompt({ worker, later, onBusy }: {
  worker: ServiceWorker; later(): void; onBusy(busy: boolean): void;
}) {
  const locked = useRef(false);
  const [progress, setProgress] = useState<OfflineState>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const start = async () => {
    if (locked.current) return;
    locked.current = true;
    setProgress(undefined);
    setError('');
    setBusy(true);
    onBusy(true);
    try {
      await installUpdate(worker, setProgress);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'INCOMPLETE');
      setBusy(false);
      onBusy(false);
      locked.current = false;
    }
  };
  const percent = progress?.totalBytes ? Math.floor(100 * progress.verifiedBytes / progress.totalBytes) : 0;
  const title = error ? 'Update paused' : busy ? 'Downloading update' : 'Update available';
  return <BayaDialog visible title={title} variant="information" icon="sync"
    description={error ? failureMessage(error) : busy ? 'Checking files before restarting BAYA…'
      : 'Download the latest version and restart BAYA? Your saved progress will stay on this device.'}
    onDismiss={busy ? undefined : later}
    primaryAction={{ label: error ? 'RETRY' : 'UPDATE NOW', loading: busy, onPress: start }}
    secondaryAction={busy ? undefined : { label: 'LATER', onPress: later }}>
    {busy && (progress?.totalBytes ? <View style={{ gap: 6 }}>
      <View accessibilityRole="progressbar" accessibilityLabel={title} accessibilityValue={{ min: 0, max: 100, now: percent }}
        style={{ backgroundColor: '#F4E5D5', height: 12, borderRadius: 6, overflow: 'hidden' }}>
        <View style={{ width: `${percent}%`, backgroundColor: Colors.accent, height: 12 }} />
      </View>
      <Text style={{ textAlign: 'center', fontWeight: '700' }}>{`${percent}%`}</Text>
    </View> : <ActivityIndicator color={Colors.accent} />)}
  </BayaDialog>;
}
