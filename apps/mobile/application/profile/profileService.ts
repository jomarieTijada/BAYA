import { enteredRole } from '../cloud/learnerEntry';
import type { CloudServices, FailureCode } from '../cloud/contracts';
import { getReadyDatabase } from '../services/localDatabase';
import { localLearnerService, applyCompletedTopics } from '../services/localLearnerService';
import { readWallet } from '../rewards/wallet';
import { createApprovedModules, getLessonProgress } from '../../content/modules/catalog';
import { reconcileAchievements } from '../achievements/reconciliation';
import { learnerRepository } from '../../data/database/repositories/learnerRepository';
import { workspaceRepository } from '../../data/database/repositories/workspaceRepository';
import { appState } from '../../data/database/repositories/appStateRepository';
import type { DatabaseConnection } from '../../data/database/types';

export const avatarNames = {
  personFilled: 'Person', star: 'Star', lessons: 'Book', pencil: 'Pencil', achievement: 'Trophy', cloud: 'Cloud',
} as const;
export type Avatar = keyof typeof avatarNames;
export type Role = 'mentor' | 'learner';
type Account = { name?: string; email?: string; publicId?: string; workspaces?: string[] };
const avatarKey = (id: string) => 'profile.avatar.' + id;
const cacheKey = (role: Role, owner: string) => 'profile.account.' + role + '.' + owner;
const disconnected = (code: FailureCode) => code === 'offline' || code === 'network';

export async function learnerAvatar(id: string, db?: DatabaseConnection): Promise<Avatar> {
  const stored = await appState.read(db ?? await getReadyDatabase(), avatarKey(id));
  return stored && Object.hasOwn(avatarNames, stored) ? stored as Avatar : 'personFilled';
}

async function learnerData(db: DatabaseConnection, id: string) {
  const completed = await learnerRepository.completed(db, id);
  const modules = applyCompletedTopics(createApprovedModules(), new Set(completed.map(row => row.activity_id)));
  const topics = modules.flatMap(module => module.topics);
  const earned = (await reconcileAchievements(id, db)).filter(item => item.unlockedAt)
    .sort((a, b) => b.unlockedAt!.localeCompare(a.unlockedAt!));
  return {
    progress: getLessonProgress(modules),
    current: topics.find(topic => !topic.completed)?.title,
    achievements: earned.map(item => item.definition.title),
    wallet: await readWallet(id, db),
    avatar: await learnerAvatar(id, db),
  };
}

async function cached(db: DatabaseConnection, key: string): Promise<Account> {
  const raw = await appState.read(db, key);
  if (!raw) return {};
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== 'object' ||
        [value.name, value.email, value.publicId].some(field => field != null && typeof field !== 'string') ||
        (value.workspaces && (!Array.isArray(value.workspaces) || value.workspaces.some((n: unknown) => typeof n !== 'string')))) return {};
    return value;
  } catch { return {}; }
}

async function identity(role: Role, services: CloudServices, db: DatabaseConnection) {
  if (enteredRole() !== role) throw Error('Wrong role');
  if (role === 'mentor') {
    const owner = await services.auth.savedSessionOwner?.();
    if (!owner) throw Error('Sign in required');
    return { owner, local: null };
  }
  const local = await localLearnerService.getActiveLearner(db);
  if (!local?.auth_user_id || local.auth_user_id !== await services.learnerAuth?.savedSessionOwner?.(local.profile_id))
    throw Error('Learner changed');
  return { owner: local.auth_user_id, local };
}

export type ProfileView = {
  role: Role; id: string; name: string; created?: string; saved: boolean; account: Account;
  learning?: Awaited<ReturnType<typeof learnerData>>;
};

/** Local data is available before cloud reads. Cached account data never authorizes cloud access. */
export async function loadProfile(role: Role, services: CloudServices, showLocal: (view: ProfileView) => void,
  override?: DatabaseConnection): Promise<ProfileView> {
  const db = override ?? await getReadyDatabase();
  const { owner, local } = await identity(role, services, db);
  const key = cacheKey(role, local ? owner + '.' + local.profile_id : owner);
  const saved = await cached(db, key);
  const learning = local ? await learnerData(db, local.profile_id) : undefined;
  const view = (account: Account, offline: boolean): ProfileView => {
    const name = local?.display_name ?? account.name;
    if (!name) throw Error('Missing profile');
    return { role, id: local?.profile_id ?? owner, name, created: local?.created_at, learning, saved: offline, account };
  };
  const check = async () => {
    const current = await identity(role, services, db);
    if (owner !== current.owner || local?.profile_id !== current.local?.profile_id) throw Error('Account changed');
  };
  let account: Account;
  let offline = false;
  if (local) {
    if (!saved.workspaces) {
      const rows = await workspaceRepository.getLearnerWorkspaces(local.profile_id, db);
      const names = rows.filter(row => row.status === 'active').map(row => row.workspace_name);
      if (names.length) saved.workspaces = names;
    }
    await check();
    showLocal(view(saved, true));
    const session = await services.learnerAuth!.session();
    if (!session.ok && disconnected(session.code)) { await check(); return view(saved, true); }
    if (!session.ok || !session.data) {
      await appState.remove(db, key);
      throw Error('Sign in required');
    }
    const learner = session.data;
    const result = await services.workspaces.memberships();
    offline = !result.ok && disconnected(result.code);
    account = {
      publicId: session.data.publicId, email: session.data.email,
      workspaces: result.ok ? result.data.filter(row => row.membership.is_active &&
        row.membership.learner_profile_id === learner.profileId && row.workspace.status === 'active')
        .map(row => row.workspace.workspace_name) : offline ? saved.workspaces : undefined,
    };
  } else {
    const session = await services.auth.session();
    await check();
    if (!session.ok && disconnected(session.code)) return view(saved, true);
    if (!session.ok || !session.data || session.data.authUserId !== owner || !session.data.displayName) {
      await appState.remove(db, key);
      throw Error('Mentor verification required');
    }
    const mentor = session.data;
    const result = await services.workspaces.listOwned();
    offline = !result.ok && disconnected(result.code);
    account = { name: mentor.displayName, email: mentor.email,
      workspaces: result.ok ? result.data.filter(row => row.mentor_profile_id === mentor.mentorProfileId)
        .map(row => row.workspace_name) : offline ? saved.workspaces : undefined };
  }
  await check();
  await appState.save(db, key, JSON.stringify(account));
  return view(account, offline);
}

export async function editLearner(services: CloudServices, id: string, name: string, avatar: Avatar, override?: DatabaseConnection) {
  const db = override ?? await getReadyDatabase();
  const { local } = await identity('learner', services, db);
  if (!db.withTransactionAsync || !name.trim() || name.trim().length > 100 || !Object.hasOwn(avatarNames, avatar) || local?.profile_id !== id)
    throw Error('Invalid profile');
  await db.withTransactionAsync(async tx => {
    const active = await localLearnerService.getActiveLearner(tx);
    if (enteredRole() !== 'learner' || active?.profile_id !== id || active.auth_user_id !== local.auth_user_id)
      throw Error('Learner changed');
    await learnerRepository.rename(tx, id, name.trim(), new Date().toISOString());
    await appState.save(tx, avatarKey(id), avatar);
  });
}
