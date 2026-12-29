import type { BaybayinExample } from './baybayinCharactersData';

// Character illustrations only. Keep the Word Level allowlist independent.
// Capitals mark the exact Latin span. Each written unit includes its own mark.
const examples: Record<string, readonly [string, string, number]> = {
  be_bi: ['gaBI', 'ᜄᜊᜒ', 1],
  ke_ki: ['KIlay', 'ᜃᜒᜎᜌ᜔', 0],
  de_di: ['DIla', 'ᜇᜒᜎ', 0],
  ge_gi: ['laGI', 'ᜎᜄᜒ', 1],
  he_hi: ['HIga', 'ᜑᜒᜄ', 0],
  le_li: ['LIma', 'ᜎᜒᜋ', 0],
  me_mi: ['MIsa', 'ᜋᜒᜐ', 0],
  ne_ni: ['NIyog', 'ᜈᜒᜌᜓᜄ᜔', 0],
  nge_ngi: ['NGIti', 'ᜅᜒᜆᜒ', 0],
  pe_pi: ['kaPE', 'ᜃᜉᜒ', 1],
  se_si: ['suSI', 'ᜐᜓᜐᜒ', 1],
  te_ti: ['puTI', 'ᜉᜓᜆᜒ', 1],
  we_wi: ['WIka', 'ᜏᜒᜃ', 0],
  ye_yi: ['YElo', 'ᜌᜒᜎᜓ', 0],

  bo_bu: ['iBOn', 'ᜁᜊᜓᜈ᜔', 1],
  ko_ku: ['buKO', 'ᜊᜓᜃᜓ', 1],
  do_du: ['DUgo', 'ᜇᜓᜄᜓ', 0],
  go_gu: ['GUro', 'ᜄᜓᜇᜓ', 0],
  ho_hu: ['daHOn', 'ᜇᜑᜓᜈ᜔', 1],
  lo_lu: ['LObo', 'ᜎᜓᜊᜓ', 0],
  mo_mu: ['MUkha', 'ᜋᜓᜃ᜔ᜑ', 0],
  no_nu: ['puNO', 'ᜉᜓᜈᜓ', 1],
  ngo_ngu: ['buNGO', 'ᜊᜓᜅᜓ', 1],
  po_pu: ['PUso', 'ᜉᜓᜐᜓ', 0],
  so_su: ['aSO', 'ᜀᜐᜓ', 1],
  to_tu: ['piTO', 'ᜉᜒᜆᜓ', 1],
  wo_wu: ['WOk', 'ᜏᜓᜃ᜔', 0],
  yo_yu: ['ngaYOn', 'ᜅᜌᜓᜈ᜔', 1],

  b: ['looB', 'ᜎᜓᜂᜊ᜔', 2],
  k: ['anaK', 'ᜀᜈᜃ᜔', 2],
  d: ['lakaD', 'ᜎᜃᜇ᜔', 2],
  g: ['iloG', 'ᜁᜎᜓᜄ᜔', 2],
  h: ['aH!', 'ᜀᜑ᜔', 1],
  l: ['araL', 'ᜀᜇᜎ᜔', 2],
  m: ['alaM', 'ᜀᜎᜋ᜔', 2],
  n: ['bayaN', 'ᜊᜌᜈ᜔', 2],
  ng: ['sagiNG', 'ᜐᜄᜒᜅ᜔', 2],
  p: ['yakaP', 'ᜌᜃᜉ᜔', 2],
  s: ['gataS', 'ᜄᜆᜐ᜔', 2],
  t: ['aklaT', 'ᜀᜃ᜔ᜎᜆ᜔', 3],
  w: ['dalaW', 'ᜇᜎᜏ᜔', 2],
  y: ['nanaY', 'ᜈᜈᜌ᜔', 2],
};

export function modifierExample(id: string): BaybayinExample {
  const [marked, baybayinWord, highlightIndex] = examples[id];
  return { word: marked.toUpperCase(), highlightedSyllable: marked.match(/[A-Z]+/)![0], baybayinWord, highlightIndex };
}
