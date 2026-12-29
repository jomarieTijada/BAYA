import React from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { addNetworkStateListener, getNetworkStateAsync } from 'expo-network';
import { LearnerSyncProvider } from '../LearnerSyncProvider';
import { LearnerHomeScreen } from '../../components/learner/home/LearnerHomeScreen';
import { LaunchReadyContext } from '../../offline/launchReady';
import { OrientationBlockedContext } from '../../components/layout/OrientationVisibility';
import { CloudServicesContext, type JoinRequest } from '../services';
import { fixtureServices, joinedFixture } from '../../components/debug/workspaces/fixtures';
import { subscribeTopicCompletions } from '../../../application/services/localLearnerService';
import { storage } from '../../../data/cloud/sessionStorage';
import { hasEnteredLearnerAccount } from '../../../application/cloud/learnerEntry';

jest.mock('expo-network', () => ({ addNetworkStateListener: jest.fn(), getNetworkStateAsync: jest.fn() }));
jest.mock('expo-router', () => ({
  useRouter: () => ({}),
  useFocusEffect: (callback: () => void) => jest.requireActual('react').useEffect(callback, [callback]),
}));
jest.mock('../../../data/cloud/connections', () => ({}));
jest.mock('../../../data/cloud/sessionStorage', () => ({ storage: { getItem: jest.fn(), setItem: jest.fn() } }));
jest.mock('../../../application/cloud/learnerEntry', () => ({ hasEnteredLearnerAccount: jest.fn() }));
jest.mock('../../../application/services/localLearnerService', () => ({
  localLearnerService: {
    getActiveLearner: async () => ({ profile_id: 'local', auth_user_id: 'owner', display_name: 'Maya' }),
    getTodayCompletedTopicCount: async () => 0,
  },
  subscribeTopicCompletions: jest.fn(),
}));
jest.mock('../../../application/services/curriculumService', () => ({ curriculumService: { getCurriculumModules: async () => [] } }));
jest.mock('../../../application/services/activityResumeService', () => ({ activityResumeService: { read: async () => null } }));
jest.mock('../../../application/profile/profileService', () => ({ learnerAvatar: async () => 'personFilled' }));
jest.mock('../../../application/rewards/wallet', () => ({ readWallet: async () => null }));
jest.mock('../../../application/achievements/service', () => ({ subscribeAchievements: () => () => {}, reconcileAchievements: async () => [] }));
jest.mock('../../components/learner/LearnerAppShell', () => ({ LearnerAppShell: jest.requireActual('react-native').View }));
jest.mock('../../components/learner/home/LearnerHeader', () => ({ LearnerHeader: () => null }));
jest.mock('../../components/learner/home/ContinueLessonHero', () => ({ ContinueLessonHero: () => null }));
jest.mock('../../components/learner/home/DashboardCards', () => ({ DashboardCards: () => null }));
jest.mock('../../components/ui/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('../../hooks/useReducedMotionPreference', () => ({ useReducedMotionPreference: () => true }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const request: JoinRequest = {
  request_id: 'approval-1', workspace_id: joinedFixture.workspace.workspace_id, learner_profile_id: 'test-learner',
  display_name: 'Maya', workspace_name: 'Class', status: 'approved', requested_at: '2026-10-24T00:00:00Z',
  reviewed_at: '2026-10-25T00:00:00Z', reviewed_by: 'mentor',
};
const online = { isConnected: true, isInternetReachable: true };
const synced = { ok: true, data: { syncedAt: '2026-12-01T00:00:00Z' } };
const sync = jest.fn();
const memberships = jest.fn();
const myRequests = jest.fn();
const remove = jest.fn();
let appState: (state: AppStateStatus) => void;
const network = () => jest.mocked(addNetworkStateListener).mock.calls[0][0];
const completed = () => jest.mocked(subscribeTopicCompletions).mock.calls[0][0];
const tick = (ms = 0) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });

beforeEach(() => {
  jest.useFakeTimers();
  jest.resetAllMocks();
  AppState.currentState = 'active';
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    appState = listener;
    return { remove };
  });
  jest.mocked(hasEnteredLearnerAccount).mockReturnValue(true);
  jest.mocked(addNetworkStateListener).mockReturnValue({ remove });
  jest.mocked(getNetworkStateAsync).mockResolvedValue(online);
  jest.mocked(subscribeTopicCompletions).mockReturnValue(remove);
  memberships.mockResolvedValue({ ok: true, data: [joinedFixture] });
  myRequests.mockResolvedValue({ ok: true, data: [] });
  sync.mockResolvedValue(synced);
});
afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });

function open(ready = true, blocked = false) {
  const services = {
    ...fixtureServices, progress: { ...fixtureServices.progress, sync },
    workspaces: { ...fixtureServices.workspaces, myRequests, memberships },
  };
  const tree = (launchReady: boolean, rotated: boolean) => <CloudServicesContext.Provider value={services}>
    <LaunchReadyContext.Provider value={launchReady}>
      <OrientationBlockedContext.Provider value={rotated}>
        <LearnerSyncProvider><LearnerHomeScreen /></LearnerSyncProvider>
      </OrientationBlockedContext.Provider>
    </LaunchReadyContext.Provider>
  </CloudServicesContext.Provider>;
  const view = render(tree(ready, blocked));
  return { ...view, show: (ready: boolean, blocked: boolean) => view.rerender(tree(ready, blocked)) };
}

