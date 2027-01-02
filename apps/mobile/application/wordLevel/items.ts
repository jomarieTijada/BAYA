import {
  syllables,
  vocabulary,
  type Copy,
  type Sound,
  type Target,
  type Topic,
  type WordId,
} from '../../content/wordLevel';
import { token } from '../wordRecognition/language';
import { resolvePronunciation } from '../../content/audio';

export type Tile = { glyphs?: string[]; text?: Copy; cue?: WordId };
export type Item = {
  kind: 'model' | 'choose' | 'count' | 'build' | 'write' | 'break';
  target: Target;
  instruction: Copy;
  prompt?: Tile;
  options: Tile[];
  answer: number[];
  guided?: boolean;
  hint?: Copy;
  partial?: Tile[];
};
export const label = (text: string): Copy => [text, text];
export function parts(target: Target): { sound: string; glyphs: string[] }[] {
  if (target in vocabulary)
    return vocabulary[target as WordId].parts.map(([sound, ...glyphs]) => ({ sound, glyphs }));
  return [{ sound: target, glyphs: [...syllables[target as Sound]] }];
}
export const units = (target: Target) => parts(target).flatMap((p) => p.glyphs);
// Never read a partial word or substitute a shared vowel or a bare consonant.
export function promptRecordings(text: string) {
  const sounds = text in vocabulary ? parts(text as WordId).map(part => part.sound) : [text];
  const clips = sounds.map(sound => resolvePronunciation(sound).entry);
  return clips.every(clip => clip !== undefined) ? clips : [];
}
export const split = (target: Target) =>
  parts(target)
    .map((p) => p.sound)
    .join(' · ');
export const model = (target: Target, instruction: Copy): Item => ({
  kind: 'model',
  target,
  instruction,
  options: [],
  answer: [],
});
export const write = (target: Target, guided = false): Item => ({
  kind: 'write',
  target,
  guided,
  options: [],
  answer: [],
  instruction: guided
    ? [
        'Trace each sign. Then hide the guide and try again.',
        'Sundan ang mga simbolo. Itago ang gabay at subukang muli.',
      ]
    : ['Write from memory, then compare.', 'Isulat nang walang gabay, saka ihambing.'],
});
export const pause: Item = {
  ...model('BA', [
    'Halfway there. Rest or start the next five.',
    'Kalahati na! Magpahinga o ituloy ang susunod na lima.',
  ]),
  kind: 'break',
};

