import { enteredRole, rememberEntry, restoreEntry } from '../learnerEntry';
import { storage } from '../../../data/cloud/sessionStorage';
import { pendingCloudServices, type CloudServices } from '../../../presentation/cloud/services';
import { localLearnerService } from '../../services/localLearnerService';

jest.mock('../../../data/cloud/sessionStorage', () => ({ storage: { getItem: jest.fn(), setItem: jest.fn() } }));
jest.mock('../../services/localLearnerService', () => ({
  localLearnerService: { getActiveLearner: jest.fn(), pendingRegistration: jest.fn() },
}));

const mentor = jest.fn();
const learner = jest.fn();
const services: CloudServices = {
  ...pendingCloudServices, auth: { ...pendingCloudServices.auth, savedSessionOwner: mentor, session: jest.fn() },
  learnerAuth: { savedSessionOwner: learner, session: jest.fn(), request: jest.fn(), verify: jest.fn(), signOut: jest.fn() },
};

beforeEach(() => {
  jest.resetAllMocks();
  let saved: string | null = null;
  jest.mocked(storage.getItem).mockImplementation(() => saved);
  jest.mocked(storage.setItem).mockImplementation((_, value) => { saved = value; });
  jest.mocked(localLearnerService.getActiveLearner).mockResolvedValue({
    profile_id: 'local', auth_user_id: 'owner', display_name: 'Maya', role: 'learner', created_at: '', updated_at: '',
  });
  mentor.mockResolvedValue('mentor-owner');
  learner.mockResolvedValue('owner');
});

test('reopens the last selected role when both sessions exist, and honors logout', async () => {
  for (const role of ['learner', 'mentor', null] as const) {
    if (role === 'learner') await rememberEntry(role, 'local');
    else await rememberEntry(role);
    await restoreEntry(services);
    expect(enteredRole()).toBe(role);
  }
});

test('restores the matching learner from local storage without requesting a remote session', async () => {
  await rememberEntry('learner', 'local');
  await restoreEntry(services);
  expect(enteredRole()).toBe('learner');
  expect(learner).toHaveBeenCalledWith('local');
  expect(services.learnerAuth?.session).not.toHaveBeenCalled();
  expect(services.auth.session).not.toHaveBeenCalled();
});

test('requires the saved account owner and profile to match', async () => {
  await rememberEntry('learner', 'different');
  await restoreEntry(services);
  expect(enteredRole()).toBeNull();
  await rememberEntry('learner', 'local');
  learner.mockResolvedValue(null);
  await restoreEntry(services);
  expect(enteredRole()).toBeNull();
});

test('rejects a legacy guest entry even when SQLite still has its profile', async () => {
  const active = await localLearnerService.getActiveLearner();
  jest.mocked(localLearnerService.getActiveLearner).mockResolvedValue({ ...active!, auth_user_id: null });
  await rememberEntry('learner', 'local');
  await restoreEntry(services);
  expect(enteredRole()).toBeNull();
  expect(learner).not.toHaveBeenCalled();
});

test('resumes a verified cached account without a cloud request', async () => {
  await rememberEntry('learner', 'local');
  await restoreEntry(services);
  expect(enteredRole()).toBe('learner');
  expect(learner).toHaveBeenCalledWith('local');
  expect(services.learnerAuth?.session).not.toHaveBeenCalled();
});

test('does not resume a registration draft even with a matching saved session', async () => {
  const active = await localLearnerService.getActiveLearner();
  jest.mocked(localLearnerService.pendingRegistration).mockResolvedValue(active!);
  await rememberEntry('learner', 'local');
  await restoreEntry(services);
  expect(enteredRole()).toBeNull();
  expect(learner).not.toHaveBeenCalled();
});

test('older installs with one signed-in account resume it, ambiguous roles return to selection', async () => {
  await restoreEntry(services);
  expect(enteredRole()).toBeNull();
  mentor.mockResolvedValue(null);
  await restoreEntry(services);
  expect(enteredRole()).toBe('learner');
  mentor.mockResolvedValue('mentor-owner');
  learner.mockResolvedValue(null);
  await restoreEntry(services);
  expect(enteredRole()).toBe('mentor');
});

test('a failed profile read can be retried without losing the saved learner', async () => {
  await rememberEntry('learner', 'local');
  jest.mocked(localLearnerService.getActiveLearner).mockRejectedValueOnce(new Error('Storage busy'));
  await expect(restoreEntry(services)).rejects.toThrow('Storage busy');
  expect(enteredRole()).toBe('learner');
  await restoreEntry(services);
  expect(enteredRole()).toBe('learner');
});

test('an obsolete startup read cannot replace the current role', async () => {
  await rememberEntry('learner', 'local');
  const controller = new AbortController();
  const restoring = restoreEntry(services, controller.signal);
  controller.abort();
  await rememberEntry(null);
  await restoring;
  expect(enteredRole()).toBeNull();
});
