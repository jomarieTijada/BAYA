import { createInMemoryDatabase } from '../../../test-utils/sqlite';
import { initDatabase } from '../../services/localDatabase';
import { localLearnerService } from '../../services/localLearnerService';
import { pendingCloudServices, type CloudServices } from '../../cloud/contracts';
import { rememberEntry } from '../../cloud/learnerEntry';
import { readWallet } from '../../rewards/wallet';
import { editLearner, loadProfile } from '../profileService';

jest.mock('../../../data/cloud/sessionStorage', () => ({ storage: { setItem: jest.fn() } }));

const services: CloudServices = {
  ...pendingCloudServices,
  auth: { ...pendingCloudServices.auth, savedSessionOwner: jest.fn(), session: jest.fn() },
  learnerAuth: { savedSessionOwner: jest.fn(), session: jest.fn(), request: jest.fn(), verify: jest.fn(), signOut: jest.fn() },
  workspaces: { ...pendingCloudServices.workspaces, listOwned: jest.fn(), memberships: jest.fn() },
};
const workspace = { workspace_id: 'room', workspace_name: 'Grade 4', workspace_code: 'code',
  mentor_profile_id: 'm', status: 'active', created_at: '2026-10-01' };
const offline = { ok: false as const, code: 'offline' as const };
let db: ReturnType<typeof createInMemoryDatabase>;
let id: string;
beforeEach(async () => {
  jest.resetAllMocks();
  db = createInMemoryDatabase();
  await initDatabase({ dbOverride: db, seed: true });
  id = (await localLearnerService.saveProfile('Aya', '', db)).profile_id;
  await db.runAsync('UPDATE profiles SET auth_user_id=? WHERE profile_id=?', ['auth-a', id]);
  await rememberEntry('learner', id);
  jest.mocked(services.learnerAuth!.savedSessionOwner!).mockResolvedValue('auth-a');
  jest.mocked(services.learnerAuth!.session).mockResolvedValue(offline);
  jest.mocked(services.auth.savedSessionOwner!).mockResolvedValue('mentor-user');
});
afterEach(async () => { await db.closeAsync?.(); });

test('reads SQLite progress, a verified membership and wallet, then reopens edited data offline', async () => {
  await localLearnerService.completeTopic('topic-1-1', db, id);
  jest.mocked(services.learnerAuth!.session).mockResolvedValueOnce({ ok: true, data: { email: '', publicId: 'ID-A', profileId: 'remote-a' } });
  const joined = { workspace, alreadyJoined: true, membership: { workspace_id: 'room', learner_profile_id: 'remote-a',
    is_active: true, membership_id: 'joined', joined_at: '2026-10-01', last_synced_at: null } };
  jest.mocked(services.workspaces.memberships).mockResolvedValue({ ok: true, data: [joined,
    { ...joined, membership: { ...joined.membership, is_active: false } }] });
  const profile = await loadProfile('learner', services, jest.fn(), db);
  expect(profile).toMatchObject({ name: 'Aya', account: { publicId: 'ID-A', workspaces: ['Grade 4'] },
    learning: { progress: { completedTopicsCount: 1, completedCount: 0 }, wallet: await readWallet(id, db) } });
  expect(profile.learning!.achievements.length).toBeGreaterThan(0);
  await editLearner(services, id, '  Tala ', 'star', db);
  const next = await loadProfile('learner', services, jest.fn(), db);
  expect(next).toMatchObject({ ...profile, name: 'Tala', saved: true, learning: { ...profile.learning, avatar: 'star' } });
  expect((await localLearnerService.getActiveLearner(db))?.profile_id).toBe(id);
});

test('rejects a role mismatch, stale learner, invalid edit and logout', async () => {
  const show = jest.fn();
  await expect(loadProfile('mentor', services, show, db)).rejects.toThrow();
  await expect(editLearner(services, id, '  ', 'star', db)).rejects.toThrow();
  await expect(editLearner(services, 'another', 'B', 'star', db)).rejects.toThrow();
  jest.mocked(services.learnerAuth!.savedSessionOwner!).mockResolvedValue('different');
  await expect(loadProfile('learner', services, show, db)).rejects.toThrow();
  await rememberEntry('mentor');
  await expect(loadProfile('learner', services, show, db)).rejects.toThrow();
  await rememberEntry(null);
  await expect(loadProfile('mentor', services, show, db)).rejects.toThrow();
  expect(show).not.toHaveBeenCalled();
});

test('restricts mentor offline access to the same previously verified account and honors denial', async () => {
  await rememberEntry('mentor');
  const load = () => loadProfile('mentor', services, jest.fn(), db);
  jest.mocked(services.auth.session).mockResolvedValue(offline);
  await expect(load()).rejects.toThrow();
  jest.mocked(services.auth.session).mockResolvedValueOnce({ ok: true, data: {
    authUserId: 'mentor-user', mentorProfileId: 'm', profileId: 'p', displayName: 'Ana', email: 'ana@example.test' } });
  jest.mocked(services.workspaces.listOwned).mockResolvedValue({ ok: true, data: [workspace, { ...workspace, mentor_profile_id: 'other' }] });
  const mentor = await load();
  expect(mentor).toMatchObject({ name: 'Ana', account: { email: 'ana@example.test', workspaces: ['Grade 4'] } });
  expect(await load()).toEqual({ ...mentor, saved: true });
  jest.mocked(services.auth.savedSessionOwner!).mockResolvedValueOnce('another-mentor');
  await expect(load()).rejects.toThrow();
  jest.mocked(services.auth.session).mockResolvedValueOnce({ ok: false, code: 'unauthorized' });
  await expect(load()).rejects.toThrow();
  await expect(load()).rejects.toThrow();
});
