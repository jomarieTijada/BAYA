import { isV8 } from '../../../../../ml/bayaModelConfig';
import { matchedShape } from '../../../../../test-utils/v4Shape';
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { BayaDialog } from '../../../ui/BayaDialog';
import { HintButton } from '../../rewards/HintButton';
import { QuestionScreen } from '../QuestionScreen';
import { WritingCanvas } from '../../writing/WritingCanvas';
import { characterActivities } from '../../../../../content/characterActivities';
import { gavinoGuides } from '../../../../../content/gavinoGuides';
import type { SetAttempt } from '../../../../../application/characterActivities/assessment';
import { characterActivityService as service } from '../../../../../application/services/characterActivityService';
import { recognizeQuizWriting } from '../../../../../application/characterActivities/quizWriting';
import { writingClassId } from '../../../../../content/writingMastery';

jest.mock('../../../../../application/services/characterActivityService', () => ({ characterActivityService: {submit: jest.fn(), advance: jest.fn(), failure: jest.fn().mockResolvedValue(undefined)} }));
jest.mock('../../../../../application/characterActivities/quizWriting', () => ({ recognizeQuizWriting: jest.fn() }));
jest.mock('../../../../localization/LocalizationProvider', () => ({ useLocalization: () => ({language:'en',text:(s:string)=>s}) }));
jest.mock('../../../../audio/usePronunciation', () => ({usePronunciation:()=>({phase:'ready',pronounce:jest.fn()})}));
jest.mock('react-native-safe-area-context', () => ({...jest.requireActual('react-native-safe-area-context'), useSafeAreaInsets: () => ({top:0,right:0,bottom:0,left:0})}));
jest.mock('../../../../../application/services/localDatabase', () => ({ getReadyDatabase: async () => ({}) }));
jest.mock('../../../../../application/rewards/wallet', () => ({ readWallet: async () => ({balance:223}) }));
jest.mock('../../../../../application/rewards/hints', () => ({
  resolveHint: () => ({level:'clue'}), loadHint: async () => ({balance:223,hint:null}),
  redeemHint: async () => ({level:'clue',en:'Trace the character.',tl:'Sundan ang gabay.'}),
}));
jest.mock('../../writing/WritingCanvas', () => ({WritingCanvas: ({onChange,onSizeChange,hintImage}: {hintImage?:number;onChange: (s: unknown)=>void;onSizeChange:(s:unknown)=>void}) => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return <Pressable accessibilityLabel="Draw test strokes" onPress={() => {onSizeChange({width:300,height:250});onChange([[{x:.2,y:.2},{x:.4,y:.5},{x:.7,y:.7}]]);}}><Text>{hintImage === undefined ? "Blank canvas" : "Tracing guide"}</Text></Pressable>;
}}));
function fixture(activityIndex: number) {
  const activity = characterActivities[activityIndex], set = activity.sets[0], question = set.questions[0];
  const attempt: SetAttempt = {version:1,id:'test',profileId:'learner',activityId:activity.id,setId:set.id,startedAt:new Date().toISOString(),updatedAt:new Date().toISOString(),cursor:0,responses:[],failures:[],syncState:'local-only'};
  const onChange = jest.fn();
  render(<QuestionScreen {...{activity,question,attempt,onChange}} />);
  return {activity,question,attempt,onChange};
}
beforeEach(() => jest.clearAllMocks());
it('does not expose the listening cue and cannot score before audio', () => {
  fixture(0); expect(screen.queryByText('BA')).toBeNull();
  fireEvent.press(screen.getByTestId('answer-B')); fireEvent.press(screen.getByLabelText('Next'));
  expect(service.submit).not.toHaveBeenCalled();
});
it('selection needs explicit submission and blocks repeated clicks while saving', async () => {
  (service.submit as jest.Mock).mockImplementation(() => new Promise(() => {}));
  fixture(1); fireEvent.press(screen.getByTestId('answer-B')); expect(service.submit).not.toHaveBeenCalled();
  // Native Pressable normalizes ARIA props into accessibilityState; the browser
  // restart harness separately asserts the actual DOM aria-checked attribute.
  expect(screen.getByTestId('answer-B').props.accessibilityState.checked).toBe(true);
  expect(screen.getByTestId('answer-A').props.accessibilityState.checked).toBe(false);
  fireEvent.press(screen.getByLabelText('Next')); fireEvent.press(screen.getByLabelText('Next'));
  expect(service.submit).toHaveBeenCalledTimes(1);
});
it('shows the exact underlined target and sends real canvas data to the inference boundary', async () => {
  const {attempt,onChange} = fixture(3);
  expect(screen.getByTestId('underlined-syllable').props.children).toBe('GA');
  (recognizeQuizWriting as jest.Mock).mockResolvedValue([{label:'ga',classIndex:writingClassId('ga'),shape:matchedShape,probability:.96}]);
  (service.submit as jest.Mock).mockResolvedValue(attempt);
  fireEvent.press(screen.getByLabelText('Draw test strokes')); fireEvent.press(screen.getByLabelText('Check'));
  await waitFor(() => expect(onChange).toHaveBeenCalled());
  expect(recognizeQuizWriting).toHaveBeenCalledWith(expect.any(Array), {width:300,height:250}, 'ga');
});
it('uncertain recognition gives a retry without a scored response', async () => {
  fixture(3); (recognizeQuizWriting as jest.Mock).mockResolvedValue([{label:'ga',classIndex:writingClassId('ga'),probability:.6}]);
  fireEvent.press(screen.getByLabelText('Draw test strokes')); fireEvent.press(screen.getByLabelText('Check'));
  await waitFor(() => expect(service.failure).toHaveBeenCalledWith(expect.anything(), 'low-confidence', undefined, isV8 ? expect.objectContaining({ subtype: 'low-confidence' }) : undefined));
  expect(service.submit).not.toHaveBeenCalled();
});
it.each([
  ['separate-ink', 'Check for a stray stroke. Write one character.'],
  [[{label:'ge_gi',classIndex:writingClassId('ge_gi'),shape:matchedShape,probability:.999}], 'Try writing the requested character.'],
  [[{label:'ga',classIndex:writingClassId('ga'),shape:{...matchedShape,passed:false,reason:'extra-ink'},probability:.999}], 'Check your strokes and try again.'],
] as const)('keeps %j ungraded and gives specific feedback without showing predictions', async (result, message) => {
  fixture(3);
  (recognizeQuizWriting as jest.Mock).mockResolvedValue(result);
  fireEvent.press(screen.getByLabelText('Draw test strokes'));
  fireEvent.press(screen.getByLabelText('Check'));
  await screen.findByText(message);
  expect(screen.queryByTestId('baya-predicted-class')).toBeNull();
  expect(screen.queryByTestId('baya-confidence-percentage')).toBeNull();
  expect(service.submit).not.toHaveBeenCalled();
});
if (isV8) {
  it.each(['no_class','fusion'])('logs the quiz retry subtype %s without scoring or revealing it', async kind => {
    fixture(3);
    const shape = { ...matchedShape, passed:false,
      v8:{ ...matchedShape.v8!, outcome:'uncertain drawing', pairs:matchedShape.v8!.pairs.map(p=>({...p,ssim:0,snn:0})) } };
    (recognizeQuizWriting as jest.Mock).mockResolvedValue([kind === 'no_class'
      ? {label:'no_class',classIndex:59,probability:.97}
      : {label:'ga',classIndex:writingClassId('ga'),probability:.999,shape}]);
    fireEvent.press(screen.getByLabelText('Draw test strokes'));
    fireEvent.press(screen.getByLabelText('Check'));
    const reason = kind === 'no_class' ? 'validated-non-baybayin' : 'structure-retry';
    await waitFor(() => expect(service.failure).toHaveBeenCalledWith(expect.anything(),reason,undefined,
      expect.objectContaining({subtype: kind === 'no_class' ? reason : 'fusion',points:3,extent:expect.closeTo(150, 6)})));
    if (kind === 'fusion') {
      expect(service.failure).toHaveBeenCalledWith(expect.anything(),reason,undefined,
        expect.objectContaining({ target:'ga', predicted:'ga', raw:.999, validity:expect.any(Number),
          similarity:expect.any(Number), geometry:expect.any(Number), bend:expect.any(Number) }));
    }
    expect(service.submit).not.toHaveBeenCalled();
    expect(screen.queryByTestId('baya-confidence-percentage')).toBeNull();
    expect(screen.queryByTestId('baya-predicted-class')).toBeNull();
  });
}
it('inference failure retains the drawing and permits a retry without grading', async () => {
  fixture(3); (recognizeQuizWriting as jest.Mock).mockRejectedValue(new Error('runtime unavailable'));
  fireEvent.press(screen.getByLabelText('Draw test strokes')); fireEvent.press(screen.getByLabelText('Check'));
  await waitFor(() => expect(service.failure).toHaveBeenCalled());
  expect(service.submit).not.toHaveBeenCalled(); expect(screen.getByTestId('writing-clear-button')).toBeTruthy();
});

