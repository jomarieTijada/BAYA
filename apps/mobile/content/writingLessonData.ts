import { baybayinCharacterTopics, modifiedTopics, type LessonCharacter } from './baybayinCharactersData';

/** The writing curriculum reuses the same bundled glyphs and pronunciation data as Module 2. */
export interface WritingExercise {
  id: string;
  characterId: string;
  character: string;
  romanization: string;
  sound: string;
  referenceImage: number;
  pronunciation: LessonCharacter;
}

export interface WritingTopic {
  id: 'topic-3-1' | 'topic-3-2' | typeof modifiedTopics[number]['form']['writingId'];
  title: string;
  exercises: readonly WritingExercise[];
}

function toExercise(character: LessonCharacter): WritingExercise {
  const romanization = character.latinEquivalent.toUpperCase();
  return {
    id: `write-${character.id}`,
    characterId: character.id,
    character: character.unicodeSymbol,
    romanization,
    sound: `/${character.latinEquivalent.toLowerCase().replace(/\s*\/\s*/g, ' o ')}/`,
    referenceImage: character.imageAsset,
    pronunciation: character,
  };
}

export const writingTopics: readonly WritingTopic[] = [
  { id: 'topic-3-1', title: 'Mga Patinig', exercises: baybayinCharacterTopics[0].characters.map(toExercise) },
  { id: 'topic-3-2', title: 'Mga Katinig', exercises: baybayinCharacterTopics[1].characters.map(toExercise) },
  ...modifiedTopics.map(({ form, characters }) => ({
    id: form.writingId, title: form.writingTitle, exercises: characters.map(toExercise),
  })),
];

export function getWritingTopic(topicId: string): WritingTopic | null {
  return writingTopics.find(topic => topic.id === topicId) ?? null;
}