function layoutHome() {
  fireEvent(screen.getByTestId('learner-home-content'), 'layout', { nativeEvent: { layout: { width: 840, height: 390 } } });
}

it('syncs silently until startup finishes, rotation is allowed and Home has a layout', async () => {
  myRequests.mockResolvedValue({ ok: true, data: [{ ...request, request_id: 'waiting-for-home' }] });
  const view = open(false, false);
  await tick();
  expect(sync).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('WORKSPACE JOINED!')).toBeNull();
  view.show(true, false);
  await tick();
  expect(screen.queryByText('WORKSPACE JOINED!')).toBeNull();
  view.show(false, false);
  layoutHome();
  await tick();
  expect(screen.queryByText('WORKSPACE JOINED!')).toBeNull();
  view.show(true, true);
  await tick();
  expect(screen.queryByText('WORKSPACE JOINED!')).toBeNull();
  expect(storage.setItem).not.toHaveBeenCalled();
  view.show(true, false);
  await tick();
  expect(screen.getByText('WORKSPACE JOINED!')).toBeTruthy();
  expect(sync).toHaveBeenCalledTimes(1);
  view.show(true, true);
  expect(screen.queryByText('WORKSPACE JOINED!')).toBeNull();
});

it('syncs on launch without Settings, stays idle after success, and syncs again on resume', async () => {
  const view = open();
  await tick();
  expect(sync).toHaveBeenCalledTimes(1);
  await tick(30000);
  expect(sync).toHaveBeenCalledTimes(1);
  act(() => appState('background'));
  await tick(60000);
  expect(memberships).toHaveBeenCalledTimes(2);
  act(() => appState('active'));
  await tick();
  expect(sync).toHaveBeenCalledTimes(2);
  view.unmount();
  expect(remove).toHaveBeenCalledTimes(3);
  await tick(60000);
  expect(memberships).toHaveBeenCalledTimes(3);
});

it('waits for internet, retries failed progress, and coalesces repeated online events', async () => {
  jest.mocked(getNetworkStateAsync).mockResolvedValueOnce({ isConnected: true, isInternetReachable: false });
  sync.mockResolvedValueOnce({ ok: false, code: 'network' });
  open();
  await tick(60000);
  expect(memberships).not.toHaveBeenCalled();
  act(() => { network()(online); network()(online); });
  await tick();
  expect(sync).toHaveBeenCalledTimes(1);
  await tick(30000);
  expect(sync).toHaveBeenCalledTimes(2);
});

it('syncs newly approved active membership and acknowledges the dialog once on Home', async () => {
  memberships.mockResolvedValueOnce({ ok: true, data: [] });
  myRequests.mockResolvedValueOnce({ ok: true, data: [{ ...request, status: 'pending' }] })
    .mockResolvedValue({ ok: true, data: [request] });
  open();
  layoutHome();
  await tick();
  expect(sync).not.toHaveBeenCalled();
  expect(screen.queryByText('WORKSPACE JOINED!')).toBeNull();
  await tick(10000);
  expect(sync).toHaveBeenCalledTimes(1);
  expect(screen.getByText('WORKSPACE JOINED!')).toBeTruthy();
  fireEvent.press(screen.getByText('CONTINUE'));
  expect(storage.setItem).toHaveBeenCalledWith('baya.approval.approval-1', '1');
  expect(screen.getByTestId('learner-home-root')).toBeTruthy();
  await tick(30000);
  expect(screen.queryByText('WORKSPACE JOINED!')).toBeNull();
  expect(sync).toHaveBeenCalledTimes(1);
});

it('checks approval on launch and skips inactive memberships', async () => {
  myRequests.mockResolvedValue({ ok: true, data: [{ ...request, request_id: 'inactive' }] });
  memberships.mockResolvedValue({ ok: true, data: [{
    ...joinedFixture, membership: { ...joinedFixture.membership, is_active: false },
  }] });
  open();
  layoutHome();
  await tick();
  expect(myRequests).toHaveBeenCalledTimes(1);
  expect(sync).not.toHaveBeenCalled();
  expect(screen.queryByText('WORKSPACE JOINED!')).toBeNull();
});

it('respects saved acknowledgments and syncs a completion made during an upload', async () => {
  jest.mocked(storage.getItem).mockResolvedValue('1');
  myRequests.mockResolvedValue({ ok: true, data: [{ ...request, request_id: 'already-seen' }] });
  let finish!: () => void;
  sync.mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve(synced); }));
  open();
  layoutHome();
  await tick();
  expect(screen.queryByText('WORKSPACE JOINED!')).toBeNull();
  act(() => { completed()(); completed()(); });
  expect(sync).toHaveBeenCalledTimes(1);
  finish();
  await tick(1);
  expect(sync).toHaveBeenCalledTimes(2);
});

it('does not publish a delayed approval or upload after sign-out', async () => {
  let finish!: () => void;
  myRequests.mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve({ ok: true, data: [request] }); }));
  open();
  layoutHome();
  await tick();
  jest.mocked(hasEnteredLearnerAccount).mockReturnValue(false);
  finish();
  await tick(30000);
  expect(sync).not.toHaveBeenCalled();
  expect(screen.queryByText('WORKSPACE JOINED!')).toBeNull();
});
