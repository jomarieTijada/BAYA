import { baybayinAssets } from '../baybayinAssets';
import { findBaybayinTracingGuide, getBaybayinTracingGuide, guidePlacement } from '../baybayinTracingGuides';
import { gavinoGuides } from '../gavinoGuides';
import { glyphAsset } from '../characterActivities';
import { writingTopics } from '../writingLessonData';
import history from '../../ml/bayaQuizHistory.json';

it('shares one Gavino original across lesson cards, practice, quiz hints and matching', () => {
  expect(Object.keys(gavinoGuides).sort()).toEqual([...history.v6].sort());
  for (const exercise of writingTopics.flatMap(topic => topic.exercises)) {
    const source = getBaybayinTracingGuide(exercise.characterId);
    expect(exercise.referenceImage).toBe(source);
    expect(exercise.pronunciation.imageAsset).toBe(source);
    if (!('form' in exercise.pronunciation)) {
      expect(baybayinAssets[exercise.characterId as keyof typeof baybayinAssets]).toBe(source);
    }
    expect(glyphAsset(exercise.character)).toBe(source);
  }
  expect(glyphAsset('ᜊᜒ')).toBe(gavinoGuides.be_bi.source);
  expect(glyphAsset('ᜊᜓ')).toBe(gavinoGuides.bo_bu.source);
  for (const [alias, id] of [['ra','da_ra'],['r','d'],['re_ri','de_di'],['ro_ru','do_du']]) {
    expect(getBaybayinTracingGuide(alias)).toBe(getBaybayinTracingGuide(id));
  }
  expect(findBaybayinTracingGuide('no_class')).toBeUndefined();
  expect(findBaybayinTracingGuide('constructor')).toBeUndefined();
});

it.each([[320, 200], [176, 284], [34, 34], [701, 303]])(
  'centers every visible ink box at %d by %d without stretching or clipping', (width, height) => {
    for (const { source, bounds: [w, h, left, top, right, bottom] } of Object.values(gavinoGuides)) {
      const rect = guidePlacement(source, width, height);
      const sx = rect.width / w, sy = rect.height / h;
      expect(sx).toBeCloseTo(sy, 8);
      expect(rect.x + (left + right) * sx / 2).toBeCloseTo(width / 2, 8);
      expect(rect.y + (top + bottom) * sy / 2).toBeCloseTo(height / 2, 8);
      expect((right - left) * sx).toBeLessThan(width);
      expect((bottom - top) * sy).toBeLessThan(height);
    }
  }
);
