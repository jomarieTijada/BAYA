import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { createAudioPlayer } from 'expo-audio';
import { characterRecording } from '../../../../../content/audio';
import { picturePairs, pictureRounds } from '../../../../../content/characterActivities/picturePairs';
import { tokenizeBaybayin } from '../../../../../application/wordRecognition/language';
import { LocalizationProvider } from '../../../../localization/LocalizationProvider';
import { WordCue } from '../../wordLevel/WordCue';
import { PicturePractice } from '../PicturePractice';

jest.mock('../../../../../application/services/localLearnerService', () => ({
  localLearnerService: { getActiveLearner: jest.fn().mockResolvedValue(null) },
}));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));
jest.mock('../../../ui/AppIcon', () => ({ AppIcon: () => null }));

it('covers all 17 base signs with a distinct illustration, reading, recording and example', () => {
  const rounds = [...pictureRounds('patinig'), ...pictureRounds('katinig')];
  expect(rounds.flat()).toEqual(picturePairs);
  expect(rounds.every(group => group.length >= 2 && group.length <= 3)).toBe(true);
  expect(new Set(picturePairs.map(pair => pair.picture)).size).toBe(17);
  for (const pair of picturePairs) {
    expect(pair.picture).toBe(pair.word.toUpperCase());
    expect(pair.word.startsWith(pair.initial)).toBe(true);
    expect(pair.sentence.toLowerCase()).toContain(pair.word.toLowerCase());
    expect(tokenizeBaybayin(pair.baybayinWord)[0]).toBe(pair.character.id);
    expect(characterRecording(pair.character.id)).toBeDefined();
    const view = render(<WordCue target={pair.picture} />);
    expect(view.getByTestId(`word-cue-${pair.picture}`)).toBeTruthy();
    view.unmount();
  }
});

it.each(['patinig', 'katinig'] as const)('demonstrates, plays, retries and reviews each %s pair', category => {
  const onClose = jest.fn();
  render(<PicturePractice category={category} onClose={onClose} />);
  expect(screen.getByLabelText('ᜀᜇᜏ᜔')).toBeTruthy();
  expect(screen.queryByTestId(/pair-picture-/)).toBeNull();
  fireEvent.press(screen.getByLabelText('Start matching'));
  const rounds = pictureRounds(category);
  rounds.forEach((group, i) => {
    expect(screen.getByTestId('pair-picture-' + group[0].character.id)).toBeDisabled();
    for (const { character } of group) {
      fireEvent.press(screen.getByTestId('pair-sound-' + character.id));
      expect(createAudioPlayer).toHaveBeenLastCalledWith(characterRecording(character.id)!.source, { updateInterval: 100 });
      if (character === group[0].character) {
        fireEvent.press(screen.getByTestId('pair-picture-' + group[1].character.id));
        expect(screen.getByText(/Try again/)).toBeTruthy();
      }
      fireEvent.press(screen.getByTestId('pair-picture-' + character.id));
    }
    for (const pair of group) {
      expect(screen.getByLabelText(pair.baybayinWord)).toBeTruthy();
      expect(screen.getByText(pair.sentence)).toBeTruthy();
      expect(screen.getByText(pair.translation)).toBeTruthy();
    }
    fireEvent.press(screen.getByLabelText(i === rounds.length - 1 ? 'Back to lesson' : 'Next round'));
  });
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('uses Filipino instructions and keeps the Filipino practice sentences', async () => {
  render(
    <LocalizationProvider storage={{ load: async () => 'tl', save: jest.fn() }}>
      <PicturePractice category="patinig" onClose={jest.fn()} />
    </LocalizationProvider>
  );
  fireEvent.press(await screen.findByLabelText('Simulan'));
  for (const pair of pictureRounds('patinig')[0]) {
    fireEvent.press(screen.getByLabelText('Pakinggan ang ' + pair.character.latinEquivalent));
    fireEvent.press(screen.getByLabelText(pair.word));
  }
  expect(screen.getByText(picturePairs[0].sentence)).toBeTruthy();
  expect(screen.queryByText(picturePairs[0].translation)).toBeNull();
  expect(screen.getByLabelText('Bumalik sa aralin')).toBeEnabled();
});
