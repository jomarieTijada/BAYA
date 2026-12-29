import { token } from '../language';
import React from 'react';
import { fireEvent, render, screen, within, waitFor, act } from '@testing-library/react-native';
import WordPractice from '../../../app/learner/word-practice';
import { gavinoGuides } from '../../../content/gavinoGuides';
import { recognizeWord } from '../service';
import { savePractice } from '../practice';
import { localLearnerService } from '../../services/localLearnerService';

const mockRouter = { replace: jest.fn() };
const mockParams: { mode?: string } = {};
const mockLast = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (cb: () => void) => jest.requireActual('react').useEffect(cb, [cb]),
}));
jest.mock('../../../presentation/components/learner/LearnerPageHeader', () => ({
  LearnerPageHeader: ({ action }: { action?: React.ReactNode }) => action ?? null,
}));
jest.mock('../../../presentation/components/branding/BayaMascot', () => ({
  BayaMascot: () => null,
}));
jest.mock('../../../presentation/components/ui/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('../../../presentation/components/ui/AppButton', () => ({
  AppButton: ({ label, onPress, disabled }: any) => {
    const RN = jest.requireActual('react-native');
    return (
      <RN.Pressable disabled={disabled} onPress={onPress}>
        <RN.Text>{label}</RN.Text>
      </RN.Pressable>
    );
  },
}));
jest.mock('../../../presentation/localization/LocalizationProvider', () => ({
  useLocalization: () => ({ language: 'en', text: (v: string) => v }),
}));
jest.mock('../../services/localLearnerService', () => ({
  localLearnerService: { getActiveLearner: jest.fn() },
}));
jest.mock('../../services/curriculumService', () => ({
  curriculumService: { getCurriculumModules: async () => [] },
}));
jest.mock('../../secureId', () => ({ secureId: () => 'attempt' }));
jest.mock('../service', () => ({ recognizeWord: jest.fn() }));
jest.mock('../practice', () => ({
  canPractice: () => mockAccess,
  latestPractice: () => mockLast(),
  savePractice: jest.fn(),
}));
let mockAccess = true;
const mockOwner = localLearnerService.getActiveLearner as jest.Mock;
const mockRecognize = recognizeWord as jest.Mock;
const mockSave = savePractice as jest.Mock;
const enter = async () => {
  render(<WordPractice />);
  await screen.findByText('Analyze');
};
function draw(i: number) {
  const canvas = screen.getAllByTestId('writing-canvas')[i];
  fireEvent(canvas, 'layout', {
    nativeEvent: { layout: { width: 200, height: 160 } },
  });
  fireEvent(canvas, 'responderGrant', {
    nativeEvent: { locationX: 20, locationY: 40 },
  });
  fireEvent(canvas, 'responderMove', {
    nativeEvent: { locationX: 90, locationY: 70 },
  });
  fireEvent(canvas, 'responderRelease');
}
beforeEach(() => {
  // Leave the React Native AppState subscription used by pronunciation intact.
  jest.clearAllMocks();
  for (const mock of [mockLast, mockOwner, mockRecognize, mockSave]) mock.mockReset();
  delete mockParams.mode;
  mockAccess = true;
  mockOwner.mockResolvedValue({ profile_id: 'one' });
});
it('redirects locked deep links before reading any previous word attempt', async () => {
  mockAccess = false;
  render(<WordPractice />);
  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/learner/lessons'));
  expect(mockLast).not.toHaveBeenCalled();
  expect(mockRecognize).not.toHaveBeenCalled();
});
test.each([
  ['guided', 'freehand', 2, 'Analyze'],
  ['freehand', 'guided', 1, 'Analyze'],
  ['open', 'guided', 1, 'Read'],
  ['unknown', 'freehand', 1, 'Analyze'],
] as const)(
  'respects the requested mode %s while restoring a saved word',
  async (mode, saved, count, label) => {
    mockParams.mode = mode;
    mockLast.mockResolvedValue({ word: 'bata', mode: saved });
    render(<WordPractice />);
    await screen.findByText(label);
    expect(screen.getAllByTestId('writing-canvas')).toHaveLength(count);
    const hints = screen.queryAllByTestId('writing-trace-guide').map((image) => image.props.source);
    expect(hints).toEqual(mode === 'guided' ? [gavinoGuides.ba.source, gavinoGuides.ta.source] : []);
    expect(mockSave).not.toHaveBeenCalled();
  }
);
test('whole word keeps the shared controls above the canvas and exposes the guide from its whole-word badge', async () => {
  mockParams.mode = 'freehand';
  await enter();
  const header = within(screen.getByTestId('word-header'));
  expect(header.getByTestId('writing-navigation')).toBeTruthy();
  expect(header.getByText('BATA')).toBeTruthy();
  expect(header.queryByText('BA')).toBeNull();
  expect(header.queryByLabelText('Writing mode')).toBeNull();
  expect(screen.queryByLabelText('Add space')).toBeNull();
  expect(screen.queryByLabelText('Expand canvas')).toBeNull();
  draw(0);
  for (const tool of ['Add space', 'Move left', 'Move right', 'Pan', 'Write']) {
    expect(screen.queryByLabelText(tool)).toBeNull();
  }
  fireEvent.press(header.getByTestId('word-target'));
  expect(screen.getByText('BA · TA')).toBeTruthy();
  expect(screen.getAllByTestId('guide-glyph')).toHaveLength(2);
  expect(screen.queryByLabelText('Previous word')).toBeNull();
  expect(screen.queryByLabelText('Next word')).toBeNull();
  fireEvent.press(screen.getByLabelText('Close'));
  expect(header.getByText('BATA')).toBeTruthy();
  expect(header.getByTestId('writing-undo-button')).toBeEnabled();
  fireEvent.press(header.getByTestId('writing-undo-button'));
  expect(header.getByTestId('writing-clear-button')).toBeDisabled();
  draw(0);
  fireEvent.press(header.getByTestId('writing-clear-button'));
  expect(header.getByTestId('writing-undo-button')).toBeDisabled();
});
test('only the main action advances after success, even when the guide is reopened', async () => {
  mockParams.mode = 'freehand';
  await enter();
  draw(0);
  mockRecognize.mockResolvedValue({
    status: 'recognized',
    tokens: ['ba', 'ta'],
    unicode: 'ᜊᜆ',
    segments: [
      { kind: 'character-body', validatedToken: 'ba', strokeIds: [0], predictionIndex: 0 },
      { kind: 'character-body', validatedToken: 'ta', strokeIds: [], predictionIndex: 1 },
    ],
    raw: ['ba', 'ta'].map(label => ({ primary: {label, classIndex:token(label).classIndex, probability:0.954} })),
    reasons: [],
  });
  mockSave.mockResolvedValue({ status: 'correct', alignment: null });
  fireEvent.press(screen.getByText('Analyze'));
  const review = within(await screen.findByTestId('word-review'));
  expect(review.getByTestId('review-guide')).toBeTruthy();
  expect(review.getByText('95.4%')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Close'));
  fireEvent.press(screen.getByTestId('word-target'));
  expect(within(screen.getByTestId('word-guide')).queryByText('Next word')).toBeNull();
  fireEvent.press(screen.getByLabelText('Close'));
  expect(screen.getByText('BATA')).toBeTruthy();
  fireEvent.press(screen.getByText('Next word'));
  expect(screen.getByText('KAIBIGAN')).toBeTruthy();
  expect(screen.queryByText('Next word')).toBeNull();
});
test('a missing box stays in position, redo preserves its neighbour and rejection hides readouts', async () => {
  await enter();
  draw(1);
  mockRecognize.mockResolvedValue({
    status: 'uncertain',
    reasons: [],
    segments: [{ field: 0, reason: 'blank' }, { field: 1 }],
    unicode: 'hidden',
    candidates: ['hidden'],
  });
  mockSave.mockResolvedValue({ status: 'uncertain', alignment: null });
  fireEvent.press(screen.getByText('Analyze'));
  await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
  const previous = mockRecognize.mock.calls[0][0].fields;
  expect(previous[0].strokes).toEqual([]);
  expect(previous[1].strokes).toHaveLength(1);
  expect(screen.queryByText(/hidden/)).toBeNull();
  fireEvent.press(screen.getByLabelText('Close'));
  draw(0);
  fireEvent.press(screen.getByText('Analyze'));
  await waitFor(() => expect(mockRecognize).toHaveBeenCalledTimes(2));
  expect(mockRecognize.mock.calls[1][0].fields[1]).toEqual(previous[1]);
});
test('free writing interprets without grade or persistence', async () => {
  mockParams.mode = 'open';
  render(<WordPractice />);
  await screen.findByText('Read');
  expect(screen.queryByLabelText('Writing mode')).toBeNull();
  expect(screen.queryByTestId('word-target')).toBeNull();
  draw(0);
  mockRecognize.mockResolvedValue({
    status: 'recognized',
    tokens: ['ba', 'ta'],
    unicode: 'ᜊᜆ',
    candidates: ['bata', 'other'],
  });
  fireEvent.press(screen.getByText('Read'));
  await screen.findByText(/bata · other/);
  expect(screen.getByLabelText('ᜊᜆ')).toBeTruthy();
  expect(mockSave).not.toHaveBeenCalled();
  expect(screen.queryByText(/Great work/)).toBeNull();
});
test('an in-flight check cannot submit twice or survive a profile change', async () => {
  await enter();
  draw(0);
  let finish!: (value: unknown) => void;
  mockRecognize.mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      })
  );
  const button = screen.getByText('Analyze');
  act(() => {
    fireEvent.press(button);
    fireEvent.press(button);
  });
  expect(mockRecognize).toHaveBeenCalledTimes(1);
  mockOwner.mockResolvedValue({ profile_id: 'two' });
  await act(async () => finish({ status: 'recognized' }));
  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/learner/lessons'));
  expect(mockSave).not.toHaveBeenCalled();
});

