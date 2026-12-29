import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppButton } from '../AppButton';
import { PendingScreen, pendingDelayMs } from '../PendingIndicator';
import { PronunciationButton } from '../../../audio/PronunciationButton';
import { StoryNavigation } from '../../learner/story/StoryNavigation';

let mockPhase = 'loading';
const mockStop = jest.fn();
jest.mock('../../../audio/usePronunciation', () => ({
  usePronunciation: () => ({ phase: mockPhase, available: true, stop: mockStop, pronounce: jest.fn() }),
}));
jest.mock('../../../hooks/useReducedMotionPreference', () => ({ useReducedMotionPreference: () => true }));
jest.mock('../AppIcon', () => ({ AppIcon: () => null }));

const indicator = () => screen.queryByTestId('pending-indicator', { includeHiddenElements: true });
const advance = (ms: number) =>
  act(() => {
    jest.advanceTimersByTime(ms);
  });
beforeEach(() => {
  mockPhase = 'loading';
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

it('keeps pronunciation inside the speaker button and cancels short waits', () => {
  const sound = () => <PronunciationButton iconOnly audioId="baya-a-ba" label="Ba" language="en" />;
  const view = render(sound());
  expect(screen.getByLabelText('Play Ba pronunciation').props.accessibilityState).toMatchObject({
    busy: true,
  });
  expect(screen.queryByText(/Loading sound/)).toBeNull();
  advance(pendingDelayMs - 1);
  expect(indicator()).toBeNull();
  mockPhase = 'playing';
  view.rerender(sound());
  advance(500);
  expect(indicator()).toBeNull();
  expect(screen.getByLabelText('Play Ba pronunciation').props.accessibilityState).toMatchObject({
    selected: true,
  });
  mockPhase = 'loading';
  view.rerender(sound());
  advance(pendingDelayMs);
  expect(indicator()).toBeTruthy();
  mockPhase = 'error';
  view.rerender(sound());
  expect(indicator()).toBeNull();
  expect(screen.getByText('Could not play. Try again.')).toBeTruthy();
});

it('locks quiz actions immediately, keeping the original label while saving', () => {
  const press = jest.fn();
  render(<AppButton busy onPress={press} label="Next" accessibilityLabel="Next" />);
  fireEvent.press(screen.getByLabelText('Next'));
  expect(press).not.toHaveBeenCalled();
  expect(indicator()).toBeNull();
  advance(pendingDelayMs);
  expect(indicator()).toBeTruthy();
  expect(screen.getByText('Next')).toBeTruthy();
});

it('shows a delayed cue for slow topic navigation and cancels it on completion', () => {
  const props = { isLast: false, onNext: jest.fn(), nextAccessibilityLabel: 'Next' };
  const view = render(<StoryNavigation {...props} disabled />);
  advance(pendingDelayMs);
  expect(indicator()).toBeTruthy();
  view.rerender(<StoryNavigation {...props} />);
  expect(indicator()).toBeNull();
  expect(screen.getByLabelText('Next')).toBeEnabled();
});

it('keeps the topic opening status accessible without flashing text', () => {
  render(<PendingScreen label="Loading…" />);
  expect(screen.getByRole('progressbar').props.accessibilityState).toMatchObject({ busy: true });
  expect(screen.queryByText('Loading…')).toBeNull();
  expect(indicator()).toBeNull();
  advance(pendingDelayMs);
  expect(indicator()).toBeTruthy();
});