it('uses the canonical lesson layout, target reference, tracing configuration and controls', () => {
  fixture(3);
  expect(screen.getByTestId('canonical-writing-layout')).toBeTruthy();
  expect(screen.getByTestId('writing-reference-card')).toBeTruthy();
  expect(screen.queryByLabelText(/^Simbolo ng /)).toBeNull();
  expect(recognizeQuizWriting).not.toHaveBeenCalled();
  expect(screen.getByTestId('writing-undo-button')).toBeTruthy();
  expect(screen.getByTestId('writing-clear-button')).toBeTruthy();
  expect(screen.getByTestId('writing-confidence-card')).toBeTruthy();
  expect(screen.queryByTestId('assessment-slide')).toBeNull();
});
it('checked multiple choice stays in one slide and advances only on Continue', async () => {
  const activity=characterActivities[1],set=activity.sets[0],question=set.questions[0];
  const attempt: SetAttempt={version:1,id:'checked',profileId:'learner',activityId:activity.id,setId:set.id,startedAt:new Date().toISOString(),updatedAt:new Date().toISOString(),cursor:0,responses:[{questionId:question.id,answer:{kind:'choice',optionId:question.type==='multiple-choice'?question.options[1].id:''},correct:true,answeredAt:new Date().toISOString()}],failures:[],syncState:'local-only'};
  const onChange=jest.fn();(service.advance as jest.Mock).mockResolvedValue({...attempt,cursor:1});
  render(<QuestionScreen {...{activity,question,attempt,onChange}} />);
  expect(screen.getAllByTestId('assessment-slide')).toHaveLength(1);
  expect(screen.getAllByRole('radio')).toHaveLength(3);
  expect(screen.queryByTestId('quiz-instruction')).toBeNull();
  expect(screen.queryByLabelText('Check Answer')).toBeNull();
  expect(service.advance).not.toHaveBeenCalled();
  fireEvent.press(screen.getByLabelText('Next'));
  await waitFor(()=>expect(onChange).toHaveBeenCalledWith(expect.objectContaining({cursor:1})));
  expect(service.advance).toHaveBeenCalledTimes(1);
});

