import '../../test-utils/v6Selection';
import {BAYA_MODEL_CONFIG} from '../bayaModelConfig';
import { validateShape } from '../referenceBank';
import { assessRecognition } from '../recognitionReliability';
import { isValidWritingResult, writingClassId } from '../../content/writingMastery';
import { runHybridInference } from '../bayaModel';
import { preprocessBayaImageWithTransform } from '../bayaPreprocessing';
import { recognizeWriting } from '../writingRecognition';

jest.mock('../bayaModel', () => ({ runHybridInference: jest.fn() }));
jest.mock('../referenceBank', () => ({validateShape: jest.fn(async () => ({passed:true}))}));
jest.mock('../bayaPreprocessing', () => ({
  preprocessBayaImageWithTransform: jest.fn(),
}));

const strokes = [[
  { x: 0.1, y: 0.2, t: 1000 },
  { x: 0.5, y: 0.6, t: 1020 },
  { x: 0.8, y: 0.7, t: 1040 },
]];
const originalDocument = global.document;

afterEach(() => {
  Object.defineProperty(global, 'document', { configurable: true, value: originalDocument });
  jest.clearAllMocks();
});

it('captures the actual stroke image before starting LiteRT inference', async () => {
  const drawing: string[] = [];
  const context = {
    fillRect: jest.fn(), beginPath: jest.fn(), moveTo: jest.fn(() => drawing.push('move')),
    lineTo: jest.fn(() => drawing.push('line')), stroke: jest.fn(), arc: jest.fn(), fill: jest.fn(),
    getImageData: jest.fn(() => ({ data: new Uint8ClampedArray(512 * 512 * 4) })),
  };
  Object.defineProperty(global, 'document', { configurable: true, value: {
    createElement: jest.fn(() => ({ getContext: () => context })),
  } });
  jest.mocked(preprocessBayaImageWithTransform).mockReturnValue({ imageData: new Float32Array(3 * 160 * 160).fill(0.5), ink: new Uint8Array(160*160) });
  const probabilities = new Float32Array(BAYA_MODEL_CONFIG.classCount);
  probabilities[0] = 0.7;
  probabilities[1] = 0.3;
  (runHybridInference as jest.Mock).mockResolvedValue({probabilities, embedding:new Float32Array(64)});
  const phases: string[] = [];

  // A stationary kudlit can produce both touch-down and release events.
  const tap = [{ x: 0.5, y: 0.1, t: 1050 }, { x: 0.5, y: 0.1, t: 1060 }];
  const result = await recognizeWriting([...strokes, tap], { width: 200, height: 100 }, 3, {
    onCaptureStarted: () => phases.push('captureStarted'),
    onCaptureCompleted: shapes => {
      expect(shapes).toEqual({ imageShape: [1, 3, 160, 160] });
      phases.push('captureCompleted');
    },
    onInferenceStarted: () => phases.push('inferenceStarted'),
    onInferenceCompleted: () => phases.push('inferenceCompleted'),
  });

  expect(phases).toEqual(['captureStarted', 'captureCompleted', 'inferenceStarted', 'inferenceCompleted']);
  expect(drawing).toContain('line');
  expect(context.arc).toHaveBeenCalledTimes(1);
  expect(context.fill).toHaveBeenCalledTimes(1);
  expect(preprocessBayaImageWithTransform).toHaveBeenCalledWith(expect.objectContaining({ width: 512, height: 512 }));
  expect(runHybridInference).toHaveBeenCalledWith(expect.any(Float32Array));
  expect(result[0].label).toBe('a');
  expect(result[0].probability).toBeCloseTo(0.7);
});

