import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { WalletButton } from '../WalletButton';
import { performanceRating, rewardPolicy } from '../../../../../application/rewards/policy';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../../../../hooks/useReducedMotionPreference', () => ({ useReducedMotionPreference: () => true }));

it('opens the reward guide from the balance, shows current rewards and wallet history, and closes', () => {
  render(<WalletButton wallet={{ balance: 20, stars: 0, best: {}, earned: 20, spent: 0, rows: [] }} />);
  fireEvent.press(screen.getByRole('button', { name: /Your coins/ }));
  expect(screen.getByRole('header', { name: 'How to Earn Coins' })).toBeTruthy();
  expect(screen.getByText('+' + rewardPolicy.starCoins)).toBeTruthy();
  expect(screen.getByText('+' + rewardPolicy.completionCoins)).toBeTruthy();
  const cutoff = rewardPolicy.threeStarMinimum * 100;
  expect(performanceRating(cutoff, 100)).toBe(3);
  expect(screen.getByText(cutoff + '% or more')).toBeTruthy();
  expect(screen.getByText('Recent transactions')).toBeTruthy();
  expect(screen.queryByText(/level pass/i)).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Close reward guide' }));
  expect(screen.queryByText('How to Earn Coins')).toBeNull();
});

it('offers the guide while the wallet is loading', () => {
  render(<WalletButton wallet={null} />);
  fireEvent.press(screen.getByTestId('star-wallet-button'));
  expect(screen.getByText('How points work')).toBeTruthy();
});
