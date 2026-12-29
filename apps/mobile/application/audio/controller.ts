import type { AudioSource } from 'expo-audio';
import type { PlaybackDriver, PlaybackPhase } from './types';

type Snapshot = { owner: symbol | null; id: string | null; phase: PlaybackPhase };
const idle: Snapshot = { owner: null, id: null, phase: 'ready' };
const loadTimeoutMs = 15000;

/** One active player. A new generation invalidates callbacks from the previous driver. */
export function createPronunciationController(driver: PlaybackDriver) {
  let snapshot = idle;
  let generation = 0;
  let active: ReturnType<PlaybackDriver> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();

  function publish(next: Snapshot) {
    snapshot = next;
    listeners.forEach(listener => listener());
  }

  function release() {
    generation++;
    clearTimeout(timer);
    const previous = active;
    active = undefined;
    previous?.dispose();
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    getSnapshot: () => snapshot,
    stop(owner?: symbol) {
      if (owner && snapshot.owner !== owner) return;
      release();
      publish(idle);
    },
    play(owner: symbol, id: string, source: AudioSource, onComplete?: () => void) {
      release();
      const current = generation;
      function update(phase: PlaybackPhase) {
        if (current !== generation) return;
        clearTimeout(timer);
        if (phase === 'loading') timer = setTimeout(() => update('error'), loadTimeoutMs);
        // Release first so a completion callback can start the next clip safely.
        if (phase === 'ready' || phase === 'error') release();
        if (snapshot.phase !== phase || snapshot.owner !== owner || snapshot.id !== id) {
          publish({ owner, id, phase });
        }
        if (phase === 'ready') onComplete?.();
      }
      update('loading');
      if (current !== generation) return;
      try {
        const resource = driver(source, update);
        if (current === generation) active = resource;
        else resource.dispose();
      } catch {
        update('error');
      }
    },
  };
}