it('stops before inference when the browser document is missing', async () => {
  Object.defineProperty(global, 'document', { configurable: true, value: undefined });
  const phases: string[] = [];
  await expect(recognizeWriting(strokes, { width: 200, height: 100 }, 3, {
    onCaptureStarted: () => phases.push('captureStarted'),
    onCaptureCompleted: () => phases.push('captureCompleted'),
    onInferenceStarted: () => phases.push('inferenceStarted'),
  })).rejects.toThrow('BAYA drawing capture is available in the web runtime.');
  expect(phases).toEqual(['captureStarted']);
  expect(runHybridInference).not.toHaveBeenCalled();
});

function installCapture(visible = true) {
  Object.defineProperty(global, 'document', { configurable: true, value: {
    createElement: jest.fn(() => ({ getContext: () => ({
      fillRect: jest.fn(), beginPath: jest.fn(), moveTo: jest.fn(), lineTo: jest.fn(),
      stroke: jest.fn(), arc: jest.fn(), fill: jest.fn(),
      getImageData: jest.fn(() => ({ data: new Uint8ClampedArray(512 * 512 * 4) })),
    }) })),
  } });
  jest.mocked(preprocessBayaImageWithTransform).mockImplementation(() => {
    if (!visible) throw new Error('Write a visible character');
    return { imageData: new Float32Array(3 * 160 * 160).fill(0.5), ink: new Uint8Array(160*160) };
  });
}

it('does not infer a blank rendered image even if stroke metadata exists', async () => {
  installCapture(false);
  await expect(recognizeWriting(strokes)).rejects.toThrow('visible character');
  expect(runHybridInference).not.toHaveBeenCalled();
});

it.each([[], [[{ x: NaN, y: 0.5 }]], [[{ x: 1.1, y: 0.5 }]]].map(value => ({ value })))('rejects invalid drawing metadata before preprocessing', async ({ value }) => {
  installCapture();
  await expect(recognizeWriting(value)).rejects.toThrow();
  expect(preprocessBayaImageWithTransform).not.toHaveBeenCalled();
  expect(runHybridInference).not.toHaveBeenCalled();
});

it.each([null, new Float32Array(62), new Float32Array(64), new Float32Array(BAYA_MODEL_CONFIG.classCount).fill(NaN)])('does not rank invalid runtime probabilities', async output => {
  installCapture();
  (runHybridInference as jest.Mock).mockResolvedValue({probabilities:output, embedding:new Float32Array(64)});
  await expect(recognizeWriting(strokes)).rejects.toThrow();
});

it('keeps stable class-index ties and supplies the image tensor only', async () => {
  installCapture();
  const probabilities = new Float32Array(BAYA_MODEL_CONFIG.classCount);
  probabilities[0] = probabilities[1] = 0.5;
  (runHybridInference as jest.Mock).mockResolvedValue({probabilities, embedding:new Float32Array(64)});
  const ranked = await recognizeWriting(strokes);
  expect(ranked.map(p => p.classIndex)).toEqual([0, 1, 2]);
  expect(jest.mocked(runHybridInference).mock.calls[0]).toHaveLength(1);
});


if (BAYA_MODEL_CONFIG.id !== 'v4') {
  it.each([[BAYA_MODEL_CONFIG.classCount-1, 'no_class'], [2, 'wrong-character']] as const)(
    'rejects a confident non-target at index %i without matching templates',
    async (index, rejection) => {
      installCapture();
      const probabilities = new Float32Array(BAYA_MODEL_CONFIG.classCount);
      probabilities[index] = 1;
      (runHybridInference as jest.Mock).mockResolvedValue({probabilities,embedding:new Float32Array(64)});
      const ranked = await recognizeWriting(strokes, undefined, 3, {expectedCharacter:'a'});
      expect(ranked[0].rejection).toBe(rejection);
      expect(validateShape).not.toHaveBeenCalled();
      expect(isValidWritingResult('a',ranked)).toBe(false);
      if (rejection==='no_class') {
        expect(writingClassId('no_class')).toBe(-1);
        expect(assessRecognition(ranked).status).toBe('rejected');
        expect(isValidWritingResult('no_class',ranked)).toBe(false);
      }
    }
  );
}
