import { OPENING_COINS_V2 } from '../../constants/rewards';

export const rewardPolicy = {
  version: 2, startingCoins: OPENING_COINS_V2, completionCoins: 10, starCoins: 5,
  twoStarMinimum: 0.75, threeStarMinimum: 0.9,
  hintCost: 5, revealCost: 10,
  hintsEnabled: process.env.EXPO_PUBLIC_BAYA_UNASSISTED !== '1',
} as const;

// mc = 10, regular = 5
export function questionHintCost(type: string) {
  return type === 'multiple-choice' ? rewardPolicy.revealCost : rewardPolicy.hintCost;
}

export function performanceRating(points: number, possible: number) {
  if (possible <= 0 || points < 0) return 0;
  const fraction = points / possible;
  return fraction >= rewardPolicy.threeStarMinimum ? 3 : fraction >= rewardPolicy.twoStarMinimum ? 2 : 1;
}

// if (misses) 1 = 7, 0 = 10, 2 or more = 4
export function writingPoints(misses: number) {
  return misses === 0 ? 10 : misses === 1 ? 7 : 4;
}