function choose(
  target: Target,
  instruction: Copy,
  prompt: Tile,
  options: Tile[],
  answer: number,
  hint?: Copy
): Item {
  return { kind: 'choose', target, instruction, prompt, options, answer: [answer], hint };
}
export function find(word: WordId, last: boolean, choices: string[]): Item {
  const correct = parts(word)[last ? parts(word).length - 1 : 0].sound;
  return choose(
    word,
    last
      ? ['Say the word. What is the LAST syllable?', 'Bigkasin ang salita. Ano ang HULING pantig?']
      : ['Say the word. What is the FIRST syllable?', 'Bigkasin ang salita. Ano ang UNANG pantig?'],
    { text: label(word) },
    choices.map((s) => ({ text: label(s) })),
    choices.indexOf(correct)
  );
}
export function count(word: WordId): Item {
  return {
    kind: 'count',
    target: word,
    instruction: ['Say the word. Tap once per syllable.', 'Bigkasin ang salita. Pumindot sa bawat pantig.'],
    prompt: { text: label(word) },
    options: [],
    answer: [parts(word).length],
  };
}
function divide(word: WordId, distractors: string[]): Item {
  const choices = [split(word), ...distractors];
  return choose(
    word,
    ['Say the word. Where do the syllables separate?', 'Bigkasin ang salita. Alin ang tamang pagpapantig?'],
    { text: label(word) },
    choices.map((value) => ({ text: label(value) })),
    0
  );
}
export function select(sound: Sound, choices: Sound[], hint?: Copy): Item {
  return choose(
    sound,
    ['Choose the Baybayin sign.', 'Piliin ang simbolo sa Baybayin.'],
    { text: label(sound) },
    choices.map((s) => ({ glyphs: units(s) })),
    choices.indexOf(sound),
    hint
  );
}
export function read(target: Target, choices: Target[]): Item {
  return choose(
    target,
    ['What does this say?', 'Ano ang basa rito?'],
    { glyphs: units(target) },
    choices.map((s) => ({ text: label(s) })),
    choices.indexOf(target)
  );
}
export function meaning(word: WordId, choices: WordId[], reverse = false): Item {
  const tile = (id: WordId, glyph: boolean) =>
    glyph ? { glyphs: units(id) } : { text: vocabulary[id].meaning, cue: id };
  return choose(
    word,
    reverse
      ? ['Find the matching word.', 'Hanapin ang katumbas na salita.']
      : ['Choose the meaning.', 'Piliin ang kahulugan.'],
    tile(word, !reverse),
    choices.map((w) => tile(w, reverse)),
    choices.indexOf(word)
  );
}
export function missing(word: WordId, index: number, choices: Sound[]): Item {
  const groups = parts(word);
  return {
    ...choose(
      word,
      ['Fill the missing syllable.', 'Punan ang nawawalang pantig.'],
      { text: label(word) },
      choices.map((s) => ({ glyphs: units(s) })),
      choices.findIndex((sound) => sound === groups[index].sound)
    ),
    partial: groups.map(({ glyphs }, i) => (i === index ? {} : { glyphs })),
  };
}
export function close(sound: Sound, choices: string[]): Item {
  const [first, last] = units(sound);
  return {
    ...choose(
      sound,
      ['Which ending removes the extra A?', 'Aling hulihan ang nag-aalis ng sobrang A?'],
      { text: label(sound) },
      choices.map((id) => ({ glyphs: [id] })),
      choices.indexOf(last),
      ['The X goes below the final consonant.', 'Ang X ay nasa ilalim ng huling katinig.']
    ),
    partial: [{ glyphs: [first] }, {}],
  };
}
export function build(target: Target, byPart = false, distractor?: string): Item {
  const tiles = byPart
    ? parts(target).map((p) => ({ glyphs: p.glyphs }))
    : units(target).map((id) => ({ glyphs: [id] }));
  // Each occurrence gets a separate tray position, even for repeated units.
  const options = [...tiles].reverse();
  if (distractor) options.splice(1, 0, { glyphs: [distractor] });
  return {
    kind: 'build',
    target,
    instruction: byPart
      ? ['Put the syllables in order.', 'Ayusin ang mga pantig.']
      : ['Build it one sign at a time.', 'Buuin ito, isang simbolo bawat hakbang.'],
    prompt: { text: label(target) },
    options,
    answer: tiles.map((tile) => options.indexOf(tile)),
  };
}
export const guided = (item: Item): Item => ({ ...item, guided: true });

