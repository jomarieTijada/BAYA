// Count distinct evidence as defined by application/achievements/evaluate.ts.
// Full module requirements follow the curriculum. Boolean events need one occurrence.
export const achievementPolicy = {
  perfectBoardMinimum: 3,
  targets: {
    first_step: 1,
    three_vowels: 3,
    first_feather: 1,
    seven_symbols: 7,
    fourteen_feathers: 14,
    symbol_collector: 17,
    upper_mark_explorer: 5,
    lower_mark_explorer: 5,
    first_sound: 1,
    sound_collector: 5,
    listening_legend: 15,
    pair_pioneer: 1,
    triple_connection: 3,
    sound_sleuth: 5,
    sound_scholar: 15,
    baybayin_decoder: 10,
    symbol_builder: 10,
    first_stroke: 1,
    first_recognition: 1,
    little_writer: 3,
    growing_writer: 5,
    confident_writer: 10,
    master_of_strokes: 20,
    baybayin_writing_hero: 25,
    base_character_artist: 5,
    upper_kudlit_artist: 3,
    lower_kudlit_artist: 3,
    checkpoint_clearer: 1,
    checkpoint_explorer: 3,
  },
  // Keep bronze < silver < the target above (gold).
  tiers: {
    fourteen_feathers: { bronze: 4, silver: 8 },
    symbol_collector: { bronze: 4, silver: 9 },
    listening_legend: { bronze: 4, silver: 8 },
    sound_scholar: { bronze: 4, silver: 8 },
    baybayin_decoder: { bronze: 3, silver: 5 },
    symbol_builder: { bronze: 3, silver: 5 },
    baybayin_writing_hero: { bronze: 6, silver: 13 },
  },
} as const;

for (const target of [achievementPolicy.perfectBoardMinimum, ...Object.values(achievementPolicy.targets)]) {
  if (!Number.isSafeInteger(target) || target < 1) throw Error('Achievement targets must be positive integers.');
}
for (const [id, { bronze, silver }] of Object.entries(achievementPolicy.tiers)) {
  const gold = achievementPolicy.targets[id as keyof typeof achievementPolicy.tiers];
  if (!Number.isSafeInteger(bronze) || !Number.isSafeInteger(silver) ||
      !(0 < bronze && bronze < silver && silver < gold)) {
    throw Error(`Invalid tiers for ${id}. Use 0 < bronze < silver < gold.`);
  }
}
