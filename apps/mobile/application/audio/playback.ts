import { previewLessons } from '../../constants/lessonPolicy';
import type { BayaAudioEntry } from '../../content/audio';
import { recordAudioCompletion } from '../achievements/service';
import { localLearnerService } from '../services/localLearnerService';
import { createPronunciationController } from './controller';
import { startPlayback } from './driver';

export const pronunciation = createPronunciationController(startPlayback);

export function playRecording(owner: symbol, entry: BayaAudioEntry, onComplete?: () => void) {
  // Capture ownership at the tap, without delaying the browser's play gesture.
  const learner = localLearnerService.getActiveLearner().catch(error => {
    console.warn('[BAYA achievements] Could not identify playback owner.', error);
    return null;
  });
  pronunciation.play(owner, entry.id, entry.source, () => {
    onComplete?.();
    if (previewLessons) return;
    void learner
      .then(profile => profile && recordAudioCompletion(profile.profile_id, entry.id))
      .catch(error => console.warn('[BAYA achievements] Audio evidence could not be saved.', error));
  });
}
