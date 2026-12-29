import { submitPassword, passwordIssue } from '../learnerPassword';
import { createSyncTasks } from '../sync';
import { pendingCloudServices, type CloudServices } from '../contracts';
import { localLearnerService } from '../../services/localLearnerService';
import { rememberEntry } from '../learnerEntry';

jest.mock('../learnerEntry', () => ({ rememberEntry: jest.fn() }));
jest.mock('../../services/localLearnerService', () => ({
  localLearnerService: { saveProfile: jest.fn(), finishRegistration: jest.fn() },
}));

const request = {
  mode: 'create' as const, name: ' Maya ', code: ' learner_1 ', password: 'sample12',
  confirm: 'sample12', current: '', proof: '',
};
const setPassword = jest.fn();
const auth: CloudServices['learnerAuth'] = {
  session: jest.fn(), request: jest.fn(), verify: jest.fn(), signOut: jest.fn(), setPassword,
};

beforeEach(() => jest.resetAllMocks());

it('validates before staging a learner or requesting a cloud password', async () => {
  const invalid = { ...request, code: '1' };
  expect(passwordIssue(invalid)).toBe('username');
  expect(passwordIssue({ ...request, confirm: '' })).toBe('mismatch');
  expect((await submitPassword(auth, invalid, null, jest.fn())).ok).toBe(false);
  expect(localLearnerService.saveProfile).not.toHaveBeenCalled();
  expect(setPassword).not.toHaveBeenCalled();
});

it('reuses the staged profile after a network failure and remembers only successful entry', async () => {
  jest.mocked(localLearnerService.saveProfile).mockResolvedValue({
    profile_id: 'local', auth_user_id: null, display_name: 'Maya', role: 'learner', created_at: '', updated_at: '',
  });
  const staged = jest.fn();
  setPassword.mockResolvedValueOnce({ ok: false, code: 'network' }).mockResolvedValueOnce({ ok: true, data: 'remote' });
  expect(await submitPassword(auth, request, null, staged)).toEqual({ ok: false, code: 'network' });
  expect(staged).toHaveBeenCalledWith('local');
  expect(rememberEntry).not.toHaveBeenCalled();
  expect(localLearnerService.finishRegistration).not.toHaveBeenCalled();
  await submitPassword(auth, request, 'local', staged);
  expect(localLearnerService.saveProfile).toHaveBeenCalledTimes(1);
  expect(localLearnerService.finishRegistration).toHaveBeenCalledWith('local');
  expect(rememberEntry).toHaveBeenCalledWith('learner', 'local');
});

it('skips offline and unlinked profiles and retries a failed backup without overlap', async () => {
  let online = false;
  const active = jest.fn().mockResolvedValue({ profile_id: 'one', auth_user_id: null });
  const upload = jest.fn().mockRejectedValueOnce(Error('network')).mockResolvedValue(undefined);
  const sync = jest.fn();
  const tasks = createSyncTasks({ active, upload, online: () => online, progress: { ...pendingCloudServices.progress, sync } });
  await Promise.all([tasks.backup(), tasks.recover()]);
  expect(active).not.toHaveBeenCalled();
  online = true;
  await Promise.all([tasks.backup(), tasks.recover()]);
  expect(upload).not.toHaveBeenCalled();
  expect(sync).not.toHaveBeenCalled();
  active.mockResolvedValue({ profile_id: 'two', auth_user_id: 'linked' });
  await Promise.all([tasks.backup(), tasks.backup(), tasks.recover()]);
  expect(upload).toHaveBeenCalledTimes(1);
  expect(sync).toHaveBeenCalledTimes(1);
  await tasks.backup();
  expect(upload.mock.calls).toEqual([['two'], ['two']]);
});