// Reorder the tray independently of the solution. The same seed survives resume.
export function arrange(item: Item, seed: number): Item {
  const order = item.options.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  if (item.kind === 'build' && item.answer.every((id, i) => order[i] === id)) order.reverse();
  return order.length
    ? {
        ...item,
        options: order.map((i) => item.options[i]),
        answer: item.answer.map((i) => order.indexOf(i)),
      }
    : item;
}
export function matches(item: Item, values: number[]): boolean {
  if (item.kind === 'count') return values.length === 1 && values[0] === item.answer[0];
  if (item.kind === 'choose')
    return values.length === 1 && item.options[values[0]] !== undefined && values[0] === item.answer[0];
  if (item.kind !== 'build' || new Set(values).size !== values.length || !values.length) return false;
  return (
    values.length === item.answer.length &&
    values.every(
      (v, i) => item.options[v]?.glyphs?.join('|') === item.options[item.answer[i]].glyphs?.join('|')
    )
  );
}
export function explanation(item: Item): Copy {
  const n = parts(item.target).length;
  const ids = units(item.target);
  const ending = token(ids[ids.length - 1]);
  const name = split(item.target);
  if (item.kind === 'count' && ending.modifier === 'virama')
    return [
      `${name} · ${n} beats. The final ${ending.readings[0].toUpperCase()} stays in ${parts(item.target)[n - 1].sound}.`,
      `${name} · ${n} pantig. Kasama ang ${ending.readings[0].toUpperCase()} sa ${parts(item.target)[n - 1].sound}.`,
    ];
  if (item.kind === 'count' || n > 1)
    return [
      `${name} · ${n} syllables. Say each part once.`,
      `${name} · ${n} pantig. Bigkasin nang isang beses ang bawat bahagi.`,
    ];
  if (ending.modifier === 'virama')
    return [
      `${name} is one beat. The X keeps the last consonant without A.`,
      `Isang pantig ang ${name}. Inaalis ng X ang A sa huling katinig.`,
    ];
  if (ending.modifier === 'above')
    return ['A mark above gives E or I.', 'E o I ang tunog kapag nasa itaas ang kudlit.'];
  if (ending.modifier === 'below')
    return ['A mark below gives O or U.', 'O o U ang tunog kapag nasa ibaba ang kudlit.'];
  return [`Use one sign for ${name}.`, `Isang simbolo ang gamitin para sa ${name}.`];
}

