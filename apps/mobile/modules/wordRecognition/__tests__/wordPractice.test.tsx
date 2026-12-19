import React from 'react';
import { fireEvent, render, screen, waitFor, act } from '@testing-library/react-native';
import WordPractice from '../../../app/learner/word-practice';
import { gavinoGuides } from '../../../content/gavinoGuides';
import { recognizeWord } from '../service';
import { savePractice } from '../practice';
import { localLearnerService } from '../../../database/services/localLearnerService';

const mockRouter = { replace: jest.fn() };
const mockParams: { mode?: string } = {};
const mockLast = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (cb: () => void) => jest.requireActual('react').useEffect(cb, [cb]),
}));
jest.mock('../../../components/learner/LearnerPageHeader', () => ({
  LearnerPageHeader: ({ action }: { action?: React.ReactNode }) => action ?? null,
}));
jest.mock('../../../components/branding/BayaMascot', () => ({ BayaMascot: () => null }));
jest.mock('../../../components/ui/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('../../../components/ui/AppButton', () => ({
  AppButton: ({ label, onPress, disabled }: any) => {
    const RN = jest.requireActual('react-native');
    return (
      <RN.Pressable disabled={disabled} onPress={onPress}>
        <RN.Text>{label}</RN.Text>
      </RN.Pressable>
    );
  },
}));
jest.mock('../../../localization/LocalizationProvider', () => ({
  useLocalization: () => ({ language: 'en', text: (v: string) => v }),
}));
jest.mock('../../../database/services/localLearnerService', () => ({
  localLearnerService: { getActiveLearner: jest.fn() },
}));
jest.mock('../../../database/services/curriculumService', () => ({
  curriculumService: { getCurriculumModules: async () => [] },
}));
jest.mock('../../secureId', () => ({ secureId: () => 'attempt' }));
jest.mock('../service', () => ({ recognizeWord: jest.fn() }));
jest.mock('../practice', () => ({
  canPractice: () => true,
  latestPractice: () => mockLast(),
  savePractice: jest.fn(),
}));
const mockOwner = localLearnerService.getActiveLearner as jest.Mock;
const mockRecognize = recognizeWord as jest.Mock;
const mockSave = savePractice as jest.Mock;
const enter = async () => {
  render(<WordPractice />);
  await screen.findByText('Check my word');
};
function draw(i: number) {
  const canvas = screen.getAllByTestId('writing-canvas')[i];
  fireEvent(canvas, 'layout', { nativeEvent: { layout: { width: 200, height: 160 } } });
  fireEvent(canvas, 'responderGrant', { nativeEvent: { locationX: 20, locationY: 40 } });
  fireEvent(canvas, 'responderMove', { nativeEvent: { locationX: 90, locationY: 70 } });
  fireEvent(canvas, 'responderRelease');
}
beforeEach(() => {
  jest.resetAllMocks();
  delete mockParams.mode;
  mockOwner.mockResolvedValue({ profile_id: 'one' });
});
test.each([
  ['guided', 'freehand', 2, 'Check my word'],
  ['freehand', 'guided', 1, 'Check my word'],
  ['open', 'guided', 1, 'Read my writing'],
  ['unknown', 'freehand', 1, 'Check my word'],
] as const)(
  'respects the requested mode %s while restoring a saved word',
  async (mode, saved, count, label) => {
    mockParams.mode = mode;
    mockLast.mockResolvedValue({ word: 'bata', mode: saved });
    render(<WordPractice />);
    await screen.findByText(label);
    expect(screen.getAllByTestId('writing-canvas')).toHaveLength(count);
    const hints = screen.queryAllByTestId('writing-trace-guide').map(image => image.props.source);
    expect(hints).toEqual(mode === 'guided' ? [gavinoGuides.ba.source, gavinoGuides.ta.source] : []);
    expect(mockSave).not.toHaveBeenCalled();
  }
);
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
  fireEvent.press(screen.getByText('Check my word'));
  await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
  const previous = mockRecognize.mock.calls[0][0].fields;
  expect(previous[0].strokes).toEqual([]);
  expect(previous[1].strokes).toHaveLength(1);
  expect(screen.queryByText(/hidden/)).toBeNull();
  draw(0);
  fireEvent.press(screen.getByText('Check my word'));
  await waitFor(() => expect(mockRecognize).toHaveBeenCalledTimes(2));
  expect(mockRecognize.mock.calls[1][0].fields[1]).toEqual(previous[1]);
});
test('free writing interprets without grade or persistence', async () => {
  await enter();
  fireEvent.press(screen.getByText('Write freely'));
  draw(0);
  mockRecognize.mockResolvedValue({ status: 'recognized', tokens: ['ba', 'ta'], unicode: 'ᜊᜆ', candidates: ['bata', 'other'] });
  fireEvent.press(screen.getByText('Read my writing'));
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
  const button = screen.getByText('Check my word');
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
  fireEvent.press(screen.getByText('Check my word'));
  expect(mockRecognize.mock.calls[0][0].fields[0].geometry).toEqual({ width: 200, height: 160 });
  // Layout events still arrive while the responder is disabled during inference.
  act(() => {
    screen.getAllByTestId('writing-canvas')[0].props.onLayout({
      nativeEvent: { layout: { width: 400, height: 160 } },
    });
  });
  expect(mockRecognize.mock.calls[0][1].aborted).toBe(true);
  await act(async () => finish({ status: 'recognized' }));
  expect(mockSave).not.toHaveBeenCalled();
  mockRecognize.mockResolvedValue({ status: 'uncertain', segments: [], reasons: ['overlapping-bodies'] });
  mockSave.mockResolvedValue({ status: 'uncertain', alignment: null });
  fireEvent.press(screen.getByText('Check my word'));
  await screen.findByText('Leave a little space between characters.');
  const [a, b] = mockRecognize.mock.calls[1][0].fields[0].strokes[0];
  expect((b.x - a.x) * 400).toBeCloseTo(70);
  expect((b.y - a.y) * 160).toBeCloseTo(30);
});
