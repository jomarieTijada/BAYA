import { labels } from './bayaBundle';

/** Training order is authoritative; never sort these arrays. */
export const BAYA_OUTPUT_LABELS: readonly string[] = labels.classes;
export const BAYA_CLASS_LABELS = BAYA_OUTPUT_LABELS.filter((label) => label !== 'no_class');
export const BAYA_BASE_LABELS: readonly string[] = Array.from(
  new Set(BAYA_CLASS_LABELS.map((label) => expectedAuxiliary(label).base))
);
export const BAYA_MODIFIER_LABELS: readonly string[] = ['none', 'above', 'below', 'virama', 'not_applicable'];

export function expectedAuxiliary(label: string) {
  const mapping = labels.base_modifier_mapping[label as keyof typeof labels.base_modifier_mapping];
  if (!mapping || !mapping[0] || !mapping[1] || label === 'no_class')
    throw Error('Unknown Baybayin class: ' + label);
  return { base: mapping[0], modifier: mapping[1] };
}