export const lesson: Record<Topic, Item[]> = {
  p1: [
    model('BATA', [
      'A syllable is one spoken beat. Listen to BA, then TA. Say them together.',
      'Ang pantig ay bahagi ng salitang binibigkas. Pakinggan ang BA at TA. Pagsamahin ang mga ito.',
    ]),
    guided(find('MATA', false, ['TA', 'MA'])),
    guided(find('MATA', true, ['MA', 'TA'])),
    find('SAPA', false, ['PA', 'SA', 'MA']),
    divide('LAWA', ['LAW · A', 'L · AWA']),
    find('BATA', true, ['BA', 'TA', 'MA']),
  ],
  p2: [
    model('ASO', [
      'A · SO. Say each part and tap twice in all.',
      'A · SO. Sabayan ng tig-isang pindot. Dalawa lahat.',
    ]),
    guided(count('MATA')),
    guided(count('HALAMAN')),
    count('LAWA'),
    count('WATAWAT'),
    count('SAPA'),
  ],
  p3: [
    model('ASO', [
      'A stands alone. SO is one S sign with a mark below. No separate O is needed.',
      'Mag-isa ang A. Ang SO ay isang simbolong may kudlit sa ibaba. Hindi kailangan ng hiwalay na O.',
    ]),
    guided(select('A', ['BA', 'A'])),
    guided(select('SO', ['SA', 'SO'], ['Look below SA.', 'Tumingin sa ilalim ng SA.'])),
    select('MA', ['MA', 'BA', 'TA']),
    select('BI', ['BA', 'BO', 'BI']),
    select('BO', ['BA', 'BI', 'BO']),
  ],
  p4: [
    model('BAN', [
      'BA and N make one beat, BAN. An X under NA removes A. Without X you get BA · NA.',
      'Isang pantig ang BAN. Inaalis ng X sa ilalim ng NA ang A. Kung walang X, BA · NA ang basa.',
    ]),
    guided(close('BAN', ['na', 'n'])),
    guided(build('LAN')),
    close('TAS', ['so_su', 's', 'sa']),
    build('MAN', false, 'na'),
    build('BON', false, 'na'),
  ],
  p5: [
    model('LAN', [
      'Read each syllable, then write it. For example, write LAN as LA followed by NA with an X below it.',
      'Basahin ang bawat pantig, saka isulat. Halimbawa, para sa LAN, isulat ang LA, saka ang NA na may X sa ibaba.',
    ]),
    guided(read('BA', ['MA', 'BA'])),
    write('LAN', true),
    read('SO', ['SA', 'SO', 'MA']),
    write('BON'),
    read('TAS', ['TA', 'TAS', 'SA']),
  ],
  p6: [],
  s1: [
    model('BATA', [
      'Join BA and TA. Together they mean child. Change BA to MA to say eye.',
      'Pagsamahin ang BA at TA. BATA ang nabuo. Palitan ang BA ng MA para maging MATA.',
    ]),
    guided(build('MATA', true)),
    guided(meaning('MATA', ['MATA', 'BATA'])),
    build('LAWA', true),
    meaning('ASO', ['BATA', 'ASO', 'MATA']),
    build('SAPA', true),
  ],
  s2: [
    model('MATA', [
      'Compare the first sign of MATA with BATA. Both end in TA.',
      'Ihambing ang unang simbolo ng MATA at BATA. Parehong TA ang huli.',
    ]),
    guided(meaning('BATA', ['MATA', 'BATA'])),
    write('ASO', true),
    read('LAWA', ['LAWA', 'MATA', 'SAPA']),
    build('ASO', false, 'sa'),
    meaning('MATA', ['ASO', 'BATA', 'MATA'], true),
  ],
  s3: [
    model('HALAMAN', [
      'Keep the three parts in order. MAN travels together.',
      'Ayusin ang tatlong pantig. Magkasama ang mga simbolo ng MAN.',
    ]),
    guided(missing('HALAMAN', 1, ['LA', 'MA'])),
    guided(build('WATAWAT', true)),
    divide('HALAMAN', ['HAL · A · MAN', 'HA · LAM · AN']),
    missing('WATAWAT', 1, ['TA', 'HA', 'WA']),
    build('HALAMAN', true),
    build('WATAWAT', true),
  ],
  s4: [
    model('IBON', [
      'I · BON has two beats but three signs. N closes BON.',
      'Dalawang pantig pero tatlong simbolo ang I · BON. Kasama ang N sa BON.',
    ]),
    guided(missing('GATAS', 1, ['TA', 'TAS'])),
    guided(build('ULAN')),
    build('IBON', false, 'na'),
    read('DAHON', ['GATAS', 'DAHON', 'IBON']),
    build('GATAS', false, 'sa'),
  ],
  s5: [
    model('KAIBIGAN', [
      'Fill in the missing syllable. Add BI to KA · I · __ · GAN to make KAIBIGAN (friend). Four syllables use five signs.',
      'Punan ang kulang na pantig. Idagdag ang BI sa KA · I · __ · GAN para mabuo ang KAIBIGAN. Apat na pantig, limang simbolo.',
    ]),
    guided(missing('KAIBIGAN', 1, ['I', 'BI'])),
    guided(build('KAIBIGAN', true)),
    missing('KAIBIGAN', 3, ['GA', 'GAN', 'MAN']),
    write('KAIBIGAN'),
    build('KAIBIGAN', false, 'ga'),
  ],
  s6: [
    model('HALAMAN', [
      'Read the label and imagine the plant. Hide it, then write the word.',
      'Basahin ang pangalan at isipin ang halaman. Itago ang gabay at isulat ang salita.',
    ]),
    guided(meaning('WATAWAT', ['WATAWAT', 'HALAMAN'])),
    write('GATAS', true),
    build('DAHON', false, 'na'),
    write('HALAMAN'),
    meaning('IBON', ['ASO', 'IBON', 'DAHON'], true),
  ],
  s7: [],
};

// After seeing a worked answer, the final unassisted check changes target.
// For KAIBIGAN, switch tasks because it is the sole four-syllable example.
export const alternateExit: Partial<Record<Topic, Item>> = {
  p1: find('TALA', false, ['LA', 'TA', 'MA']),
  p2: count('HALAMAN'),
  p3: select('SO', ['SA', 'SO', 'BO']),
  p4: build('GAN', false, 'na'),
  p5: read('MAN', ['MA', 'MAN', 'LAN']),
  s1: build('TALA', true),
  s2: meaning('ASO', ['IBON', 'ASO', 'MATA'], true),
  s3: build('HALAMAN', true),
  s4: build('DAHON', false, 'na'),
  s5: build('KAIBIGAN', true),
  s6: meaning('HALAMAN', ['HALAMAN', 'DAHON', 'WATAWAT'], true),
};
