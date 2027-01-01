import { isV8 } from '../../../ml/bayaModelConfig';
import { ocrRejection, writingClassId } from '../../../content/writingMastery';
import { recognitionReport } from '../../../ml/recognitionDiagnostics';

jest.mock('../../../constants/lessonPolicy', () => ({
  previewLessons: true, lessonPolicy: { previewAllTopics: true, previewOcrFloor: .75 },
}));

it('keeps frozen V8 eligibility even when a legacy lesson preview lowers the floor', () => {
  const p = { label: 'ba', classIndex: writingClassId('ba'), probability: .77 };
  expect(ocrRejection(p, 'ba')).toBe('low-confidence');
  if (isV8) {
    expect(recognitionReport([p], 'ba', false, true).minimumConfidence).toBe(.8);
    expect(ocrRejection(p, 'ba', true)).toBe('low-confidence');
    expect(ocrRejection({...p, probability:.8}, 'ka', true)).toBe('wrong-character');
    return;
  }
  expect(recognitionReport([p], 'ba', false, true).minimumConfidence).toBe(.75);
  expect(recognitionReport([p], 'ba', true).minimumConfidence).toBe(.8);
  expect(ocrRejection(p, 'ba', true)).toBeUndefined();
  expect(ocrRejection(p, 'ka', true)).toBe('wrong-character');
  expect(ocrRejection({ ...p, probability: .74 }, 'ba', true)).toBe('low-confidence');
});
