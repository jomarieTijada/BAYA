import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import { playRecording, pronunciation } from '../../application/audio/playback';
import type { BayaAudioEntry } from '../../content/audio';
import { useLocalization } from '../localization/LocalizationProvider';

export function usePronunciation(entry?: BayaAudioEntry) {
  const [owner] = useState(() => Symbol('pronunciation'));
  const { language } = useLocalization();
  const snapshot = useSyncExternalStore(pronunciation.subscribe, pronunciation.getSnapshot, pronunciation.getSnapshot);
  const stop = useCallback(() => pronunciation.stop(owner), [owner]);
  const phase = snapshot.owner === owner && snapshot.id === entry?.id ? snapshot.phase : 'ready';

  useEffect(() => stop, [entry?.id, language, stop]);
  const active = phase === 'loading' || phase === 'playing';
  useEffect(() => {
    if (!active) return;
    const app = AppState.addEventListener('change', state => { if (state !== 'active') stop(); });
    const web = Platform.OS === 'web' && typeof document !== 'undefined';
    const hidden = () => { if (document.hidden) stop(); };
    if (web) document.addEventListener('visibilitychange', hidden);
    return () => {
      app.remove();
      if (web) document.removeEventListener('visibilitychange', hidden);
    };
  }, [active, stop]);

  return {
    phase,
    speaking: phase === 'playing',
    loading: phase === 'loading',
    error: phase === 'error',
    available: !!entry,
    pronounce: () => { if (entry) playRecording(owner, entry); },
    stop,
  };
}