test('resizing cancels stale checks and preserves the original stroke aspect ratio', async () => {
  await enter();
  draw(0);
  let finish!: (value: unknown) => void;
  mockRecognize.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      })
  );
  fireEvent.press(screen.getByText('Analyze'));
  expect(mockRecognize.mock.calls[0][0].fields[0].geometry).toEqual({
    width: 200,
    height: 160,
  });
  // Layout events still arrive while the responder is disabled during inference.
  act(() => {
    screen.getAllByTestId('writing-canvas')[0].props.onLayout({
      nativeEvent: { layout: { width: 400, height: 160 } },
    });
  });
  expect(mockRecognize.mock.calls[0][1].aborted).toBe(true);
  await act(async () => finish({ status: 'recognized' }));
  expect(mockSave).not.toHaveBeenCalled();
  mockRecognize.mockResolvedValue({
    status: 'uncertain',
    segments: [],
    reasons: ['overlapping-bodies'],
  });
  mockSave.mockResolvedValue({ status: 'uncertain', alignment: null });
  fireEvent.press(screen.getByText('Analyze'));
  await screen.findByText('Leave a little space between characters.');
  const [a, b] = mockRecognize.mock.calls[1][0].fields[0].strokes[0];
  expect((b.x - a.x) * 400).toBeCloseTo(70);
  expect((b.y - a.y) * 160).toBeCloseTo(30);
});

