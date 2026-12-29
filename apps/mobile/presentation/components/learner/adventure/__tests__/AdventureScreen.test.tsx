import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { WritingCanvas } from '../../writing/WritingCanvas';
import { Platform } from 'react-native';
import { recognizeWord, type WordResult } from '../../../../../application/wordRecognition/service';
import { reconstruct, token, tokenizeBaybayin } from '../../../../../application/wordRecognition/language';
import { stories } from '../../../../../content/adventureStories';
import { matchedShape } from '../../../../../test-utils/v4Shape';
import AdventureScreen from '../AdventureScreen';

jest.mock('expo-router', () => ({ useRouter: () => ({ dismissTo: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));
jest.mock('../../../../../application/services/localLearnerService', () => ({
  localLearnerService: { getActiveLearner: async () => ({ display_name: ' Tala ' }) },
}));
jest.mock('../../../branding/BayaMascot', () => ({ BayaMascot: () => null }));
jest.mock('../../../ui/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('../../../../../application/wordRecognition/service', () => ({ recognizeWord: jest.fn() }));

it('opens the five-story picker and personalizes the lunchtime story', async () => {
  render(<AdventureScreen />);
  expect(screen.getAllByTestId(/^lesson-card-/)).toHaveLength(2);
  expect(screen.getAllByTestId(/^topic-card-/)).toHaveLength(5);
  fireEvent.press(screen.getByTestId('topic-card-story-3'));
  expect(await screen.findByText(/Ako nga pala si Tala\./)).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Back'));
  expect(screen.getByText('Pumili ng Kuwento')).toBeTruthy();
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

it('blocks a blank or incomplete word and advances only after a full match', async () => {
  observe.mockResolvedValueOnce(recognized(higaan.slice(0, -1))).mockResolvedValueOnce(recognized(higaan));
  await openWriting();
  check();
  expect(observe).not.toHaveBeenCalled();
  draw();
  check();
  expect(await screen.findByText('Add the missing character.')).toBeTruthy();
  expect(observe.mock.calls[0][0]).toMatchObject({ mode: 'freehand', field: { geometry: { height: 320 } } });
  expect(screen.queryByText('ᜑᜒᜄᜀᜈ᜔')).toBeNull();
  expect(screen.queryByText('Next')).toBeNull();
  draw();
  expect(screen.queryByText('Add the missing character.')).toBeNull();
  check();
  expect(await screen.findByText('Great work! You wrote the word.')).toBeTruthy();
  expect(screen.getByText('ᜑᜒᜄᜀᜈ᜔')).toBeTruthy();
  fireEvent.press(screen.getByText('Next'));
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
  check();
  expect(await screen.findByText('Check the mark and its position.')).toBeTruthy();
  expect(screen.getByText('Check character positions 1')).toBeTruthy();
  fireEvent.press(screen.getByText('Keep matches and retry'));
  check();
  const retry = observe.mock.calls[2][0];
  expect(retry.mode === 'freehand' && retry.field.strokes.length).toBe(3);
  expect(await screen.findByText('Please write a little more clearly.')).toBeTruthy();
  expect(screen.queryByText('Next')).toBeNull();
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
  expect(screen.getByText('Pumili ng Kuwento')).toBeTruthy();
});

it('labels the native comparison as ungraded', async () => {
  Platform.OS = 'android';
  await openWriting();
  draw();
  fireEvent.press(screen.getByText('Compare with answer'));
  expect(screen.getByText(/Automatic checking is available in the web app/)).toBeTruthy();
  expect(observe).not.toHaveBeenCalled();
});
