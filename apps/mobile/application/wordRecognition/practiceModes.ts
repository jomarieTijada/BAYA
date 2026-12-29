export const practiceModes = ['guided', 'freehand', 'open'] as const;
export type PracticeMode = (typeof practiceModes)[number];

export const practiceLabels = {
  en: { guided: 'Character boxes', freehand: 'Whole word', open: 'Write freely' },
  tl: { guided: 'Mga kahon', freehand: 'Buong salita', open: 'Malayang pagsulat' },
};
