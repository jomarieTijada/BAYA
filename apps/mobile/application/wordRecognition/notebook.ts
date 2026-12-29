import type { StrokeData } from '../../content/writingEngine';
import { registry, token, type lessonWords } from './language';

export const lineHeight = 320;

// Center the tracing examples on one page, including longer words.
export function lineLayout(width: number, height: number, count: number) {
  const step = Math.min(height * 0.78, width / Math.max(1, count));
  return { step, side: step * 0.86, start: (width - count * step) / 2 };
}

// Scale both axes equally, then trim only the unused horizontal margins.
export function lineField(ink: StrokeData, size: { width: number; height: number }) {
  const scaledWidth = (size.width * lineHeight) / size.height;
  const xs = ink.flatMap((line) => line.map((point) => point.x * scaledWidth));
  const left = xs.length ? Math.max(0, Math.floor(Math.min(...xs)) - 16) : 0;
  const width = xs.length ? Math.max(lineHeight, Math.ceil(Math.max(...xs)) + 16 - left) : lineHeight;
  return {
    geometry: { width, height: lineHeight },
    strokes: ink.map((line) => line.map((p) => ({ ...p, x: (p.x * scaledWidth - left) / width }))),
  };
}

// Resolve only the approved spelling of a lesson example. A final
// vowel-cancelled consonant closes the preceding spoken syllable.
export function wordGuide(entry: (typeof lessonWords)[number]) {
  const pantig: string[] = [];
  let remaining = entry.word;
  const units = entry.tokens.map((id) => {
    const unit = token(id);
    const sound = unit.readings.find((r) => remaining.startsWith(r));
    if (!sound) throw Error('Unmapped lesson spelling: ' + entry.word);
    remaining = remaining.slice(sound.length);
    if (unit.modifier === 'virama' && pantig.length) pantig[pantig.length - 1] += sound;
    else pantig.push(sound);
    const base = registry.find((item) => item.base === unit.base && item.modifier === 'none') ?? unit;
    return { ...unit, sound, baseLabel: base.displayLabel };
  });
  if (remaining) throw Error('Incomplete lesson spelling: ' + entry.word);
  const syllables = pantig.map((part) => part.toUpperCase());
  return { units, syllables, pantig: syllables.join(' · ') };
}
