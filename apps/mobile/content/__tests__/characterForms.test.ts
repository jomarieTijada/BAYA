import { characterRecording, characterVariantRecordings } from '../audio';
import { token, tokenizeBaybayin } from '../../application/wordRecognition/language';
import { BAYA_CLASS_LABELS, expectedAuxiliary } from '../../ml/bayaClassLabels';
import history from '../../ml/bayaQuizHistory.json';
import { lessonCharacters, modifiedTopics } from '../baybayinCharactersData';
import { getWritingTopic, writingTopics } from '../writingLessonData';
import { glyphAsset, glyphClass } from '../characterActivities';
import { topicCheckpoints } from '../characterActivities/checkpoints';
import { writingClassId } from '../writingMastery';

it('covers exactly the 59 V6 targets with a one-to-one lesson, glyph and exercise mapping', () => {
  const exercises = writingTopics.flatMap(t => t.exercises);
  expect(exercises.map(e => e.characterId)).toEqual(lessonCharacters.map(c => c.id));
  expect(exercises.map(e => e.characterId).sort()).toEqual([...history.v6].sort());
  expect(exercises.filter(e => ['r', 'ra', 're_ri', 'ro_ru'].includes(e.characterId))).toHaveLength(0);
  for (const e of exercises) {
    const id = e.characterId;
    const model = token(id);
    expect(model.unicode).toBe(e.character);
    expect(tokenizeBaybayin(e.character)).toEqual([id]);
    expect(glyphClass(e.character)).toBe(id);
    expect(glyphAsset(e.character)).toBe(e.referenceImage);
    expect(model.displayLabel).toBe(e.romanization.replaceAll(' ', ''));
    expect(BAYA_CLASS_LABELS[writingClassId(id)]).toBe(id);
    if (!('form' in e.pronunciation)) expect(characterRecording(id)?.characterId).toBe(id);
  }
});

it.each(modifiedTopics)('$id preserves base families, marks, recordings and writing targets', topic => {
  const writing = getWritingTopic(topic.form.writingId)!;
  const quiz = topicCheckpoints.find(c => c.topicId === writing.id)!;
  expect(quiz.questions.map(q => q.type === 'handwriting' && q.expectedGlyph))
    .toEqual(writing.exercises.map(e => e.character));
  expect(topic.characters).toHaveLength(14);
  for (const c of topic.characters) {
    expect(expectedAuxiliary(c.id)).toEqual({ base: expectedAuxiliary(c.baseId).base, modifier: topic.form.modifier });
    const clips = characterVariantRecordings(c.baseId).filter(entry => entry.characterId === c.id);
    expect(clips).toHaveLength(c.id === 'do_du' || topic.form.position === 'virama' ? 0 : 2);
    expect(() => glyphClass(c.unicodeSymbol + topic.form.mark)).toThrow();
  }
});

it.each(modifiedTopics.flatMap(t => t.characters))('$id highlights a complete written unit and its matching reading', c => {
  const { word, highlightedSyllable, highlightIndex, baybayinWord } = c.example;
  const ids = tokenizeBaybayin(baybayinWord);
  expect(ids[highlightIndex]).toBe(c.id);
  expect(token(c.id).readings).toContain(highlightedSyllable.toLowerCase());
  const spelling = word.toLowerCase().replace(/!$/, '');
  let offset = 0;
  ids.forEach((id, index) => {
    const reading = token(id).readings.find(r => spelling.startsWith(r, offset));
    expect(reading).toBeDefined();
    if (index === highlightIndex) expect(offset).toBe(word.indexOf(highlightedSyllable));
    offset += reading!.length;
  });
  expect(offset).toBe(spelling.length);
  if (c.form.position === 'virama') {
    expect(characterRecording(c.id)).toBeUndefined();
    expect(highlightIndex).toBe(ids.length - 1);
  }
});
