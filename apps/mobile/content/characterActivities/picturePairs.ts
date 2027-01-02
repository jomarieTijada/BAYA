import type { BaybayinAssetId } from '../baybayinAssets';
import { baybayinCharacters } from '../baybayinCharactersData';

// Extra reading practice only. Keep the assessment bank and writing dictionary separate.
const examples = {
  a: ['ARAW', 'Salamat sa sikat ng araw ngayong umaga!', 'I’m thankful for the sunshine this morning!'],
  e_i: ['IBON', 'Napangiti ako sa awit ng ibon.', 'The bird’s song made me smile.'],
  o_u: ['ULAN', 'Ang saya kong maglaro pagkatapos ng ulan!', 'I love playing after the rain!'],
  ba: ['BATA', 'Nag-unat ang bata pagkagising.', 'The child stretched after waking up.'],
  ka: ['KAIBIGAN', 'Ngumiti si Sam sa bagong kaibigan.', 'Sam smiled at a new friend.'],
  da_ra: ['DAHON', 'Gumuhit ako ng dahon para sa aking kaibigan.', 'I drew a leaf for my friend.'],
  ga: ['GATAS', 'Gatas at tinapay ang agahan ko.', 'I had milk and bread for breakfast.'],
  ha: ['HALAMAN', 'Diniligan ko ang halaman bago pumasok sa paaralan.', 'I watered the plant before school.'],
  la: ['LAWA', 'Tatlong beses akong huminga nang malalim sa tabi ng lawa.', 'I took three deep breaths by the lake.'],
  ma: ['MATA', 'Ipinikit ko ang aking mga mata at nagpasalamat sa bagong araw.', 'I closed my eyes and gave thanks for a new day.'],
  na: ['NANAY', 'Sa gabay ni Nanay, natuto akong magbisikleta.', 'With Mom’s help, I learned to ride a bike.'],
  nga: ['NGAYON', 'Ngayon ko ipapakita ang kakayahan ko sa pagsayaw!', 'Today I’ll show what I can do on the dance floor!'],
  pa: ['PANA', 'Isang pagsubok ang pagtama ng pana sa gitna ng bilog.', 'Hitting the center of the circle with an arrow is a challenge.'],
  sa: ['SAPA', 'Naglakad kami sa tabi ng sapa para sa aming kalusugan.', 'We walked by the stream for our health.'],
  ta: ['TALA', 'Tuwang-tuwa ako nang makita ko ang unang tala.', 'I was thrilled to see the first star.'],
  wa: ['WATAWAT', 'Sabay-sabay kaming umawit habang itinataas ang watawat.', 'We sang together as the flag went up.'],
  ya: ['YAMAN', 'Ang tunay na yaman ay ang malasakit sa kapwa.', 'Caring for others is a real treasure.'],
} as const satisfies Record<BaybayinAssetId, readonly [string, string, string]>;

export const picturePairs = baybayinCharacters.map(character => {
  const [picture, sentence, translation] = examples[character.id as BaybayinAssetId];
  const { word, baybayinWord, highlightedSyllable } = character.id === 'a'
    ? { word: 'Araw', baybayinWord: 'ᜀᜇᜏ᜔', highlightedSyllable: 'A' }
    : character.example;
  return { character, picture, sentence, translation, word, baybayinWord, initial: highlightedSyllable.toUpperCase() };
});
export type PicturePair = typeof picturePairs[number];

export function pictureRounds(category: 'patinig' | 'katinig') {
  const pairs = picturePairs.filter(p => p.character.category === category);
  return Array.from({ length: Math.ceil(pairs.length / 3) }, (_, i) => pairs.slice(i * 3, i * 3 + 3));
}