it('saves the selected choice and advances with one Next press', async () => {
  const {attempt, question, onChange} = fixture(1);
  const saved = {...attempt, responses: [{questionId:question.id, correct:true}]};
  (service.submit as jest.Mock).mockResolvedValue(saved);
  (service.advance as jest.Mock).mockResolvedValue({...saved,cursor:1});
  fireEvent.press(screen.getByTestId('answer-B'));
  fireEvent.press(screen.getByLabelText('Next'));
  await waitFor(() => expect(onChange).toHaveBeenCalledWith(expect.objectContaining({cursor:1})));
  expect(service.advance).toHaveBeenCalledWith(saved);
});

it('keeps instructions hidden until BAYA is tapped, and lets the learner dismiss them', () => {
  fixture(1);
  expect(screen.queryByTestId('quiz-instruction')).toBeNull();
  expect(screen.getByText('Which sound matches this character?')).toBeTruthy();
  fireEvent.press(screen.getByTestId('quiz-help-button'));
  expect(screen.getByTestId('quiz-instruction')).toBeTruthy();
  expect(screen.getByTestId('story-speech-bubble')).toBeTruthy();
  expect(screen.getByTestId('speech-tail-bottom', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByText('Look at the Baybayin character and choose its romanized equivalent.')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Isara ang mensahe ni BAYA'));
  expect(screen.queryByTestId('quiz-instruction')).toBeNull();
});

it('reveals a handwriting guide only after the quiz hint is redeemed', async () => {
  fixture(3);
  expect(screen.getByText('Blank canvas')).toBeTruthy();
  await waitFor(() => expect(screen.getByTestId('assessment-hint')).toBeEnabled());
  expect(screen.getByLabelText('Hint · 5 coins')).toBeTruthy();
  fireEvent.press(screen.getByTestId('assessment-hint'));
  expect(screen.queryByText('Tracing guide', {includeHiddenElements:true})).toBeNull();
  fireEvent.press(screen.getByText(/Your coins/));
  expect(screen.getByText('How to Earn Coins')).toBeTruthy();
  expect(screen.queryByText('Tracing guide', {includeHiddenElements:true})).toBeNull();
  fireEvent.press(screen.getByRole('button', {name:'Close reward guide'}));
  fireEvent.press(screen.getByText('Use hint'));
  await screen.findByText('Tracing guide');
  expect(screen.UNSAFE_getByType(WritingCanvas).props.hintImage).toBe(gavinoGuides.ga.source);
});

it('shows the matching hint after confirming the ten-coin purchase without rendering raw text in the dialog', async () => {
  const activity = characterActivities[1], set = activity.sets[0], question = set.questions[0];
  const attempt: SetAttempt = {version:1,id:'pair',profileId:'learner',activityId:activity.id,setId:set.id,startedAt:'',updatedAt:'',cursor:0,responses:[],failures:[],syncState:'local-only'};
  render(<HintButton attempt={attempt} question={question} disabled={false} />);
  const button = screen.getByTestId('assessment-hint');
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.press(button);
  expect(screen.getByText('Your coins · 223 → 213')).toBeTruthy();
  const dialogChildren = () => React.Children.toArray(screen.UNSAFE_getByType(BayaDialog).props.children);
  expect(dialogChildren().some(child => typeof child === 'string')).toBe(false);
  fireEvent.press(screen.getByText('Use hint'));
  await screen.findByText('Your hint');
  expect(dialogChildren().some(child => typeof child === 'string')).toBe(false);
});

it('keeps wrong handwriting predictions and the target out of quiz retry feedback', async () => {
  fixture(3);
  (recognizeQuizWriting as jest.Mock).mockResolvedValue([{label:'ma',classIndex:writingClassId('ma'),shape:matchedShape,probability:.999}]);
  fireEvent.press(screen.getByLabelText('Draw test strokes'));
  fireEvent.press(screen.getByLabelText('Check'));
  const guidance = await screen.findByTestId('baya-correctness-message');
  expect(guidance.props.children).toBe("Try writing the requested character.");
  expect(screen.queryByText('Recognized Character')).toBeNull();
  expect(screen.queryByTestId('baya-confidence-percentage')).toBeNull();
  expect(service.submit).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Try again')).toBeTruthy();
});
