// Pilot uses the Character example allowlist only. Each range is explicit:
// a spoken part may contain several intact model units, including a final X.
export type Copy = readonly [en: string, tl: string];
type Segment = readonly [reading: string, ...units: string[]];
type Word = { meaning: Copy; parts: readonly Segment[] };

export const vocabulary = {
  BATA: {
    meaning: ['child', 'batang naglalaro'],
    parts: [
      ['BA', 'ba'],
      ['TA', 'ta'],
    ],
  },
  MATA: {
    meaning: ['eye', 'ginagamit sa pagtingin'],
    parts: [
      ['MA', 'ma'],
      ['TA', 'ta'],
    ],
  },
  LAWA: {
    meaning: ['lake', 'malawak na tubig na napalilibutan ng lupa'],
    parts: [
      ['LA', 'la'],
      ['WA', 'wa'],
    ],
  },
  SAPA: {
    meaning: ['stream', 'maliit na daluyan ng tubig'],
    parts: [
      ['SA', 'sa'],
      ['PA', 'pa'],
    ],
  },
  PANA: {
    meaning: ['arrow', 'palasong ginagamit sa pagpuntirya'],
    parts: [
      ['PA', 'pa'],
      ['NA', 'na'],
    ],
  },
  TALA: {
    meaning: ['star', 'kumikislap sa langit sa gabi'],
    parts: [
      ['TA', 'ta'],
      ['LA', 'la'],
    ],
  },
  ASO: {
    meaning: ['dog', 'alagang tumatahol'],
    parts: [
      ['A', 'a'],
      ['SO', 'so_su'],
    ],
  },
  ULAN: {
    meaning: ['rain', 'tubig na pumapatak mula sa ulap'],
    parts: [
      ['U', 'o_u'],
      ['LAN', 'la', 'n'],
    ],
  },
  IBON: {
    meaning: ['bird', 'hayop na may tuka at pakpak'],
    parts: [
      ['I', 'e_i'],
      ['BON', 'bo_bu', 'n'],
    ],
  },
  DAHON: {
    meaning: ['leaf', 'berdeng bahagi ng halaman'],
    parts: [
      ['DA', 'da_ra'],
      ['HON', 'ho_hu', 'n'],
    ],
  },
  GATAS: {
    meaning: ['milk', 'puting inumin mula sa baka'],
    parts: [
      ['GA', 'ga'],
      ['TAS', 'ta', 's'],
    ],
  },
  HALAMAN: {
    meaning: ['plant', 'tumutubo sa lupa at may mga dahon'],
    parts: [
      ['HA', 'ha'],
      ['LA', 'la'],
      ['MAN', 'ma', 'n'],
    ],
  },
  WATAWAT: {
    meaning: ['flag', 'sagisag ng bansa na itinataas sa paaralan'],
    parts: [
      ['WA', 'wa'],
      ['TA', 'ta'],
      ['WAT', 'wa', 't'],
    ],
  },
  KAIBIGAN: {
    meaning: ['friend', 'taong malapit sa iyo at iyong pinagkakatiwalaan'],
    parts: [
      ['KA', 'ka'],
      ['I', 'e_i'],
      ['BI', 'be_bi'],
      ['GAN', 'ga', 'n'],
    ],
  },
} as const satisfies Record<string, Word>;

export type WordId = keyof typeof vocabulary;
export const syllables = {
  A: ['a'],
  I: ['e_i'],
  U: ['o_u'],
  BA: ['ba'],
  BI: ['be_bi'],
  BO: ['bo_bu'],
  MA: ['ma'],
  NA: ['na'],
  TA: ['ta'],
  LA: ['la'],
  SO: ['so_su'],
  SA: ['sa'],
  GA: ['ga'],
  PA: ['pa'],
  WA: ['wa'],
  HA: ['ha'],
  KA: ['ka'],
  LAN: ['la', 'n'],
  BON: ['bo_bu', 'n'],
  TAS: ['ta', 's'],
  MAN: ['ma', 'n'],
  GAN: ['ga', 'n'],
  WAT: ['wa', 't'],
  BAN: ['ba', 'n'],
} as const;
export type Sound = keyof typeof syllables;
export type Target = WordId | Sound;

export const topics = {
  p1: ['Recognize syllables', 'Kilalanin ang Pantig'],
  p2: ['Count syllables', 'Bilangin ang Pantig'],
  p3: ['Build a syllable', 'Bumuo ng Pantig'],
  p4: ['A final consonant', 'Pantig na may Huling Katinig'],
  p5: ['Read and write syllables', 'Basahin at Isulat ang Pantig'],
  p6: ['Syllable practice', 'Pagsasanay sa Pantig'],
  s1: ['Build a word', 'Bumuo ng Salita'],
  s2: ['Two syllables', 'Salitang may Dalawang Pantig'],
  s3: ['Three syllables', 'Salitang may Tatlong Pantig'],
  s4: ['Closed syllables', 'Salitang may Saradong Pantig'],
  s5: ['Long words', 'Mahahabang Salita'],
  s6: ['Read and write words', 'Pagbasa at Pagsulat ng Salita'],
  s7: ['Word practice', 'Pagsasanay sa Salita'],
} as const satisfies Record<string, Copy>;
export type Topic = keyof typeof topics;
export const order = Object.keys(topics) as Topic[];
export const skills: Record<'p6' | 's7', readonly Topic[]> = {
  p6: ['p1', 'p2', 'p3', 'p4', 'p5'],
  s7: ['s2', 's6', 's1', 's3', 's4'],
};
