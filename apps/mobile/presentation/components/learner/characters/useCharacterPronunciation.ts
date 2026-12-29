import type { BaybayinCharacter } from '../../../../content/baybayinCharactersData';
import { characterRecording } from '../../../../content/audio';
import { usePronunciation } from '../../../audio/usePronunciation';

export function useCharacterPronunciation(character: Pick<BaybayinCharacter, 'id'>) {
  return usePronunciation(characterRecording(character.id));
}
