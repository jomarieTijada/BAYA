import { isCheck, unlocked, type Run } from '../../../../application/wordLevel/session';
import { practiceLabels, practiceModes } from '../../../../application/wordRecognition/practiceModes';
import type { LessonItem, LessonTopic } from '../../../../content/modules/catalog';
import { topics, type Topic } from '../../../../content/wordLevel';
import type { Language } from '../../../../application/language';

const groups = {
  syllables: [
    { id: 'syllable-basics', en: 'Understanding syllables', tl: 'Pagkilala sa Pantig', ids: ['p1', 'p2', 'p3'] },
    { id: 'syllable-practice', en: 'Using syllables', tl: 'Paggamit ng Pantig', ids: ['p4', 'p5', 'p6'] },
  ],
  words: [
    { id: 'word-building', en: 'Building words', tl: 'Pagbuo ng Salita', ids: ['s1', 's2', 's3', 's4'] },
    { id: 'word-practice', en: 'Reading and writing', tl: 'Pagbasa at Pagsulat', ids: ['s5', 's6', 's7'] },
  ],
} as const;

export function wordGroup(topic: Topic) {
  return [...groups.syllables, ...groups.words].find(group => group.ids.some(id => id === topic));
}

// These groups are presentation only. Unlocks and saved runs still use the original topic IDs.
export function wordModules(level: keyof typeof groups, runs: Run[], language: Language): LessonItem[] {
  return groups[level].map((group, index) => {
    const rows = group.ids.map((id): LessonTopic => {
      const run = runs.find(entry => entry.topic === id);
      const enabled = unlocked(runs, id);
      const completed = !!run?.completed;
      return {
        id, title: topics[id][language === 'tl' ? 1 : 0],
        type: isCheck(id) ? 'checking' : 'lesson',
        completed, contentAvailable: enabled,
        status: !enabled ? 'locked' : completed ? 'completed' : run?.cursor ? 'in_progress' : 'available',
      };
    });
    return {
      id: group.id, number: index + 1, title: group[language], topics: rows,
      status: rows.every(row => row.completed) ? 'completed' : rows.some(row => row.contentAvailable) ? 'current' : 'locked',
    };
  });
}

export function notebookModule(number: number, language: Language): LessonItem {
  return {
    id: 'writing-notebook', number, status: 'current',
    title: language === 'tl' ? 'Kuwaderno' : 'Writing notebook',
    topics: practiceModes.map(mode => ({
      id: 'practice-' + mode, title: practiceLabels[language][mode],
      type: 'writing', completed: false, status: 'available', contentAvailable: true,
    })),
  };
}
