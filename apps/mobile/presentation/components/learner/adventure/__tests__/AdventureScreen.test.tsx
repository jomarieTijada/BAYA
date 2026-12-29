import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import AdventureScreen from '../AdventureScreen';

jest.mock('expo-router', () => ({ router: { dismissTo: jest.fn() } }));
jest.mock('../../../../../application/services/localLearnerService', () => ({
  localLearnerService: { getActiveLearner: async () => ({ display_name: ' Tala ' }) },
}));
jest.mock('../../../branding/BayaMascot', () => ({ BayaMascot: () => null }));
jest.mock('../../../ui/AppIcon', () => ({ AppIcon: () => null }));

it('opens the five-story picker and personalizes the lunchtime story', async () => {
  render(<AdventureScreen />);
  expect(screen.getAllByText('Simulan')).toHaveLength(5);
  fireEvent.press(screen.getByLabelText('Simulan: Ang Tanghalian'));
  expect(await screen.findByText(/Ako nga pala si Tala\./)).toBeTruthy();
  fireEvent.press(screen.getByText('Mga Kuwento'));
  expect(screen.getByText('Pumili ng Kuwento')).toBeTruthy();
});

it('requires a stroke before revealing the answer and clears it on the next page', async () => {
  render(<AdventureScreen />);
  fireEvent.press(screen.getByLabelText('Simulan: Ang Paggising'));
  fireEvent.press(await screen.findByText('Isulat ang salita'));
  const reveal = () => screen.getByText('Tingnan ang sagot');
  fireEvent.press(reveal());
  expect(screen.queryByText('ᜑᜒᜄᜀᜈ᜔')).toBeNull();
  const canvas = screen.getByTestId('writing-canvas');
  fireEvent(canvas, 'layout', { nativeEvent: { layout: { width: 300, height: 200 } } });
  fireEvent(canvas, 'responderGrant', { nativeEvent: { locationX: 40, locationY: 50 } });
  fireEvent(canvas, 'responderRelease');
  fireEvent.press(reveal());
  expect(screen.getByText('ᜑᜒᜄᜀᜈ᜔')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: /Next|Susunod/ }));
  expect(screen.getByText('DASAL')).toBeTruthy();
  expect(screen.queryByText('ᜑᜒᜄᜀᜈ᜔')).toBeNull();
});
