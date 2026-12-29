// Character Level only. Page order also defines the bounds of saved page indices.
export const kudlitIntro = { id: 'topic-kudlit-intro', title: 'Pagkilala sa Kudlit' } as const;
export const pangkaltasIntro = { id: 'topic-pangkaltas-intro', title: 'Pagkilala sa Pangkaltas' } as const;

const lessons = [
  { ...kudlitIntro, pages: [
    { kind: 'change', heading: { en: 'What is a kudlit?', tl: 'Ano ang kudlit?' },
      body: { en: 'A kudlit is a small mark that changes the vowel sound of a Baybayin consonant.',
        tl: 'Ang kudlit ay maliit na tanda na nagpapalit ng tunog ng patinig sa isang katinig sa Baybayin.' },
      groups: [['ba', 'be_bi']] },
    { kind: 'compare', heading: { en: 'Where does the kudlit go?', tl: 'Saan inilalagay ang kudlit?' },
      body: { en: 'Above gives E or I. Below gives O or U. Tap a sound to listen.',
        tl: 'Sa itaas, E o I ang tunog. Sa ibaba, O o U. Pumili ng tunog para makinig.' },
      groups: [['ba', 'be_bi', 'bo_bu']] },
    { kind: 'try', heading: { en: 'Your turn!', tl: 'Ikaw naman!' },
      body: { en: 'Choose where to put the kudlit. What happens to BA?',
        tl: 'Piliin kung saan ilalagay ang kudlit. Ano ang mangyayari sa BA?' },
      groups: [['ba', 'be_bi', 'bo_bu']] },
  ] },
  { ...pangkaltasIntro, pages: [
    { kind: 'cancel', heading: { en: 'What is Pangkaltas?', tl: 'Ano ang Pangkaltas?' },
      body: { en: 'The Krus-Kudlit below a consonant takes away its A sound.',
        tl: 'Inaalis ng Krus-Kudlit sa ibaba ng katinig ang tunog na A nito.' },
      note: { en: 'X shows the shape. It adds no sound. Don’t say the letter X.',
        tl: 'Hugis ng tanda ang X. Wala itong tunog. Huwag bigkasin ang letrang X.' },
      groups: [['ka', 'k'], ['ba', 'b']] },
    { kind: 'compare', heading: { en: 'One character, four forms', tl: 'Isang simbolo, apat na anyo' },
      body: { en: 'Look below the character. A dot changes the vowel. A cross removes it.',
        tl: 'Tingnan ang ibaba ng simbolo. Pinapalitan ng tuldok ang patinig. Inaalis naman ito ng krus.' },
      groups: [['ba', 'be_bi', 'bo_bu', 'b']] },
    { kind: 'endings', heading: { en: 'Where do we use it?', tl: 'Saan ito ginagamit?' },
      body: { en: 'Say each word. Stop at the last consonant without adding A.',
        tl: 'Bigkasin ang bawat salita. Huminto sa huling katinig nang walang dagdag na A.' },
      groups: [['k', 'n', 't']] },
  ] },
] as const;
export function modifierLesson(id: string) {
  return lessons.find(lesson => lesson.id === id);
}
export type ModifierPage = typeof lessons[number]['pages'][number];

export const kudlitChoices = [
  { id: 'ba', label: { en: 'None', tl: 'Wala' }, feedback: { en: 'BA keeps its A sound.', tl: 'Nananatili ang tunog na A sa BA.' } },
  { id: 'be_bi', label: { en: 'Above', tl: 'Itaas' }, feedback: { en: 'Nice! Now it reads BE or BI.', tl: 'Tama! BE o BI na ang basa.' } },
  { id: 'bo_bu', label: { en: 'Below', tl: 'Ibaba' }, feedback: { en: 'Nice! Now it reads BO or BU.', tl: 'Tama! BO o BU na ang basa.' } },
] as const;
