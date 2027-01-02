import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import { playRecording, pronunciation } from '../../application/audio/playback';
import type { BayaAudioEntry } from '../../content/audio';
import { useLocalization } from '../localization/LocalizationProvider';

export function usePronunciation(entry?: BayaAudioEntry | BayaAudioEntry[]) {
  const clips = Array.isArray(entry) ? entry : entry ? [entry] : [];
  const key = clips.map(clip => clip.id).join(',');
  const [owner] = useState(() => Symbol('pronunciation'));
  const { language } = useLocalization();
  const snapshot = useSyncExternalStore(pronunciation.subscribe, pronunciation.getSnapshot, pronunciation.getSnapshot);
  const stop = useCallback(() => pronunciation.stop(owner), [owner]);
  const phase = snapshot.owner === owner && clips.some(clip => clip.id === snapshot.id) ? snapshot.phase : 'ready';

  useEffect(() => stop, [key, language, stop]);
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

  // Only a natural finish continues a word. Replays, navigation and other
  // speakers cancel the current clip through the shared playback controller.
  function playAt(index: number) {
    const clip = clips[index];
    if (clip) playRecording(owner, clip, () => playAt(index + 1));
  }

  return {
    phase,
    speaking: phase === 'playing',
    loading: phase === 'loading',
    error: phase === 'error',
    available: clips.length > 0,
    pronounce: () => playAt(0),
    stop,
  };
}
