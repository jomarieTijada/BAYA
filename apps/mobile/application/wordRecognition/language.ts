import { traditionalGroupForClass } from '../../content/traditionalCharacters';
import { baybayinCharacters } from '../../content/baybayinCharactersData';
import { canonicalTarget, BAYA_CLASS_LABELS, expectedAuxiliary } from '../../ml/bayaClassLabels';

export const orthographyVersion = 'lesson-modern-1';
const glyphs = new Map(baybayinCharacters.map((c) => [expectedAuxiliary(c.id).base, c.unicodeSymbol]));
glyphs.set('r', 'ᜍ');
const marks: Record<string, string> = { above: 'ᜒ', below: 'ᜓ', virama: '᜔', none: '', not_applicable: '' };

export const registry = BAYA_CLASS_LABELS.map((id, classIndex) => {
  const { base, modifier } = expectedAuxiliary(id);
  const glyph = glyphs.get(base);
  if (!glyph || !(modifier in marks)) throw Error('Unmapped model class ' + id);
  const traditional = traditionalGroupForClass(id);
  const readings = traditional ? [...traditional.syllables] : id === 'd' ? ['d', 'r'] : id.split('_');
  const displayLabel = traditional?.label ?? readings.join('/').toUpperCase();
  return {
    id,
    classIndex,
    base,
    modifier,
    unicode: glyph + marks[modifier],
    readings,
    displayLabel,
    curriculum: base !== 'r',
  };
});
const byUnicode = new Map(registry.map((token) => [token.unicode, token]));
const byId = new Map(registry.map((token) => [token.id, token]));
export function token(id: string) {
  const value = byId.get(canonicalTarget(id));
  if (!value) throw Error('Unknown recognition token ' + id);
  return value;
}

export function tokenizeBaybayin(word: string): string[] {
  const chars = Array.from(word.normalize('NFC').trim());
  const result: string[] = [];
  for (let i = 0; i < chars.length; i++) {
    let glyph = chars[i];
    if (['ᜒ', 'ᜓ', '᜔'].includes(chars[i + 1])) glyph += chars[++i];
    const entry = byUnicode.get(glyph);
    if (!entry) throw Error('Unsupported written unit ' + glyph);
    result.push(entry.id);
  }
  return result;
}

export const lessonWords = baybayinCharacters.map(({ example }) => ({
  word: example.word.toLowerCase(),
  unicode: example.baybayinWord,
  tokens: tokenizeBaybayin(example.baybayinWord),
}));
function normalize(word: string) {
  return word.normalize('NFC').trim().toLowerCase();
}
type Entry = { word: string; tokens: readonly string[] };
export function indexSpellings(entries: readonly Entry[]) {
  const index = new Map<string, string[][]>();
  for (const entry of entries) {
    const key = normalize(entry.word);
    if (!key || !entry.tokens.length || entry.tokens.some((id) => !token(id).curriculum))
      throw Error('Invalid lesson spelling');
    const variants = index.get(key) ?? [];
    if (!variants.some((v) => v.join('|') === entry.tokens.join('|'))) variants.push([...entry.tokens]);
    index.set(key, variants);
  }
  return index;
}
const byWord = indexSpellings(lessonWords);
export function acceptedSequences(word: string) {
  return (byWord.get(normalize(word)) ?? []).map((ids) => [...ids]);
}
export function tokenizeFilipino(word: string) {
  const entries = acceptedSequences(word);
  if (entries.length !== 1) throw Error('Expected one curriculum mapping');
  return entries[0];
}

export function indexWords(entries: readonly { word: string; tokens: readonly string[] }[]) {
  const index = new Map<string, string[]>();
  for (const entry of entries) {
    const key = entry.tokens.join('|');
    index.set(key, [...new Set([...(index.get(key) ?? []), normalize(entry.word)])]);
  }
  return index;
}
const dictionary = indexWords(lessonWords);

export function reconstruct(ids: readonly string[], index = dictionary) {
  ids = ids.map(canonicalTarget);
  const units = ids.map(token);
  let readings = [''];
  let truncated = false;
  for (const unit of units) {
    const next = readings.flatMap((prefix) => unit.readings.map((suffix) => prefix + suffix));
    truncated ||= next.length > 32;
    readings = next.slice(0, 32);
  }
  return {
    tokens: [...ids],
    unicode: units.map((u) => u.unicode).join(''),
    defaultReading: readings[0],
    readings: ids.length ? readings : [],
    truncated,
    candidates: [...(index.get(ids.join('|')) ?? [])],
  };
}
