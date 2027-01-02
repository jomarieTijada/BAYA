import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { createAudioPlayer } from 'expo-audio';
import { resolvePronunciation } from '../../../../../content/audio';
import { WordPaper } from '../../writing/WordPaper';
import { playCue } from '../../../../../application/audio/effects';
import { order, type Topic } from '../../../../../content/wordLevel';
import { advance, current, deck, initial, type Run } from '../../../../../application/wordLevel/session';
import { openPilot, submitPilot } from '../../../../../application/wordLevel/progress';
import { WordLevelScreen } from '../WordLevelScreen';

let mockTopic: Topic;
jest.mock('../../../../../application/audio/effects', () => ({ playCue: jest.fn() }));
jest.mock('../../../../../application/services/localLearnerService', () => ({
  localLearnerService: { getActiveLearner: jest.fn().mockResolvedValue(null) },
}));
let mockFromLesson: string | undefined;
const mockRouter = { dismissTo: jest.fn(), replace: jest.fn() };
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ topic: mockTopic, fromLesson: mockFromLesson }),
  useRouter: () => mockRouter,
  useFocusEffect: (callback: () => void | (() => void)) => {
    jest.requireActual('react').useEffect(callback, [callback]);
  },
}));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));
jest.mock('../../../../../application/wordLevel/progress', () => ({ openPilot: jest.fn(), submitPilot: jest.fn() }));
jest.mock('../../../ui/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('../../../../audio/PronunciationButton', () => ({ PronunciationButton: () => null }));
jest.mock('../../../branding/BayaMascot', () => ({ BayaMascot: () => null }));

beforeEach(() => {
  jest.clearAllMocks();
  mockFromLesson = undefined;
  jest.mocked(submitPilot).mockImplementation(async (pilot, id, action) => ({
    ...pilot, runs: pilot.runs.map(run => run.topic === id ? advance(run, action) : run),
  }));
});

function open(run: Run) {
  mockTopic = run.topic;
  const runs = order.map(initial);
  const index = order.indexOf(mockTopic);
  for (const prior of runs.slice(0, index)) prior.completed = true;
  runs[index] = run;
  jest.mocked(openPilot).mockResolvedValue({ owner: 'test', preview: true, runs });
  render(<WordLevelScreen />);
}

// The story spread enables touches only after receiving its first layout.
function measurePage() {
  fireEvent(screen.getByTestId('storybook-page'), 'layout', {
    nativeEvent: { layout: { width: 667, height: 267 } },
  });
}

it('plays SAPA in order, stops on a new choice and leaves grading to Check', async () => {
  open({ ...initial('p1'), cursor: 3, revision: 3 });
  const play = await screen.findByLabelText('Play pronunciation of SAPA');
  measurePage();
  expect(screen.getByTestId('word-cue-SAPA')).toBeTruthy();
  expect(screen.queryByText('Your turn')).toBeNull();
  const audio = jest.mocked(createAudioPlayer);
  const finishLast = () => audio.mock.results.at(-1)!.value.addListener.mock.calls[0][1];
  fireEvent.press(play);
  expect(audio).toHaveBeenLastCalledWith(resolvePronunciation('SA').entry!.source, { updateInterval: 100 });
  const first = finishLast();
  act(() => first({ didJustFinish: true }));
  expect(audio).toHaveBeenLastCalledWith(resolvePronunciation('PA').entry!.source, { updateInterval: 100 });
  expect(screen.getByLabelText('Check')).toBeDisabled();
  fireEvent.press(play);
  const interrupted = finishLast();
  fireEvent.press(screen.getByLabelText('MA'));
  act(() => interrupted({ didJustFinish: true }));
  expect(audio).toHaveBeenCalledTimes(4);
  expect(audio).toHaveBeenLastCalledWith(resolvePronunciation('MA').entry!.source, { updateInterval: 100 });
  expect(screen.getByLabelText('MA')).toBeSelected();
  expect(screen.getByLabelText('Check')).toBeEnabled();
  expect(submitPilot).not.toHaveBeenCalled();
});

it('keeps the missing-syllable diagram visible without a partial reading', async () => {
  open({ ...initial('s5'), cursor: 3, revision: 3 });
  await screen.findByTestId('word-reference');
  measurePage();
  expect(screen.getByText('KAIBIGAN')).toBeTruthy();
  expect(screen.queryByLabelText('Play pronunciation of KAIBIGAN')).toBeNull();
});

it.each([
  ['p1', 'syllables', 'Recognize syllables'],
  ['s1', 'words', 'Build a word'],
] as const)('uses the shared reading page and keeps the exercise gated for %s', async (topic, section, title) => {
  open(initial(topic));
  expect(await screen.findByTestId('story-content')).toBeTruthy();
  expect(screen.getByTestId('activity-header')).toBeTruthy();
  expect(screen.getByText(title)).toBeTruthy();
  expect(screen.queryByText(/^\d+ \/ \d+$/)).toBeNull();
  measurePage();
  fireEvent.press(screen.getByLabelText('Enlarge diagram'));
  fireEvent.press(screen.getByLabelText('Close'));
  fireEvent.press(screen.getByLabelText('Next'));
  expect(screen.getByLabelText('Start activity')).toBeEnabled();
  expect(screen.queryByTestId('choice-0')).toBeNull();
  fireEvent.press(screen.getByLabelText('Previous step'));
  expect(screen.getByTestId('story-content')).toBeTruthy();
  expect(submitPilot).not.toHaveBeenCalled();
  fireEvent.press(screen.getByLabelText('Next'));
  fireEvent.press(screen.getByLabelText('Start activity'));
  expect(await screen.findByTestId('choice-0')).toBeTruthy();
  expect(screen.getByTestId('storybook-page')).toBeTruthy();
  expect(screen.getByTestId('story-navigation')).toBeTruthy();
  expect(screen.queryByText(/^\d+ \/ \d+$/)).toBeNull();
  expect(screen.getByLabelText('Check')).toBeDisabled();
  measurePage();
  fireEvent.press(screen.getByTestId('choice-0'));
  if (topic === 's1') {
    expect(screen.getByLabelText('Check')).toBeDisabled();
    fireEvent.press(screen.getByTestId('choice-1'));
  }
  expect(screen.getByLabelText('Check')).toBeEnabled();
  fireEvent.press(screen.getByLabelText('Previous step'));
  expect(screen.getByTestId('story-content')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Next'));
  expect(screen.getByLabelText('Check')).toBeEnabled();
  expect(submitPilot).toHaveBeenCalledTimes(1);
  fireEvent.press(screen.getByLabelText('Back'));
  expect(mockRouter.dismissTo).toHaveBeenLastCalledWith({ pathname: '/learner/lessons', params: { section } });
});

it.each(['p6', 's7'] as const)('waits before starting %s and never resubmits during review', async topic => {
  const run = initial(topic);
  open(run);
  expect(await screen.findByText('Quiz · 10 questions')).toBeTruthy();
  expect(submitPilot).not.toHaveBeenCalled();
  fireEvent.press(screen.getByLabelText('Start quiz'));
  await screen.findByTestId('choice-0');
  measurePage();
  const guided = current({ ...run, cursor: 1 })!;
  for (const index of guided.answer) fireEvent.press(screen.getByTestId('choice-' + index));
  fireEvent.press(screen.getByLabelText('Check'));
  fireEvent.press(await screen.findByLabelText('Next'));
  expect(screen.getByLabelText('Submit')).toBeDisabled();
  measurePage();
  fireEvent.press(screen.getByTestId('choice-0'));
  fireEvent.press(screen.getByLabelText('Submit'));
  await waitFor(() => expect(screen.getByLabelText('Submit')).toBeDisabled());
  fireEvent.press(screen.getByLabelText('Previous step'));
  expect(screen.getByText('Answer submitted')).toBeTruthy();
  expect(screen.getByTestId('choice-0')).toBeDisabled();
  expect(screen.getByTestId('choice-0').props.accessibilityState.selected).toBe(true);
  fireEvent.press(screen.getByLabelText('Next'));
  expect(screen.getByLabelText('Submit')).toBeDisabled();
  expect(submitPilot).toHaveBeenCalledTimes(3);
});

it('navigates between topics only from the first step or the completed summary', async () => {
  const run = initial('p5');
  open({ ...run, completed: true, cursor: deck(run).length });
  fireEvent.press(await screen.findByLabelText('Next topic'));
  expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/learner/word-level', params: { topic: 'p6', fromLesson: '1' } });
  expect(submitPilot).not.toHaveBeenCalled();
});

it.each(['p6', 's1'] as const)('waits for Resume when Next leads to an unfinished %s', async topic => {
  mockFromLesson = '1';
  open(advance(initial(topic), { type: 'next', values: [] }));
  const resume = await screen.findByLabelText(topic === 'p6' ? 'Resume quiz' : 'Resume activity');
  expect(screen.queryByTestId('choice-0')).toBeNull();
  fireEvent.press(resume);
  expect(screen.getByTestId('choice-0')).toBeTruthy();
  expect(submitPilot).not.toHaveBeenCalled();
});

it.each([['p3', 'p4'], ['p6', 's1'], ['s4', 's5']] as const)('celebrates the module after %s before continuing', async (topic, next) => {
  const run = initial(topic);
  open({ ...run, completed: true, cursor: deck(run).length });
  fireEvent.press(await screen.findByLabelText('Finish'));
  expect(screen.getByText('Module complete!')).toBeTruthy();
  expect(playCue).toHaveBeenCalledWith('module');
  expect(mockRouter.replace).not.toHaveBeenCalled();
  fireEvent.press(screen.getByLabelText('Continue'));
  expect(playCue).toHaveBeenLastCalledWith('next');
  expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/learner/word-level', params: { topic: next, fromLesson: '1' } });
});

it('returns from the first word page to the preceding topic', async () => {
  open(initial('s1'));
  fireEvent.press(await screen.findByLabelText('Go back to the previous topic'));
  expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/learner/word-level', params: { topic: 'p6' } });
  expect(submitPilot).not.toHaveBeenCalled();
});

it('keeps ink intact when reviewing a previous step in writing practice', async () => {
  open({ ...initial('p5'), cursor: 2, revision: 2 });
  await screen.findByTestId('word-viewport');
  const ink = [[{ x: 0.2, y: 0.4 }, { x: 0.6, y: 0.8 }]];
  act(() => screen.UNSAFE_getByType(WordPaper).props.change(0, ink));
  fireEvent.press(screen.getByLabelText('Previous step'));
  expect(screen.getByTestId('story-content')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Next'));
  expect(screen.UNSAFE_getByType(WordPaper).props.ink[0]).toEqual(ink);
  expect(submitPilot).not.toHaveBeenCalled();
});


it('keeps the BON build editable and checks only a complete sequence', async () => {
  open({ ...initial('p4'), cursor: 5, revision: 5 });
  await screen.findByTestId('answer-line');
  measurePage();
  expect(screen.getAllByTestId('answer-slot')).toHaveLength(2);
  fireEvent.press(screen.getByTestId('choice-0'));
  expect(screen.getByLabelText('Check')).toBeDisabled();
  fireEvent.press(screen.getByTestId('choice-1'));
  expect(screen.getByLabelText('Check')).toBeEnabled();
  expect(screen.getByTestId('choice-2')).toBeDisabled();
  fireEvent.press(screen.getByTestId('placed-0'));
  expect(screen.getByTestId('choice-2')).toBeEnabled();
  expect(screen.getByLabelText('Check')).toBeDisabled();
});

it('shows a single reference without printing the answer to guided BA reading', async () => {
  open({ ...initial('p5'), cursor: 1, revision: 1 });
  await screen.findByTestId('word-reference');
  measurePage();
  expect(screen.getAllByText('BA')).toHaveLength(1);
});

it('keeps the guide and clear confirmation on the same page as both signs', async () => {
  open({ ...initial('p5'), cursor: 2, revision: 2 });
  await screen.findByTestId('word-viewport');
  expect(screen.getAllByTestId('writing-canvas')).toHaveLength(2);
  expect(screen.getAllByTestId('writing-trace-guide')).toHaveLength(2);
  fireEvent.press(screen.getByLabelText('Guide'));
  expect(screen.queryByTestId('writing-trace-guide')).toBeNull();
  expect(screen.queryByLabelText('Pan')).toBeNull();
  act(() => screen.UNSAFE_getByType(WordPaper).props.change(1, [[{ x: 0.3, y: 0.3 }]]));
  fireEvent.press(screen.getByLabelText('Clear all'));
  expect(screen.queryByLabelText('Guide')).toBeNull();
  fireEvent.press(screen.getByLabelText('Keep ink'));
  expect(screen.getByLabelText('Compare')).toBeEnabled();
  fireEvent.press(screen.getByLabelText('Clear all'));
  fireEvent.press(screen.getByLabelText('Erase entire page'));
  expect(screen.getByLabelText('Compare')).toBeDisabled();
});
