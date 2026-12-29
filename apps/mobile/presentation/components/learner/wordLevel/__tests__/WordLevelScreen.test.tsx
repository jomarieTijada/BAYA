import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { order, type Topic } from '../../../../../content/wordLevel';
import { advance, initial } from '../../../../../application/wordLevel/session';
import { openPilot, submitPilot } from '../../../../../application/wordLevel/progress';
import { WordLevelScreen } from '../WordLevelScreen';

let mockTopic: Topic;
const mockRouter = { dismissTo: jest.fn(), replace: jest.fn() };
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ topic: mockTopic }),
  useRouter: () => mockRouter,
  useFocusEffect: (callback: () => void | (() => void)) => {
    jest.requireActual('react').useEffect(callback, [callback]);
  },
}));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));
jest.mock('../../../../../application/wordLevel/progress', () => ({ openPilot: jest.fn(), submitPilot: jest.fn() }));
jest.mock('../../../ui/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('../../../../audio/PronunciationButton', () => ({ PronunciationButton: () => null }));

it.each([
  ['p1', 'syllables', 'Recognize syllables'],
  ['s1', 'words', 'Build a word'],
] as const)('uses the shared reading page and keeps the exercise gated for %s', async (topic, section, title) => {
  mockTopic = topic;
  const runs = order.map(initial);
  for (const run of runs.slice(0, order.indexOf(topic))) run.completed = true;
  jest.mocked(openPilot).mockResolvedValue({ owner: 'test', preview: true, runs });
  jest.mocked(submitPilot).mockImplementation(async (pilot, id, action) => ({
    ...pilot, runs: pilot.runs.map(run => run.topic === id ? advance(run, action) : run),
  }));
  render(<WordLevelScreen />);
  expect(await screen.findByTestId('story-content')).toBeTruthy();
  expect(screen.getByTestId('activity-header')).toBeTruthy();
  expect(screen.getByText(title)).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Continue'));
  expect(await screen.findByTestId('choice-0')).toBeTruthy();
  expect(screen.getByTestId('storybook-page')).toBeTruthy();
  expect(screen.queryByTestId('story-navigation')).toBeNull();
  expect(screen.getByLabelText('Check')).toBeDisabled();
  fireEvent.press(screen.getByLabelText('Back'));
  expect(mockRouter.dismissTo).toHaveBeenLastCalledWith({ pathname: '/learner/lessons', params: { section } });
});
