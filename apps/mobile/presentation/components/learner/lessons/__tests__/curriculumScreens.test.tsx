import React from 'react';
import { activityResumeService } from '../../../../../application/services/activityResumeService';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { openPilot } from '../../../../../application/wordLevel/progress';
import { initial } from '../../../../../application/wordLevel/session';
import { order } from '../../../../../content/wordLevel';
import { LessonScreen } from '../LessonScreen';
import { curriculumService } from '../../../../../application/services/curriculumService';
import { createApprovedModules } from '../lessonData';

jest.mock('../../../../../application/services/localLearnerService', () => ({
  localLearnerService: { getActiveLearner: async () => null },
}));
jest.mock('../../../../../application/services/characterActivityService', () => ({ characterActivityService: { list: async () => [] } }));

jest.mock('../../../../../application/services/activityResumeService', () => ({ activityResumeService: { lastOpened: jest.fn() } }));

// Render the real card tree; cold React Native setup can exceed Jest's 5s
// default when the complete workspace suite runs on a busy development host.
jest.setTimeout(15000);

const mockPush = jest.fn();
let mockSetParams: (params: { section?: string }) => void;
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => {
    const [params, setParams] = jest.requireActual('react').useState({});
    mockSetParams = setParams;
    return params;
  },
  useRouter: () => ({ setParams: mockSetParams, push: mockPush, replace: jest.fn(), dismissTo: jest.fn(), back: jest.fn(), canGoBack: () => false }),
  useFocusEffect: (callback: () => void | (() => void)) => {
    const React = jest.requireActual('react');
    React.useEffect(callback, [callback]);
  },
}));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});
jest.mock('../../../../hooks/useResponsiveLayout', () => ({
  useResponsiveLayout: () => ({ isPhone: true, isPhonePortrait: true, isPhoneLandscape: false, isCompactHeight: false, width: 390, height: 844 }),
}));
jest.mock('../../../../../application/services/curriculumService', () => ({
  curriculumService: { getCurriculumModules: jest.fn() },
}));
jest.mock('../../../../../application/wordLevel/progress', () => ({ openPilot: jest.fn() }));
const mockPreview = { enabled: false };
jest.mock('../../../../../application/wordRecognition/gates', () => ({ canPractice: () => mockPreview.enabled }));
jest.mock('../../../ui/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('../../../ui/BackButton', () => ({ BackButton: () => null }));

function expectOnlyApprovedTopics() {
  expect(screen.getAllByTestId(/^topic-card-/)).toHaveLength(17);
  expect(screen.getByTestId('topic-card-topic-1-1').props.accessibilityLabel).toContain('Kasaysayan at Kahalagahan ng Baybayin');
  expect(screen.getByTestId('topic-card-topic-1-2').props.accessibilityLabel).toContain('Baybayin: Isang Silabaryo (Pantigan)');
  expect(screen.getByTestId('topic-card-topic-1-3').props.accessibilityLabel).toContain('Ang 17 Simbolo ng Baybayin');
  expect(screen.getByTestId('topic-card-topic-1-4').props.accessibilityLabel).toContain('Magkaibang Letra, Iisang Simbolo?');
  expect(screen.getByTestId('topic-card-topic-1-5').props.accessibilityLabel).toContain('Paano naman ang Da at Ra?');
  expect(screen.getByTestId('topic-card-topic-1-1').props.accessibilityState.disabled).toBe(false);
  expect(screen.getByTestId('topic-card-topic-1-2').props.accessibilityState.disabled).toBe(true);
  expect(screen.getByTestId('topic-card-topic-1-3').props.accessibilityState.disabled).toBe(true);
  expect(screen.getByTestId('topic-card-topic-2-1').props.accessibilityLabel).toContain('Ang mga Patinig');
  expect(screen.getByTestId('topic-card-topic-2-2').props.accessibilityLabel).toContain('Kilalanin ang mga Katinig');
  expect(screen.getByTestId('topic-card-topic-3-1').props.accessibilityLabel).toContain('Mga Patinig');
  expect(screen.getByTestId('topic-card-topic-3-2').props.accessibilityLabel).toContain('Mga Katinig');
  expect(screen.getByTestId('topic-card-topic-kudlit-upper')).toBeTruthy();
  expect(screen.getByTestId('topic-card-topic-kudlit-lower')).toBeTruthy();
  expect(screen.queryByText(/First Strokes/)).toBeNull();
}

describe('Approved curriculum rendered in learner screens', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPreview.enabled = false;
    jest.mocked(openPilot).mockResolvedValue({ owner: 'test', preview: true, runs: order.map(initial) });
    jest.mocked(activityResumeService.lastOpened).mockResolvedValue(null);
    jest.mocked(curriculumService.getCurriculumModules).mockResolvedValue(createApprovedModules());
  });
  it('shows all four modules and seventeen topic cards before and after hydration', async () => {
    render(<LessonScreen />);
    expectOnlyApprovedTopics();
    expect(screen.getAllByRole('tab').map(tab => tab.props.accessibilityLabel))
      .toEqual(['Home', 'Lessons', 'Achievements', 'Profile']);
    await waitFor(() => expect(curriculumService.getCurriculumModules).toHaveBeenCalled());
    expect(screen.getAllByTestId(/^lesson-card-/).map(c => c.props.testID)).toEqual(['lesson-card-module-1','lesson-card-module-2','lesson-card-module-kudlit','lesson-card-module-3']);
    expect(screen.queryByTestId('lesson-level')).toBeNull();
    const checkpoints = screen.getAllByTestId(/^checkpoint-/).map(row => row.props.testID);
    expect(checkpoints).toHaveLength(9);
    for (const id of ['topic-kudlit-virama', 'topic-3-3', 'topic-3-4', 'topic-3-5']) {
      expect(checkpoints).toContain('checkpoint-' + id);
    }
    expect(screen.queryByText('Sound Matching')).toBeNull();
    expect(screen.getByTestId('lesson-card-module-1').props.accessibilityLabel).toContain('Module 1');
    expect(screen.getByText("Introduction to Baybayin")).toBeTruthy();
    expectOnlyApprovedTopics();
    fireEvent.press(screen.getByRole('button', { name: /Simulan ang mga Paksa/ }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/learner/activities/[topicId]', params: { topicId: 'topic-1-1' } });
  });
  it('switches levels in the header and opens each unscored word mode directly', async () => {
    mockPreview.enabled = true;
    render(<LessonScreen />);
    await waitFor(() => expect(activityResumeService.lastOpened).toHaveBeenCalled());
    const header = within(screen.getByTestId('lesson-header'));
    expect(header.getByTestId('level-characters').props.accessibilityState.selected).toBe(true);
    expect(within(screen.getByTestId('lesson-scroll')).queryByTestId('lesson-level')).toBeNull();
    expect(header.getByTestId('level-syllables').props.accessibilityState.disabled).toBe(false);
    fireEvent.press(header.getByTestId('level-syllables'));
    expect(header.getByTestId('level-syllables').props.accessibilityState.selected).toBe(true);
    fireEvent.press(await screen.findByTestId('topic-card-p1'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/learner/word-level', params: { topic: 'p1' } });
    expect(screen.getByTestId('lesson-journey')).toBeTruthy();
    expect(screen.getAllByTestId(/^lesson-card-/)).toHaveLength(2);
    expect(screen.getAllByTestId(/^topic-card-p[1-6]$/)).toHaveLength(6);
    expect(screen.getByTestId('topic-card-p2')).toBeDisabled();
    fireEvent.press(header.getByTestId('level-words'));
    expect(header.getByTestId('level-words').props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId('lesson-header-progress')).toBeTruthy();
    expect(screen.getByTestId('lesson-journey')).toBeTruthy();
    expect(screen.getAllByTestId(/^lesson-card-/)).toHaveLength(3);
    expect(screen.getAllByTestId(/^topic-card-s[1-7]$/)).toHaveLength(7);
    expect(screen.getByTestId('topic-card-s1')).toBeDisabled();
    for (const mode of ['guided', 'freehand', 'open']) {
      fireEvent.press(screen.getByTestId('topic-card-practice-' + mode));
      expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/learner/word-practice', params: { mode } });
    }
    fireEvent.press(header.getByTestId('level-characters'));
    expect(screen.queryByTestId('lesson-card-writing-notebook')).toBeNull();
    expect(screen.getByTestId('lesson-header-progress')).toBeTruthy();
    expectOnlyApprovedTopics();
  });
  it('continues the first unfinished word topic and keeps later topics locked', async () => {
    mockPreview.enabled = true;
    const runs = order.map(initial);
    for (const run of runs.slice(0, order.indexOf('s2'))) run.completed = true;
    runs[order.indexOf('s2')].cursor = 1;
    jest.mocked(openPilot).mockResolvedValue({ owner: 'test', preview: true, runs });
    render(<LessonScreen />);
    fireEvent.press(screen.getByTestId('level-words'));
    const card = within(await screen.findByTestId('lesson-card-word-building'));
    expect(card.getByTestId('topic-card-s3')).toBeDisabled();
    fireEvent.press(card.getByRole('button', { name: /Magpatuloy sa mga Paksa/ }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/learner/word-level', params: { topic: 's2' } });
  });
  it('shows completion only as an upper-right check on a finished module card', async () => {
    const completedModule = createApprovedModules()[0];
    completedModule.status = 'completed';
    completedModule.topics = completedModule.topics.map((topic) => ({ ...topic, completed: true, status: 'completed' }));
    jest.mocked(curriculumService.getCurriculumModules).mockResolvedValue([completedModule]);

    render(<LessonScreen />);
    await waitFor(() => expect(screen.getByTestId('lesson-completed-check-module-1', { includeHiddenElements: true })).toBeTruthy());
    expect(screen.queryByText('Tapos na')).toBeNull();
    expect(screen.queryByText('Done')).toBeNull();
    expect(screen.getAllByTestId(/^topic-card-/)).toHaveLength(5);
    fireEvent.press(screen.getByRole('button', { name: /Balikan ang mga Paksa/ }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/learner/activities/[topicId]', params: { topicId: 'topic-1-1' } });
  });
  it('opens the next unfinished approved topic directly', async () => {
    const module = createApprovedModules()[0];
    module.topics[0].completed = true;
    module.topics[0].status = 'completed';
    module.topics[1].status = 'available';
    jest.mocked(curriculumService.getCurriculumModules).mockResolvedValue([module]);

    render(<LessonScreen />);
    await waitFor(() => expect(screen.getByRole('button', { name: /Magpatuloy sa mga Paksa/ })).toBeTruthy());
    fireEvent.press(screen.getByRole('button', { name: /Magpatuloy sa mga Paksa/ }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/learner/activities/[topicId]', params: { topicId: 'topic-1-2' } });
  });
  it('opens a completed topic row directly and resumes the last viewed topic', async () => {
    const module = createApprovedModules()[0];
    module.status = 'completed';
    module.topics = module.topics.map(topic => ({ ...topic, completed: true, status: 'completed' }));
    jest.mocked(curriculumService.getCurriculumModules).mockResolvedValue([module]);
    jest.mocked(activityResumeService.lastOpened).mockResolvedValue('topic-1-4');
    render(<LessonScreen />);
    await waitFor(() => expect(activityResumeService.lastOpened).toHaveBeenCalledWith('module-1'));
    fireEvent.press(screen.getByTestId('topic-card-topic-1-3'));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/learner/activities/[topicId]', params: { topicId: 'topic-1-3' } });
    fireEvent.press(screen.getByRole('button', { name: /Balikan ang mga Paksa/ }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/learner/activities/[topicId]', params: { topicId: 'topic-1-4' } });
  });
  it('does not open locked topic rows or resume a locked bookmark', async () => {
    jest.mocked(activityResumeService.lastOpened).mockResolvedValue('topic-1-5');
    render(<LessonScreen />);
    await waitFor(() => expect(activityResumeService.lastOpened).toHaveBeenCalled());
    fireEvent.press(screen.getByTestId('topic-card-topic-1-5'));
    expect(mockPush).not.toHaveBeenCalled();
    fireEvent.press(screen.getByRole('button', { name: /Simulan ang mga Paksa/ }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/learner/activities/[topicId]', params: { topicId: 'topic-1-1' } });
  });

});
