export const rewardPolicy = {
  version: 2, startingCoins: 20, completionCoins: 10, starCoins: 5,
  twoStarMinimum: 0.75, threeStarMinimum: 0.9,
  hintCost: 5, revealCost: 10, levelPassCost: 30,
  hintsEnabled: process.env.EXPO_PUBLIC_BAYA_UNASSISTED !== '1',
} as const;

export function questionHintCost(type: string) {
  return type === 'multiple-choice' ? rewardPolicy.revealCost : rewardPolicy.hintCost;
}

export function performanceRating(points: number, possible: number) {
  if (possible <= 0 || points < 0) return 0;
  const fraction = points / possible;
  return fraction >= rewardPolicy.threeStarMinimum ? 3 : fraction >= rewardPolicy.twoStarMinimum ? 2 : 1;
}

export function writingPoints(misses: number) {
  return misses === 0 ? 10 : misses === 1 ? 7 : 4;
}
