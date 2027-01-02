import * as lessonSettings from '../../../../../constants/lessonPolicy';
import React from 'react';
import { fireEvent, render as renderComponent, screen, waitFor, within } from '@testing-library/react-native';



import { CharacterTopicScreen, Topic2_1Screen, Topic2_2Screen } from '../CharacterTopicScreen';
import { getBaybayinCharacterTopic } from '../../../../../content/baybayinCharactersData';
import { localLearnerService } from '../../../../../application/services/localLearnerService';

// React Native's test renderer does not dispatch native layout events.
function render(element: React.ReactElement) {
  const result = renderComponent(element);
  fireEvent(screen.getByTestId('storybook-page'), 'layout', {
    nativeEvent: { layout: { width: 1366, height: 650 } },
  });
  return result;
}

const mockSetParams = jest.fn();
const mockDismissTo = jest.fn();
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ setParams: mockSetParams, dismissTo: mockDismissTo, replace: mockReplace }) }));
jest.mock('../../../../../application/services/localLearnerService', () => ({ localLearnerService: { getActiveLearner: jest.fn().mockResolvedValue(null), completeTopic: jest.fn().mockResolvedValue(undefined) } }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));
jest.mock('../../../ui/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('../../../branding/BayaMascot', () => ({ BayaMascot: () => null }));
jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn().mockResolvedValue(undefined) }));

