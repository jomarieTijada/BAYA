import { labels, standard, v8 } from './bayaBundle';

const aliases: Record<string, string> = standard ? {r:'d', ra:'da_ra', re_ri:'de_di', ro_ru:'do_du', d_r:'d', de_di_re_ri:'de_di', do_du_ro_ru:'do_du'} : (labels as { label_aliases?: Record<string, string> }).label_aliases ?? {};
if (v8) {
  const mapping = labels as unknown as { display: string[]; excluded: Record<string,string> };
  Object.assign(aliases, mapping.excluded);
  mapping.display.slice(0,59).forEach((name, i) => {
    for (const reading of [name.replaceAll('/', '_'), ...name.split('/')])
      aliases[reading.toLowerCase()] = labels.classes[i];
  });
}
export function canonicalTarget(value: string) {
  const id = value.trim().toLowerCase().replace(/\s*\/\s*/g, '_');
  return Object.prototype.hasOwnProperty.call(aliases, id) ? aliases[id] : id;
}

/** Training order is authoritative; never sort these arrays. */
export const BAYA_OUTPUT_LABELS: readonly string[] = labels.classes;
export const BAYA_CLASS_LABELS = BAYA_OUTPUT_LABELS.filter((label) => label !== 'no_class');
export const BAYA_BASE_LABELS: readonly string[] = Array.from(
  new Set(BAYA_CLASS_LABELS.map((label) => expectedAuxiliary(label).base))
);
export const BAYA_MODIFIER_LABELS: readonly string[] = ['none', 'above', 'below', 'virama', 'not_applicable'];

export function expectedAuxiliary(label: string) {
  const mapping = labels.base_modifier_mapping[canonicalTarget(label) as keyof typeof labels.base_modifier_mapping];
  if (!mapping || !mapping[0] || !mapping[1] || label === 'no_class')
    throw Error('Unknown Baybayin class: ' + label);
  return { base: mapping[0], modifier: mapping[1] };
}
