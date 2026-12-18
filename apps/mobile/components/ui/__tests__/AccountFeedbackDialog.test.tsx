import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { AccountFeedbackDialog } from '../AccountFeedbackDialog';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../../../hooks/useReducedMotionPreference', () => ({ useReducedMotionPreference: () => true }));

it.each(['offline', 'network', 'unavailable'] as const)('requires a connection for learner account access (%s)', code => {
  const onDismiss = jest.fn();
  const onSwitch = jest.fn();
  render(<AccountFeedbackDialog code={code} learner onDismiss={onDismiss} onSwitch={onSwitch} />);
  expect(screen.getByText('Connect to the internet to sign in or finish creating your account.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Learn on this device' })).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Close' }));
  expect(onDismiss).toHaveBeenCalledTimes(1);
  expect(onSwitch).not.toHaveBeenCalled();
});