describe('Module 2 letter navigation', () => {
  beforeEach(() => {
    mockReplace.mockClear();
    mockSetParams.mockClear();
    mockDismissTo.mockClear();
    jest.mocked(localLearnerService.completeTopic).mockClear();
  });

  it('leaves a preview without completing the lesson or entering its quiz', () => {
    const preview = jest.replaceProperty(lessonSettings, 'previewLessons', true);
    try {
      render(<Topic2_1Screen />);
      fireEvent.press(screen.getByLabelText('Next character'));
      fireEvent.press(screen.getByLabelText('Next character'));
      fireEvent.press(screen.getByLabelText('Next'));
      expect(mockDismissTo).toHaveBeenCalledWith('/learner/lessons');
      expect(localLearnerService.completeTopic).not.toHaveBeenCalled();
      expect(mockReplace).not.toHaveBeenCalled();
    } finally { preview.restore(); }
  });

  it('moves through letters with the footer before completing the vowel topic', async () => {
    render(<Topic2_1Screen />);
    const vowels = getBaybayinCharacterTopic('topic-2-1')!;
    expect(screen.getByTestId('character-glyph').props.source).toBe(vowels.characters[0].imageAsset);
    expect(screen.queryByText(/^\d+\s*\/\s*\d+$/)).toBeNull();
    expect(screen.getByRole('progressbar')).toBeTruthy();
    expect(screen.queryByLabelText("Next topic")).toBeNull();

    fireEvent.press(screen.getByLabelText("Next character"));
    expect(screen.getByTestId('character-glyph').props.source).toBe(vowels.characters[1].imageAsset);
    expect(localLearnerService.completeTopic).not.toHaveBeenCalled();

    fireEvent.press(screen.getByLabelText("Go back to the previous character"));
    expect(screen.getByTestId('character-glyph').props.source).toBe(vowels.characters[0].imageAsset);

    fireEvent.press(screen.getByLabelText("Next character"));
    fireEvent.press(screen.getByLabelText("Next character"));
    expect(screen.getByTestId('character-glyph').props.source).toBe(vowels.characters[2].imageAsset);
    expect(screen.getByLabelText("Next")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Next"));
    await waitFor(() => expect(localLearnerService.completeTopic).toHaveBeenCalledWith('topic-2-1'));
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/learner/character-activities', params: { checkpointId: 'checkpoint-v1-topic-2-1', fromLesson: '1' } });
    expect(mockSetParams).not.toHaveBeenCalled();
  });

  it.each(['upper', 'lower', 'virama'])('opens the %s checkpoint after the last character', async position => {
    const topicId = 'topic-kudlit-' + position;
    const topic = getBaybayinCharacterTopic(topicId)!;
    render(<CharacterTopicScreen topicId={topicId} />);
    expect(screen.getByTestId('character-glyph').props.source).toBe(topic.characters[0].imageAsset);
    fireEvent.press(screen.getByTestId('character-chip-ya'));
    expect(screen.getByTestId('character-glyph').props.source).toBe(topic.characters[13].imageAsset);
    if (position === 'virama') expect(screen.queryByTestId('kudlit-recordings')).toBeNull();
    fireEvent.press(screen.getByLabelText('Next'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/learner/character-activities', params: { checkpointId: 'checkpoint-v1-' + topicId, fromLesson: '1' },
    }));
    expect(localLearnerService.completeTopic).toHaveBeenCalledWith(topicId);
  });

  it('keeps the final topic button as Susunod until the final consonant', async () => {
    render(<Topic2_2Screen />);
    const consonants = getBaybayinCharacterTopic('topic-2-2')!;
    expect(screen.getByLabelText("Next character")).toBeTruthy();
    expect(screen.queryByLabelText("Back to topics")).toBeNull();
    fireEvent.press(screen.getByTestId('character-chip-ya'));
    expect(screen.getByTestId('character-glyph').props.source).toBe(consonants.characters[13].imageAsset);
    expect(within(screen.getByTestId('story-content-column')).getByText("Characters")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Next"));
    await waitFor(() => expect(localLearnerService.completeTopic).toHaveBeenCalledWith('topic-2-2'));
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/learner/character-activities', params: { checkpointId: 'checkpoint-v1-topic-2-2', fromLesson: '1' } });
  });

  it('goes back to the last character of the preceding topic without completing anything', () => {
    const view = render(<Topic2_2Screen />);
    fireEvent.press(screen.getByLabelText('Go back to the previous topic'));
    expect(mockSetParams).toHaveBeenCalledWith({ topicId: 'topic-2-1', lessonPage: 'last' });
    view.unmount();
    render(<CharacterTopicScreen topicId="topic-2-1" startAtEnd />);
    expect(screen.getByTestId('character-glyph').props.source).toBe(getBaybayinCharacterTopic('topic-2-1')!.characters.at(-1)!.imageAsset);
    expect(localLearnerService.completeTopic).not.toHaveBeenCalled();
  });
});

it.each([
  ['topic-kudlit-intro', 'topic-kudlit-upper', 'What is a kudlit?', 'Where does the kudlit go?', 'What happens to BA?'],
  ['topic-pangkaltas-intro', 'topic-kudlit-virama', 'What is Pangkaltas?', 'One character, four forms', 'Where do we use it?'],
])('navigates all three %s pages and saves only on exit', async (topicId, next, first, second, third) => {
  jest.clearAllMocks();
  renderComponent(<CharacterTopicScreen topicId={topicId} />);
  const expectPage = (heading: string) => {
    expect(screen.getByText(heading)).toBeTruthy();
    expect(screen.queryByText(/^[123]\s*\/\s*3$/)).toBeNull();
  };
  expectPage(first);
  fireEvent.press(screen.getByLabelText('Next'));
  expectPage(second);
  for (const id of ['ba','be_bi','bo_bu']) expect(screen.getByTestId('intro-card-' + id)).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Previous step'));
  expectPage(first);
  fireEvent.press(screen.getByLabelText('Next'));
  fireEvent.press(screen.getByLabelText('Next'));
  expectPage(third);
  if (topicId === 'topic-kudlit-intro') {
    for (const id of ['be_bi','bo_bu','ba']) {
      fireEvent.press(screen.getByTestId('choose-' + id));
      expect(screen.getByTestId('intro-card-' + id)).toBeTruthy();
    }
  } else {
    for (const word of ['ANAK', 'BAYAN', 'AKLAT']) expect(screen.getByText(word)).toBeTruthy();
    expect(screen.queryAllByLabelText(/^Play /)).toHaveLength(0);
  }
  expect(localLearnerService.completeTopic).not.toHaveBeenCalled();
  fireEvent.press(screen.getByLabelText('Next topic'));
  await waitFor(() => expect(mockSetParams).toHaveBeenCalledWith({ topicId: next }));
  expect(localLearnerService.completeTopic).toHaveBeenCalledWith(topicId);
  expect(mockReplace).not.toHaveBeenCalled();
});
