import { matchedShape } from '../../../../../test-utils/v4Shape';
import { presentTopPrediction } from '../recognitionPresentation';
import React from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { BayaWritingGuide } from '../BayaWritingGuide';
import { writingClassId } from '../../../../../content/writingMastery';
import { StorySpeechBubble } from '../../story/StorySpeechBubble';
import { SpeechBubbleColors } from '../../../ui/speechBubbleStyles';
jest.mock('../../../branding/BayaMascot', () => ({ BayaMascot: () => null }));
it('confirms quiz success without displaying the answer or confidence', () => {
  const prediction = presentTopPrediction({classIndex:writingClassId('ga'),label:'ga',probability:.996});
  render(<BayaWritingGuide assessment recognition={{status:'success',accepted:true,prediction}} targetClass="ga" mascotSize={64}/>);
  expect(screen.getByTestId('baya-correctness-message')).toBeTruthy();
  expect(screen.queryByTestId('baya-predicted-class')).toBeNull();
  expect(screen.queryByText('GA')).toBeNull();
  expect(screen.queryByTestId('baya-confidence-percentage')).toBeNull();
});
it('withholds praise on a failed structural assessment even with a stale success flag', () => {
  const prediction = presentTopPrediction({classIndex:writingClassId('ba'),label:'ba',probability:.999});
  render(<BayaWritingGuide mascotSize={64} targetClass="ba" recognition={{
    status:'success',accepted:true,prediction,shapeReason:{...matchedShape,passed:false,reason:'shape'}
  }} />);
  expect(screen.queryByTestId('baya-predicted-class')).toBeNull();
  expect(screen.getByText('Check the overall shape and try again.')).toBeTruthy();
});
it('explains an incomplete E/I wave without showing a high-confidence match or praise', () => {
  const prediction = presentTopPrediction({classIndex:writingClassId('e_i'),label:'e_i',probability:.999});
  render(<BayaWritingGuide guided mascotSize={64} targetClass="e_i"
    recognition={{status:'success',accepted:false,prediction,
      shapeReason:{...matchedShape,passed:false,reason:'shape',vowelIssue:'lower-wave'}}} />);
  expect(screen.getByText('Make two waves in the lower stroke.')).toBeTruthy();
  expect(screen.queryByText('Great!')).toBeNull();
  expect(screen.queryByTestId('baya-confidence-percentage')).toBeNull();
});
it('shares the lesson paper, border, radius and shadow while pointing to the mascot below', () => {
  render(<><StorySpeechBubble takeawayText="Aralin" compact={false} effectiveLandscape={false} isDesktop={false} isTablet={false} stackGuide={false} /><BayaWritingGuide recognition={{ status: 'idle' }} targetClass="A" mascotSize={80} /></>);
  const lesson = StyleSheet.flatten(screen.getByTestId('story-speech-bubble').props.style);
  const writing = StyleSheet.flatten(screen.getByTestId('baya-result-bubble').props.style);
  for (const key of ['backgroundColor', 'borderColor', 'borderWidth', 'borderRadius', 'shadowColor', 'shadowOpacity', 'elevation']) expect(writing[key]).toEqual(lesson[key]);
  expect(writing.backgroundColor).toBe(SpeechBubbleColors.paper);
  expect(screen.getByTestId('speech-tail-bottom', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByTestId('speech-tail-right', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByText("Let's write!")).toBeTruthy();
});
it('preserves accepted/rejected feedback and raw probabilities with the same bubble treatment', () => {
  const prediction = { classIndex: 0, label: 'A', probability: .92 };
  const view = render(<BayaWritingGuide recognition={{ status: 'success', accepted:true, prediction: presentTopPrediction(prediction) }} targetClass="A" mascotSize={64} dense />);
  expect(screen.getByText("Great!")).toBeTruthy();
  expect(screen.queryByTestId("baya-predicted-glyph")).toBeNull();
  expect(screen.getByText('92.0%')).toBeTruthy();
  view.rerender(<BayaWritingGuide recognition={{ status: 'success', accepted:false, prediction: presentTopPrediction({ ...prediction, probability: .79 }) }} targetClass="a" mascotSize={64} dense />);
  expect(screen.queryByTestId("baya-confidence-percentage")).toBeNull();
  expect(StyleSheet.flatten(screen.getByTestId('baya-result-bubble').props.style).borderColor).toBe(SpeechBubbleColors.border);
  view.rerender(<BayaWritingGuide recognition={{ status: 'error' }} targetClass="A" mascotSize={64} dense />);
  const message = screen.getByText("BAYA couldn't check your writing. Try again.");
  expect(message.props.numberOfLines).toBeUndefined();
});

it('fits the mascot below a result bubble within the space reserved beneath the stars', async () => {
  render(<BayaWritingGuide fillHeight recognition={{ status: 'success', accepted:true, prediction: presentTopPrediction({ classIndex: 0, label: 'A', probability: .99 }) }} targetClass="A" mascotSize={180} dense />);
  fireEvent(screen.getByTestId('baya-writing-guide'), 'layout', { nativeEvent: { layout: { width: 160, height: 120 } } });
  fireEvent(screen.getByTestId('baya-result-bubble'), 'layout', { nativeEvent: { layout: { width: 160, height: 60 } } });
  await act(async () => {});
  const mascot = StyleSheet.flatten(screen.getByTestId('baya-writing-mascot').props.style);
  expect(mascot.height + 60 + 16).toBeLessThanOrEqual(120);
  expect(screen.queryByTestId('baya-predicted-glyph')).toBeNull();
});

it.each([
  [true, 'Check the shape against the guide.'],
  [false, 'Check the overall shape and try again.'],
] as const)('uses neutral structural feedback with the guide visible (%s)', (guided, message) => {
  const prediction = presentTopPrediction({classIndex:0, label:'a', probability:.999});
  render(<BayaWritingGuide guided={guided} mascotSize={80} targetClass="A"
    recognition={{status:'success', accepted:false, prediction, shapeReason:{...matchedShape,
      passed:false, reason:'shape', extra_fraction:.27}}} />);
  expect(screen.getByText(message)).toBeTruthy();
  expect(screen.queryByText(/extra mark/)).toBeNull();
});

it.each([
  ['extra-ink', 'Check your strokes and try again.'],
  ['missing-ink', 'Check if a part is missing.'],
  ['shape', 'Check the overall shape and try again.'],
] as const)('hides confidence after a structural rejection (%s)', (reason, message) => {
  render(<BayaWritingGuide mascotSize={64} targetClass="a"
    recognition={{status:'success', accepted:false, prediction:presentTopPrediction({classIndex:0,label:'a',probability:.999}),
      shapeReason:{...matchedShape,passed:false,reason}}} />);
  expect(screen.getByText(message)).toBeTruthy();
  expect(screen.queryByText('Recognized Character')).toBeNull();
  expect(screen.queryByTestId('baya-confidence-percentage')).toBeNull();
});

it.each([
  ['empty', 'Write in the box before checking.'],
  ['too-small', 'Write a little bigger and try again.'],
  ['error', "BAYA couldn't check your writing. Try again."],
] as const)('shows the localized %s guidance without a recognition row', (status, message) => {
  render(<BayaWritingGuide mascotSize={64} targetClass="a" recognition={{status}} />);
  expect(screen.getByText(message)).toBeTruthy();
  expect(screen.queryByText('Recognized Character')).toBeNull();
});
