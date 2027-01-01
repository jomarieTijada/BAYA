import { achievementPolicy } from './policy';
import type { AchievementState } from './achievementTypes';

export const metals = ['bronze', 'silver', 'gold'] as const;
export type Metal = typeof metals[number];

type Milestones = { bronze: number; silver: number; unit: { en: string; tl: string } };
// Gold always uses the existing achievement target.
const milestones: Partial<Record<string, Milestones>> = {
  fourteen_feathers: { ...achievementPolicy.tiers.fourteen_feathers, unit: { en: 'distinct base consonants explored', tl: 'magkakaibang batayang katinig na nasuri' } },
  symbol_collector: { ...achievementPolicy.tiers.symbol_collector, unit: { en: 'distinct foundation characters explored', tl: 'magkakaibang batayang titik na nasuri' } },
  listening_legend: { ...achievementPolicy.tiers.listening_legend, unit: { en: 'distinct recordings listened to', tl: 'magkakaibang rekording na napakinggan' } },
  sound_scholar: { ...achievementPolicy.tiers.sound_scholar, unit: { en: 'distinct sound questions answered correctly', tl: 'magkakaibang tanong sa tunog na nasagot nang tama' } },
  baybayin_decoder: { ...achievementPolicy.tiers.baybayin_decoder, unit: { en: 'distinct decoding questions answered correctly', tl: 'magkakaibang tanong sa pagbasa na nasagot nang tama' } },
  symbol_builder: { ...achievementPolicy.tiers.symbol_builder, unit: { en: 'distinct symbol-building questions answered correctly', tl: 'magkakaibang tanong sa pagbuo ng simbolo na nasagot nang tama' } },
  baybayin_writing_hero: { ...achievementPolicy.tiers.baybayin_writing_hero, unit: { en: 'distinct handwriting questions answered correctly', tl: 'magkakaibang tanong sa pagsulat na nasagot nang tama' } },
};

const names = { bronze: ['Bronze', 'Tanso'], silver: ['Silver', 'Pilak'], gold: ['Gold', 'Ginto'] };
export const metalName = (metal: Metal, tl: boolean) => names[metal][tl ? 1 : 0];
export function achievementTiers(state: Pick<AchievementState,'definition'|'target'>) {
  const entry = milestones[state.definition.id];
  if (!entry) return;
  return metals.map(metal => ({ metal, target: metal === 'gold' ? state.target : entry[metal], unit: entry.unit }));
}

export function tierProgress(state: AchievementState) {
  const tiers = achievementTiers(state);
  if (!tiers) return;
  const next = tiers.find(t => state.current < t.target);
  const earned = tiers.filter(t => state.current >= t.target).at(-1);
  return { tiers, next, earned };
}
