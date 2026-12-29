import { traditionalGroupForSyllable } from '../traditionalCharacters';
import { bayaAudio } from './manifest';

export type { BayaAudioEntry } from './manifest';

const byId = new Map(bayaAudio.map(entry => [entry.id, entry]));
export const recordingById = (id: string) => byId.get(id);
export const recordingsForGlyph = (id: string) => bayaAudio.filter(entry => entry.characterId === id);

// Only a whole-character reference can be played with a single unqualified button.
export const characterRecording = (id: string) =>
  bayaAudio.find(entry => entry.category === 'character' && entry.characterId === id);

export const characterVariantRecordings = (baseId: string) =>
  bayaAudio.filter(entry => entry.category === 'syllable' && entry.baseCharacterId === baseId);

export const combinedRecordingReview = [
  { id: 'baya-a-dara', spokenGroup: ['da', 'ra'], status: 'integrated' },
  { id: 'baya-e-dere', spokenGroup: ['de', 're'], status: 'integrated' },
  { id: 'baya-i-diri', spokenGroup: ['di', 'ri'], status: 'integrated' },
  { id: 'baya-o-doro', spokenGroup: ['do', 'ro'], status: 'needs-listening-validation' },
  { id: 'baya-u-duru', spokenGroup: ['du', 'ru'], status: 'needs-listening-validation' },
] as const;

// Shared glyphs do not imply interchangeable sounds. A quiz can explicitly
// request an approved D/R pair. Closed syllables and isolated E/I/O/U stay silent.
export function resolvePronunciation(syllable: string, allowCombined = false) {
  const sound = syllable.trim().toLowerCase();
  const group = traditionalGroupForSyllable(sound);
  const candidate = combinedRecordingReview.find(pair => pair.spokenGroup.some(value => value === sound));
  if (candidate) {
    const entry = allowCombined && candidate.status === 'integrated' ? recordingById(candidate.id) : undefined;
    return { entry, mode: entry ? 'combined' : 'unavailable', group, candidate } as const;
  }
  const entry = bayaAudio.find(item => item.label.toLowerCase() === sound && !item.label.includes('/'));
  return { entry, mode: entry ? 'specific' : 'unavailable', group } as const;
}
