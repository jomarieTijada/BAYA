import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { installUpdate } from '../../../application/offline/installation';
import { initialState } from '../../../application/offline/package';
import { UpdatePrompt } from '../UpdatePrompt';

jest.mock('../../../application/offline/installation', () => ({ installUpdate: jest.fn() }));
jest.mock('../../components/ui/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('../../hooks/useReducedMotionPreference', () => ({ useReducedMotionPreference: () => true }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const worker = {} as ServiceWorker;
const later = jest.fn();
const onBusy = jest.fn();
beforeEach(() => {
  jest.resetAllMocks();
  render(<UpdatePrompt worker={worker} later={later} onBusy={onBusy} />);
});

it('does not download or reload when the learner chooses Later', () => {
  expect(screen.getByText('Update available')).toBeTruthy();
  fireEvent.press(screen.getByText('LATER'));
  expect(later).toHaveBeenCalledTimes(1);
  expect(installUpdate).not.toHaveBeenCalled();
});

it('shows verified progress and prevents repeated submissions during the update', () => {
  jest.mocked(installUpdate).mockImplementation((_worker, progress) => {
    progress({ ...initialState, phase: 'downloading', verifiedBytes: 250, totalBytes: 1000 });
    return new Promise(() => {});
  });
  fireEvent.press(screen.getByText('UPDATE NOW'));
  expect(screen.getByText('25%')).toBeTruthy();
  expect(screen.queryByText('LATER')).toBeNull();
  fireEvent.press(screen.getByLabelText('UPDATE NOW'));
  expect(installUpdate).toHaveBeenCalledTimes(1);
  expect(onBusy).toHaveBeenCalledWith(true);
});

it.each([
  ['INCOMPLETE', /Check your connection/],
  ['OTHER_WINDOWS', /Close your other BAYA tabs/],
  ['STORAGE_FULL', /Not enough storage/],
] as const)('explains %s and supports a retry', async (code, message) => {
  jest.mocked(installUpdate).mockRejectedValue(new Error(code));
  await act(async () => { fireEvent.press(screen.getByText('UPDATE NOW')); });
  expect(screen.getByText(message)).toBeTruthy();
  expect(onBusy).toHaveBeenLastCalledWith(false);
  await act(async () => { fireEvent.press(screen.getByText('RETRY')); });
  expect(installUpdate).toHaveBeenCalledTimes(2);
});
