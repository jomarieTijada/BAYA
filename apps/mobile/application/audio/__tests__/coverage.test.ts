import { recordingsForGlyph, resolvePronunciation } from '../../../content/audio';
import { lessonCharacters } from '../../../content/baybayinCharactersData';
import { syllables, vocabulary } from '../../../content/wordLevel';

it('maps every lesson glyph to its own clips in reading order', () => {
  for (const character of lessonCharacters) {
    const id = character.id;
    const expected = 'form' in character && (character.form.position === 'virama' || id === 'do_du')
      ? []
      : id === 'de_di' ? ['de / re', 'di / ri']
      : ['da_ra', 'e_i', 'o_u'].includes(id) ? [id.replace('_', ' / ')]
      : id.split('_');
    const clips = recordingsForGlyph(id);
    expect(clips.map(clip => clip.label.toLowerCase())).toEqual(expected);
    for (const clip of clips) {
      const file = clip.sourcePath.split('/').pop()!.split('-')[0].toLowerCase();
      const stem = clip.label.toLowerCase().replace(' / ', id === 'e_i' || id === 'o_u' ? 'o' : '');
      expect(file).toBe(stem);
      expect(clip.id).toBe('baya-' + (['a', 'e_i', 'o_u'].includes(id) ? 'vowel' : stem.slice(-1)) + '-' + stem);
    }
  }
});

it('limits Pantig and Salita examples to exact sounds and never substitutes a base for a final', () => {
  const segments = [
    ...Object.entries(syllables).map(([sound, ids]) => [sound, ...ids]),
    ...Object.values(vocabulary).flatMap(word => [...word.parts]),
  ];
  for (const [sound, ...ids] of segments) {
    const clip = resolvePronunciation(sound).entry;
    if (ids.length > 1 || ['I', 'U', 'DA'].includes(sound)) {
      expect(clip).toBeUndefined();
    } else {
      expect(clip?.characterId).toBe(ids[0]);
      expect(clip?.label.toUpperCase()).toBe(sound);
    }
  }
  for (const sound of ['', ' ', 'e', 'o', 'b', 'ng', 'd', 'r', 'dara', 'dere', 'diri']) {
    expect(resolvePronunciation(sound, true).entry).toBeUndefined();
  }
});
