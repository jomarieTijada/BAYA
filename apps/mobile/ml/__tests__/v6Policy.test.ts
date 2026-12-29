import { glyphClass } from '../../content/characterActivities';
import { topicCheckpoints } from '../../content/characterActivities/checkpoints';
import { isValidWritingResult, writingClassId } from '../../content/writingMastery';
import { parseAttempt } from '../../application/characterActivities/assessment';
import { reconstruct, token } from '../../application/wordRecognition/language';
import { matchedShape } from '../../test-utils/v4Shape';
import history from '../bayaQuizHistory.json';
import { BAYA_CLASS_LABELS } from '../bayaClassLabels';
import { isV6 } from '../bayaModelConfig';
import { runHybridInference } from '../bayaModel';
import { recognizePrepared } from '../writingRecognition';
import { validateShape } from '../referenceBank';
import { compareReference, learnerFields } from '../handwritingShape';
import { similarity_policy } from '../bayaBundle';

jest.mock('../bayaModel', () => ({ runHybridInference: jest.fn() }));
jest.mock('../referenceBank', () => ({ validateShape: jest.fn() }));

it.each(['legacy', 'v6'] as const)('resumes %s scores with their original indices without changing records', version => {
  const set = topicCheckpoints.find(c => c.topicId === 'topic-3-2')!;
  const now = '2026-01-02T00:00:00Z';
  const responses = set.questions.map(q => {
    if (q.type !== 'handwriting') throw Error('Writing questions expected');
    const label = glyphClass(q.expectedGlyph);
    const classIndex = history[version].indexOf(label);
    const prediction = { label, classIndex, probability: .9, shape: { ...matchedShape,
      validityProbability: version === 'v6' ? .95 : undefined } };
    return { questionId: q.id, answer: { kind: 'writing', prediction,
      rubric: version === 'legacy' ? 'ocr-floor-v1' : 'v6-validity-v1' }, correct: true, answeredAt: now };
  });
  expect(responses.some(({answer:{prediction:p}}) => history.v6.indexOf(p.label) !== history.legacy.indexOf(p.label))).toBe(true);
  const attempt = { id: 'attempt', profileId: 'learner', version: 1, activityId: set.id, setId: set.id,
    startedAt: now, updatedAt: now, responses, cursor: responses.length };
  const raw = JSON.stringify(attempt);
  expect(JSON.stringify(parseAttempt(raw, 'learner'))).toBe(raw);
  responses[0].answer.prediction.classIndex++;
  expect(() => parseAttempt(JSON.stringify(attempt), 'learner')).toThrow();
});

if (isV6) {
  it.each([['r','d'],['ra','da_ra'],['re_ri','de_di'],['ro_ru','do_du']])(
    'shares identity and readings for %s and %s', (alias,label) => {
      expect(writingClassId(alias)).toBe(writingClassId(label));
      expect(token(alias)).toBe(token(label));
      expect(BAYA_CLASS_LABELS).not.toContain(alias);
      for (const reading of alias.split('_')) expect(reconstruct([label]).readings).toContain(reading);
    }
  );

  it.each([undefined, NaN, Infinity, .849999, .85, 1, 1.01])(
    'requires valid probability %s before loading the canonical reference bank', async validityProbability => {
      jest.clearAllMocks();
      const probabilities = new Float32Array(60);
      probabilities[writingClassId('d')] = .9999;
      probabilities[0] = .0001;
      (runHybridInference as jest.Mock).mockResolvedValue({ probabilities, validityProbability, embedding: new Float32Array(64) });
      (validateShape as jest.Mock).mockResolvedValue(matchedShape);
      const ranked = await recognizePrepared({ imageData: new Float32Array(76800), ink: new Uint8Array(25600).fill(255) }, 1, {expectedCharacter:'r'});
      const passes = validityProbability === .85 || validityProbability === 1;
      expect(isValidWritingResult('r',ranked)).toBe(passes);
      expect(validateShape).toHaveBeenCalledTimes(Number(passes));
      if (passes) expect(jest.mocked(validateShape).mock.calls[0][2]).toBe('d');
      else expect(ranked[0]).toMatchObject({rejection:'invalid-handwriting'});
    }
  );

  it('does not combine spatial and similarity passes from different references', () => {
    const ref = new Uint8Array(160*160);
    for (let y=30;y<130;y++) ref.fill(255,y*160+60,y*160+70);
    const partial = ref.slice();
    partial.fill(0,80*160);
    const fields = learnerFields(ref,false);
    const profile = 'ocr_validity_snn_ssim_spatial';
    const dissimilar = compareReference(fields, Float32Array.of(1),ref,[-1],0,profile);
    const missing = compareReference(fields, Float32Array.of(1),partial,[1],1,profile);
    expect(dissimilar.extra_fraction).toBe(0);
    expect(dissimilar.fusion).toBeLessThan(.76);
    expect(missing.fusion).toBeGreaterThan(.76);
    expect(missing.extra_fraction).toBeGreaterThan(similarity_policy.selected_policy.spatial_limits.extra_fraction);
    expect([dissimilar,missing].some(m=>m.passed)).toBe(false);
  });

  it('rechecks every spatial maximum, validity and fusion at the award boundary', () => {
    const p = { label:'a',classIndex:0,probability:.8,shape:matchedShape };
    expect(isValidWritingResult('a',[p])).toBe(true);
    for (const [key,value] of Object.entries(similarity_policy.selected_policy.spatial_limits)) {
      expect(isValidWritingResult('a',[{...p,shape:{...matchedShape,[key]:value+1e-6}}])).toBe(false);
    }
    for (const shape of [{fusion:.75},{validityProbability:undefined},{referenceIndex:4},{snn:NaN}]) {
      expect(isValidWritingResult('a',[{...p,shape:{...matchedShape,...shape}}])).toBe(false);
    }
  });
}
