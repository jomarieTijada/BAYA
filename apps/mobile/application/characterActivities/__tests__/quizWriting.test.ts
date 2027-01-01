import '../../../test-utils/v6Selection';
import { quizFrame, recognizeQuizWriting } from '../quizWriting';
import { captureWritingRgba, recognizePrepared, CAPTURE_SIZE } from '../../../ml/writingRecognition';

jest.mock('../../../ml/writingRecognition', () => ({
  ...jest.requireActual('../../../ml/writingRecognition'),
  captureWritingRgba: jest.fn(),
  recognizePrepared: jest.fn(),
}));

const geometry = { width: 410, height: 202 };
const strokes = [
  [{x:0.1,y:0.35,t:10},{x:0.15,y:0.4,t:20},{x:0.2,y:0.5,t:30}],
  [{x:0.14,y:0.26,t:120}],
];
it('preserves the physical aspect and a late dot on a wide quiz canvas', () => {
  const frame = quizFrame(strokes, geometry)!;
  expect(frame.geometry).toEqual({width:202,height:202});
  const [[a,,b],[dot]]=frame.strokes;
  expect((b.x-a.x)*202).toBeCloseTo(41);
  expect((b.y-a.y)*202).toBeCloseTo(0.15*202);
  expect((a.y-dot.y)*202).toBeCloseTo(0.09*202);
  expect(dot.t).toBe(120);
  const large = [[{x:0.15,y:0.2},{x:0.8,y:0.9}]];
  expect(quizFrame(large,geometry)?.strokes).toBe(large);
});
it('returns a size prompt for tiny input without sending it to the classifier', async () => {
  await expect(recognizeQuizWriting([[{x:0,y:0},{x:0.03,y:0.06}]],geometry,'ga')).resolves.toBe('too-small');
  expect(captureWritingRgba).not.toHaveBeenCalled();
});
it('blocks a separate side stroke but preserves an upper mark in the same capture', async () => {
  const image = new Uint8ClampedArray(CAPTURE_SIZE**2*4).fill(255);
  function fill(left:number, top:number, w:number, h:number) {
    for(let y=top;y<top+h;y++)for(let x=left;x<left+w;x++){
      const k=4*(y*CAPTURE_SIZE+x);
      image.fill(0,k,k+3);
    }
  }
  fill(190,220,100,100);
  fill(220,191,10,10);
  (captureWritingRgba as jest.Mock).mockReturnValue(image);
  (recognizePrepared as jest.Mock).mockResolvedValue([]);
  await recognizeQuizWriting(strokes,geometry,'ge_gi');
  expect(recognizePrepared).toHaveBeenCalledWith(expect.anything(),3,{expectedCharacter:'ge_gi', assessment:true});
  fill(340,232,10,26);
  await expect(recognizeQuizWriting([...strokes,[{x:0.26,y:0.4}]],geometry,'ge_gi')).resolves.toBe('separate-ink');
  expect(recognizePrepared).toHaveBeenCalledTimes(1);
});
