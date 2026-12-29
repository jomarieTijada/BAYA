// Paired lesson and writing IDs are durable keys for resume, mastery and rewards.
export const characterForms = [
  { position: 'upper', modifier: 'above', mark: '\u1712', concept: 'upper-kudlit',
    topicId: 'topic-kudlit-upper', title: 'Kudlit sa Itaas (E/I)', writingId: 'topic-3-3', writingTitle: 'Pagsulat ng E/I',
    en: 'Put a kudlit above the consonant to change A to E or I.',
    tl: 'Maglagay ng kudlit sa itaas ng katinig upang maging E o I ang A.' },
  { position: 'lower', modifier: 'below', mark: '\u1713', concept: 'lower-kudlit',
    topicId: 'topic-kudlit-lower', title: 'Kudlit sa Ibaba (O/U)', writingId: 'topic-3-4', writingTitle: 'Pagsulat ng O/U',
    en: 'Put a kudlit below the consonant to change A to O or U.',
    tl: 'Maglagay ng kudlit sa ibaba ng katinig upang maging O o U ang A.' },
  { position: 'virama', modifier: 'virama', mark: '\u1714', concept: 'virama',
    topicId: 'topic-kudlit-virama', title: 'Krus-Kudlit (X)', writingId: 'topic-3-5', writingTitle: 'Pagsulat ng Kudlit (X)',
    en: 'Use the Krus-Kudlit below the consonant to remove its A sound.',
    tl: 'Ilagay ang Krus-Kudlit sa ibaba ng katinig upang alisin ang tunog na A.' },
] as const;
export type CharacterForm = typeof characterForms[number];
