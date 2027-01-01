import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { WritingCanvas } from '../../writing/WritingCanvas';
import { Platform } from 'react-native';
import { recognizeWord, type WordResult } from '../../../../../application/wordRecognition/service';
import { reconstruct, token, tokenizeBaybayin } from '../../../../../application/wordRecognition/language';
import { wordGuide } from '../../../../../application/wordRecognition/notebook';
import { stories } from '../../../../../content/adventureStories';
import { matchedShape } from '../../../../../test-utils/v4Shape';
import AdventureScreen from '../AdventureScreen';

jest.mock('expo-router', () => ({ useRouter: () => ({ dismissTo: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ ...jest.requireActual('react-native-safe-area-context'), SafeAreaView: jest.requireActual('react-native').View }));
jest.mock('../../../../../application/services/localLearnerService', () => ({
  localLearnerService: { getActiveLearner: async () => ({ display_name: ' Tala ' }) },
}));
jest.mock('../../../branding/BayaMascot', () => ({ BayaMascot: () => null }));
jest.mock('../../../ui/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('../../../../../application/wordRecognition/service', () => ({ recognizeWord: jest.fn() }));

it('opens the five-story picker and personalizes the lunchtime story', async () => {
  render(<AdventureScreen />);
  expect(screen.getAllByTestId(/^scenario-art-/)).toHaveLength(5);
  for (const title of ['Kindness', 'Respect', 'Honesty']) expect(screen.getByText(title)).toBeTruthy();
  expect(screen.getAllByTestId(/^topic-card-/)).toHaveLength(5);
  fireEvent.press(screen.getByTestId('topic-card-story-3'));
  expect(await screen.findByText(/Ako nga pala si Tala\./)).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Back'));
  expect(screen.getByText('Choose a Scenario')).toBeTruthy();
});

const observe = jest.mocked(recognizeWord);
const platform = Platform.OS;

beforeEach(() => {
  Platform.OS = 'web';
  observe.mockReset();
});
afterEach(() => { Platform.OS = platform; });

function recognized(ids: string[]): WordResult {
  return {
    ...reconstruct(ids),
    method: 'refined', status: 'recognized', reasons: [], sourceCount: ids.length, processingTimeMs: 5,
    raw: ids.map(label => {
      const primary = { label, classIndex: token(label).classIndex, probability: 1, shape: matchedShape };
      return { primary, ranked: [primary], shape: matchedShape };
    }),
    segments: ids.map((validatedToken, i) => ({
      kind: 'character-body', members: [], strokeIds: [i], predictionIndex: i, validatedToken,
    })),
  };
}

it('maps every adventure answer to supported model units that spell the prompt', () => {
  const prompts = stories.flatMap(story => story.pages).filter(page => page.word !== undefined);
  expect(prompts).toHaveLength(25);
  for (const { answer, word } of prompts) {
    const ids = tokenizeBaybayin(answer);
    expect(wordGuide({ word, tokens: ids, unicode: answer }).units).toHaveLength(ids.length);
    expect(ids.every(id => token(id).curriculum)).toBe(true);
    expect(reconstruct(ids).readings).toContain(word);
  }
});

async function openWriting() {
  render(<AdventureScreen />);
  fireEvent.press(screen.getByTestId('topic-card-story-1'));
  fireEvent.press(await screen.findByLabelText('Isulat ang salita'));
}

function draw(count = 1) {
  // Web input commits through the pointer listener, outside React Native's responder system.
  const canvas = screen.UNSAFE_getByType(WritingCanvas);
  act(() => {
    canvas.props.onSizeChange({ width: 700, height: 200 });
    canvas.props.onStrokeEnd(Array.from({ length: count }, (_, i) => [
      { x: .1 + i * .2, y: .2 }, { x: .15 + i * .2, y: .4 }, { x: .2 + i * .2, y: .6 },
    ]));
  });
}

const check = () => fireEvent.press(screen.getByText('Check word'));
const higaan = ['he_hi', 'ga', 'a', 'n'];

it('walks through writing and feedback without changing the drawing or submitting again', async () => {
  await openWriting();
  draw(4);
  fireEvent.press(screen.getByLabelText('How to write a word'));
  const guide = within(screen.getByTestId('writing-help-popup'));
  expect(guide.getByText(/yellow word/)).toBeTruthy();
  for (const instruction of [/eye/, /left to right/, /undo/, /Check word/]) {
    fireEvent.press(guide.getByText('Next Guide'));
    expect(guide.getByText(instruction)).toBeTruthy();
  }
  fireEvent.press(guide.getByText('Done'));
  expect(screen.queryByTestId('writing-help-popup')).toBeNull();
  expect(screen.UNSAFE_getByType(WritingCanvas).props.strokes).toHaveLength(4);
  expect(observe).not.toHaveBeenCalled();
  observe.mockResolvedValueOnce(recognized(['ha', 'ga', 'a', 'n']));
  check();
  fireEvent.press(await screen.findByTestId('review-character-1'));
  fireEvent.press(screen.getByLabelText('How to review your word'));
  const feedback = within(screen.getByTestId('writing-help-popup'));
  expect(feedback.getByText(/Green means correct/)).toBeTruthy();
  fireEvent.press(feedback.getByText('Next Guide'));
  fireEvent.press(feedback.getByLabelText('Close the guide'));
  expect(screen.getByTestId('review-character-1').props.accessibilityState.selected).toBe(true);
  expect(observe).toHaveBeenCalledTimes(1);
});

it('reviews three uncertain drawings separately and leaves two missing positions in KAIBIGAN', async () => {
  const attempt = recognized(['ka', 'e_i', 'be_bi']);
  observe.mockResolvedValueOnce({
    ...attempt, status: 'uncertain', tokens: [],
    segments: attempt.segments.map(unit => ({ ...unit, validatedToken: null, reason: 'low-confidence' })),
  });
  render(<AdventureScreen />);
  fireEvent.press(screen.getByTestId('topic-card-story-3'));
  fireEvent.press(await screen.findByLabelText('Isulat ang salita'));
  draw(3);
  check();
  const popup = within(await screen.findByTestId('word-review'));
  expect(popup.getAllByTestId(/^review-character-/)).toHaveLength(5);
  for (let i = 0; i < 5; i++) {
    fireEvent.press(popup.getByTestId('review-character-' + i));
    if (i < 3) {
      expect(popup.getByTestId('review-ink')).toBeTruthy();
      expect(popup.getByText('Please write a little more clearly.')).toBeTruthy();
    } else {
      expect(popup.getByText('Not yet written')).toBeTruthy();
      expect(popup.getByText('Add the missing character.')).toBeTruthy();
    }
  }
  expect(observe).toHaveBeenCalledTimes(1);
  expect(popup.queryByTestId('review-guide')).toBeNull();
});

it('blocks a blank or incomplete word and advances only after a full match', async () => {
  observe.mockResolvedValueOnce(recognized(higaan.slice(0, -1))).mockResolvedValueOnce(recognized(higaan));
  await openWriting();
  check();
  expect(observe).not.toHaveBeenCalled();
  draw(3);
  check();
  expect(await screen.findByText('Add the missing character.')).toBeTruthy();
  expect(observe.mock.calls[0][0]).toMatchObject({ mode: 'freehand', field: { geometry: { height: 320 } } });
  expect(screen.queryByText('ᜑᜒᜄᜀᜈ᜔')).toBeNull();
  expect(screen.queryByText('Next')).toBeNull();
  expect(screen.getByTestId('word-popup')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Close'));
  expect(screen.queryByTestId('word-popup')).toBeNull();
  expect(screen.UNSAFE_getByType(WritingCanvas).props.strokes).toHaveLength(3);
  fireEvent.press(screen.getByTestId('word-feedback'));
  expect(screen.getByTestId('word-review')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Close'));
  draw(4);
  expect(screen.queryByText('Add the missing character.')).toBeNull();
  check();
  expect(await screen.findByText('Great work! You wrote the word.')).toBeTruthy();
  expect(screen.getByText('ᜑᜒᜄᜀᜈ᜔')).toBeTruthy();
  fireEvent.press(within(screen.getByTestId('word-popup')).getByText('Next'));
  expect(screen.getByText('DASAL')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Isulat ang salita'));
  check();
  expect(observe).toHaveBeenCalledTimes(2);
});

it('allows retry after a model error, wrong mark or uncertain match', async () => {
  observe.mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(recognized(['ha', 'ga', 'a', 'n']))
    .mockResolvedValueOnce({ ...recognized(higaan), status: 'uncertain' });
  await openWriting();
  draw(4);
  check();
  expect(await screen.findByText(/could not check/)).toBeTruthy();
  fireEvent.press(screen.getByText('Try again'));
  expect(await screen.findByText('Check the mark and its position.')).toBeTruthy();
  expect(screen.getByText('Check character positions 1')).toBeTruthy();
  fireEvent.press(screen.getByText('Keep matches and retry'));
  check();
  const retry = observe.mock.calls[2][0];
  expect(retry.mode === 'freehand' && retry.field.strokes.length).toBe(3);
  expect(await screen.findByText('Please write a little more clearly.')).toBeTruthy();
  expect(screen.queryByText('Next')).toBeNull();
  fireEvent.press(screen.getByLabelText('Close'));
  fireEvent.press(screen.getByTestId('writing-clear-button'));
  check();
  expect(observe).toHaveBeenCalledTimes(3);
});

it('cancels a pending check when leaving the story', async () => {
  observe.mockImplementationOnce(() => new Promise(() => {}));
  await openWriting();
  draw();
  check();
  const signal = observe.mock.calls[0][1];
  fireEvent.press(screen.getByLabelText('Back'));
  expect(signal?.aborted).toBe(true);
  expect(screen.getByText('Choose a Scenario')).toBeTruthy();
});

it('labels the native comparison as ungraded', async () => {
  Platform.OS = 'android';
  await openWriting();
  draw();
  fireEvent.press(screen.getByText('Compare with answer'));
  expect(screen.getByText(/Automatic checking is available in the web app/)).toBeTruthy();
  expect(observe).not.toHaveBeenCalled();
});
