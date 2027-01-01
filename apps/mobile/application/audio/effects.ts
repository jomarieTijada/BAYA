import { startPlayback } from './driver';

const sounds = {
  correct: require('../../assets/effects/correct.wav'),
  incorrect: require('../../assets/effects/incorrect.wav'),
  next: require('../../assets/effects/next.wav'),
  canvas: require('../../assets/effects/canvas.wav'),
  star: require('../../assets/effects/star.wav'),
  achievement: require('../../assets/effects/achievement.wav'),
  finish: require('../../assets/effects/finish.wav'),
  module: require('../../assets/effects/module.wav'),
};

type Cue = keyof typeof sounds;
const recent = new Map<Cue, number>();

// Effects use independent players so feedback cannot stop a pronunciation.
export function playCue(cue: Cue) {
  const now = Date.now();
  if (now - (recent.get(cue) ?? -Infinity) < 180) return;
  recent.set(cue, now);
  let player: ReturnType<typeof startPlayback> | undefined;
  const dispose = () => {
    clearTimeout(timeout);
    try { player?.dispose(); } catch { /* The OS may have already released it. */ }
    player = undefined;
  };
  const timeout = setTimeout(dispose, 2500);
  try {
    player = startPlayback(sounds[cue], phase => {
      if (phase === 'ready' || phase === 'error') dispose();
    });
  } catch { dispose(); }
}