test('selective retry keeps the validated matching field and clears an incorrect one', async () => {
  await enter();
  draw(0);
  draw(1);
  mockRecognize.mockResolvedValue({
    status: 'uncertain',
    reasons: [],
    segments: [
      { field: 0, validatedToken: 'ba' },
      { field: 1, reason: 'shape', validatedToken: null },
    ],
  });
  mockSave.mockResolvedValue({ status: 'uncertain', alignment: null });
  fireEvent.press(screen.getByText('Analyze'));
  fireEvent.press(within(await screen.findByTestId('word-review')).getByText('Retry'));
  const first = mockRecognize.mock.calls[0][0].fields[0];
  fireEvent.press(screen.getByText('Analyze'));
  await waitFor(() => expect(mockRecognize).toHaveBeenCalledTimes(2));
  expect(mockRecognize.mock.calls[1][0].fields[0]).toEqual(first);
  expect(mockRecognize.mock.calls[1][0].fields[1].strokes).toEqual([]);
});
test('technical failure retains the original ink and permits resubmission', async () => {
  await enter();
  draw(0);
  mockRecognize.mockRejectedValueOnce(new Error('offline runtime unavailable'));
  fireEvent.press(screen.getByText('Analyze'));
  await screen.findByText('BAYA could not check this drawing. Try again.');
  mockRecognize.mockRejectedValueOnce(new Error('still unavailable'));
  fireEvent.press(screen.getByText('Analyze'));
  await waitFor(() => expect(mockRecognize).toHaveBeenCalledTimes(2));
  expect(mockRecognize.mock.calls[1][0]).toEqual(mockRecognize.mock.calls[0][0]);
  expect(mockSave).not.toHaveBeenCalled();
});

