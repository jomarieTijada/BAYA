import '../../test-utils/v6Selection';
import { writingClassId } from '../../content/writingMastery';
import { alignedMatch } from '../handwritingAlignment';
import { compareReference, learnerFields } from '../handwritingShape';
import { assessRecognition } from '../recognitionReliability';
import { describeTopology, topologyProfile } from '../v6Topology';

// Rasterize the same stroke from coordinates independently of template sampling.
const line = [[25,35],[25,90],[35,106],[54,111],[108,29],[130,33],[134,56]];
function draw(aspect = 0, slope = 0) {
  const ink = new Uint8Array(160 * 160);
  for (let j = 1; j < line.length; j++) {
    const [x, y] = line[j - 1];
    for (let i = 0; i <= 100; i++) {
      const u = x + (line[j][0] - x) * i / 100 - 79.5;
      const v = y + (line[j][1] - y) * i / 100 - 79.5;
      const cx = Math.round(79.5 + u * (1 + aspect));
      const cy = Math.round(79.5 + v * (1 - aspect) + u * slope);
      for (let dx = -4; dx <= 4; dx++) for (let dy = -4; dy <= 4; dy++) {
        if (dx * dx + dy * dy <= 16) ink[(cy + dy) * 160 + cx + dx] = 255;
      }
    }
  }
  return ink;
}

function evaluate(ink: Uint8Array, reference: Uint8Array) {
  const learner = learnerFields(ink, false);
  const embedding = Float32Array.of(.98, Math.sqrt(1 - .98 ** 2));
  const entry = { embedding: [1, 0] };
  const original = compareReference(learner, embedding, reference, entry.embedding, 0, topologyProfile);
  const match = alignedMatch(learner, describeTopology(ink), embedding, [reference], [entry], [original]);
  return { original, match };
}

test('a close match can pass with a single change of proportions and slant', () => {
  const ink = draw(-.15, -.16);
  const reference = draw();
  const { original, match } = evaluate(ink, reference);
  expect(original.passed).toBe(false);
  expect(match).toMatchObject({
    passed: true, snn: original.snn, alignment: { aspect: -.15, shearY: -.16 },
    topology: [{ referenceIndex: 0, failures: [] }],
  });
  expect(ink).toEqual(draw(-.15, -.16));
  expect(reference).toEqual(draw());
});

test('alignment cannot add or remove a detached mark', () => {
  const ink = draw(-.15, -.16);
  const reference = draw();
  const marked = (image: Uint8Array) => {
    for (let y = 15; y < 25; y++) image.fill(255, y * 160 + 65, y * 160 + 75);
    return image;
  };
  expect(evaluate(ink, marked(reference.slice())).match).toBeUndefined();
  expect(evaluate(marked(ink), reference).match).toBeUndefined();
});

test('aligned evidence preserves the raw OCR, target and validity checks', () => {
  const { match } = evaluate(draw(-.15, -.16), draw());
  if (!match) throw Error('Expected a close match');
  const assess = (probability: number, validityProbability = .95, target = 'ta') =>
    assessRecognition([{
      classIndex: writingClassId('ta'), label: 'ta', probability, validityProbability,
      shape: { ...match, validityProbability },
    }], target);
  expect(assess(.8)).toMatchObject({ status: 'recognized', accepted: true });
  expect(assess(.79999)).toMatchObject({ status: 'rejected', reason: 'low-confidence' });
  expect(assess(.99, .84999)).toMatchObject({ status: 'rejected', reason: 'invalid-handwriting' });
  expect(assess(.99, .95, 'ba')).toMatchObject({ status: 'rejected', reason: 'wrong-character' });
});
