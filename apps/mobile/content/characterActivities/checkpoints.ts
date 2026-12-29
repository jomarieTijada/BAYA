import { modifiedTopics } from '../baybayinCharactersData';
import { characterForms } from '../characterForms';
import { approvedCurriculum } from '../approvedCurriculum';
import { characterActivities, getCharacterSet, type CharacterQuestion } from './index';

export type Concept = 'vowel' | 'base-consonant' | 'upper-kudlit' | 'lower-kudlit' | 'virama';
export function targetGlyph(q: CharacterQuestion, bankNumber: number) {
  if (q.type === 'handwriting') return q.expectedGlyph;
  return bankNumber === 2 ? q.prompt : q.options.find(o => o.letter === q.correctLetter)!.label;
}
export function questionConcept(glyph: string): Concept {
  const form = characterForms.find(f => glyph.endsWith(f.mark));
  if (form) return form.concept;
  return ['ᜀ', 'ᜁ', 'ᜂ'].includes(glyph) ? 'vowel' : 'base-consonant';
}
const conceptTopics: Record<Concept, string> = { vowel: 'topic-2-1', 'base-consonant': 'topic-2-2', 'upper-kudlit': 'topic-kudlit-upper', 'lower-kudlit': 'topic-kudlit-lower', virama: 'topic-kudlit-virama' };

export const sourcePlacements = characterActivities.flatMap(activity => activity.sets.flatMap(set => set.questions.map(question => {
  const glyph = targetGlyph(question, activity.number), concept = questionConcept(glyph);
  const topicId = question.type === 'handwriting' ? (concept === 'vowel' ? 'topic-3-1' : 'topic-3-2') : conceptTopics[concept];
  return { questionId: question.id, sourceActivityId: activity.id, sourceSetId: set.id, interaction: activity.number,
    topicId, concept, glyph, question, prerequisiteTopicIds: [...new Set([topicId, conceptTopics[concept]])] };
})));

const formPlacements = modifiedTopics.flatMap(({ form, characters }) => {
  const interactions = form.position === 'virama' ? [3, 4] : [4];
  return interactions.flatMap(interaction => characters.map((character, index) => {
    const writing = interaction === 4;
    const topicId = writing ? form.writingId : form.topicId;
    const setId = 'checkpoint-v1-' + topicId;
    const id = `form-${form.position}-${interaction}-${character.id}`;
    const prompt = character.latinEquivalent;
    const glyph = character.unicodeSymbol;
    const base = { id, setId, number: index + 1, prompt };
    const letters = ['A', 'B', 'C'] as const;
    const question: CharacterQuestion = writing
      ? { ...base, type: 'handwriting', prefix: '', target: prompt, suffix: '', expectedGlyph: glyph }
      : { ...base, type: 'multiple-choice', correctLetter: letters[index % 3], sourceAnswer: glyph,
          options: letters.map((letter, i) => ({ letter, id: id + '-' + letter,
            label: characters[(index - index % 3 + i) % characters.length].unicodeSymbol })) };
    return { questionId: id, sourceActivityId: setId, sourceSetId: setId, interaction,
      topicId, concept: form.concept, glyph, question, prerequisiteTopicIds: [...new Set([form.topicId, topicId])] };
  }));
});
export const questionPlacements = [...sourcePlacements, ...formPlacements];
const titles: Record<string, { en: string; tl: string }> = {
  'topic-2-1': { en: 'Vowel Practice', tl: 'Pagsasanay sa Patinig' },
  'topic-2-2': { en: 'Basic Consonant Practice', tl: 'Pagsasanay sa Batayang Katinig' },
  'topic-kudlit-upper': { en: 'Upper Kudlit Practice', tl: 'Pagsasanay sa Kudlit sa Itaas' },
  'topic-kudlit-lower': { en: 'Lower Kudlit Practice', tl: 'Pagsasanay sa Kudlit sa Ibaba' },
  'topic-kudlit-virama': { en: 'Krus-Kudlit (X) Practice', tl: 'Pagsasanay sa Krus-Kudlit (X)' },
  'topic-3-3': { en: 'Writing with Upper Kudlit', tl: 'Pagsulat na may Kudlit sa Itaas' },
  'topic-3-4': { en: 'Writing with Lower Kudlit', tl: 'Pagsulat na may Kudlit sa Ibaba' },
  'topic-3-5': { en: 'Writing with Krus-Kudlit (X)', tl: 'Pagsulat na may Krus-Kudlit (X)' },
  'topic-3-2': { en: 'Consonant Writing Practice', tl: 'Pagsasanay sa Pagsulat ng Katinig' },
};
export const topicCheckpoints = approvedCurriculum.flatMap(module => module.topics.flatMap(topic => {
  const placements = questionPlacements.filter(p => p.topicId === topic.id);
  if (!placements.length) return [];
  return [{ id: `checkpoint-v1-${topic.id}`, topicId: topic.id, moduleId: module.id, title: titles[topic.id],
    questionIds: placements.map(p => p.questionId), questions: placements.map(p => p.question),
    prerequisiteTopicIds: [...new Set(placements.flatMap(p => p.prerequisiteTopicIds))] }];
}));
export type TopicCheckpoint = typeof topicCheckpoints[number];
export const findCheckpoint = (id: string) => topicCheckpoints.find(c => c.id === id);

export function getAssessmentSet(id: string) {
  const checkpoint = findCheckpoint(id);
  if (!checkpoint) return getCharacterSet(id);
  const set = { id: checkpoint.id, number: 1, title: checkpoint.title.en, questions: checkpoint.questions };
  return { set, activity: { id: checkpoint.id, number: checkpoint.questions[0].type === 'handwriting' ? 4 : 0, title: checkpoint.title.en, sourceInstruction: '', sets: [set] } };
}