test('whole-word review focuses unclear TA, keeps matched BA and hides rejected predictions', async () => {
  mockParams.mode = 'freehand';
  await enter();
  draw(0);
  draw(0);
  const first = { label: 'ba', classIndex: token('ba').classIndex, probability: 0.954 };
  mockRecognize.mockResolvedValue({
    status: 'uncertain',
    reasons: [],
    tokens: [],
    raw: [{ primary: first }, { primary: { label: 'ta', probability: 0.36 } }],
    segments: [
      { kind: 'character-body', strokeIds: [0], validatedToken: 'ba', predictionIndex: 0 },
      {
        kind: 'stroke-body',
        strokeIds: [1],
        validatedToken: null,
        reason: 'low-confidence',
        predictionIndex: 1,
      },
    ],
  });
  mockSave.mockResolvedValue({ status: 'uncertain', alignment: null });
  fireEvent.press(screen.getByText('Analyze'));
  const review = within(await screen.findByTestId('word-review'));
  expect(review.queryByTestId('review-guide')).toBeNull();
  expect(review.getByLabelText('Character 2, Try again')).toBeTruthy();
  expect(review.queryByText(/BA|TA|Guide/)).toBeNull();
  expect(review.queryByTestId('baya-confidence-percentage')).toBeNull();
  fireEvent.press(review.getByTestId('review-character-0'));
  expect(review.getByLabelText('Character 1, Correct')).toBeTruthy();
  expect(review.queryByTestId('review-guide')).toBeNull();
  expect(review.queryByTestId('baya-confidence-percentage')).toBeNull();
  expect(mockRecognize).toHaveBeenCalledTimes(1);
  fireEvent.press(review.getByText('Retry'));
  expect(screen.queryByTestId('word-review')).toBeNull();
  fireEvent.press(screen.getByText('Analyze'));
  await waitFor(() => expect(mockRecognize).toHaveBeenCalledTimes(2));
  expect(mockRecognize.mock.calls[1][0].field.strokes).toHaveLength(1);
});
test('a disputed split shows the whole line without character claims', async () => {
  mockParams.mode = 'freehand';
  await enter();
  draw(0);
  mockRecognize.mockResolvedValue({
    status: 'uncertain',
    segments: [{ kind: 'unresolved', strokeIds: [0] }],
    reasons: ['ambiguous-ownership'],
  });
  mockSave.mockResolvedValue({ status: 'uncertain', alignment: null });
  fireEvent.press(screen.getByText('Analyze'));
  const review = within(await screen.findByTestId('word-review'));
  expect(review.queryByTestId('review-character-0')).toBeNull();
  expect(review.queryByText(/BA|TA|Guide/)).toBeNull();
  expect(review.queryByTestId('review-guide')).toBeNull();
  expect(review.getByText('Leave a little space between characters.')).toBeTruthy();
  expect(review.getByTestId('review-ink')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Close'));
  expect(screen.getByTestId('writing-undo-button')).toBeEnabled();
  fireEvent.press(screen.getByTestId('word-feedback'));
  expect(screen.getByTestId('word-review')).toBeTruthy();
  expect(mockSave).toHaveBeenCalledTimes(1);
});
