import { localLearnerService } from '../services/localLearnerService';
import type { CloudServices, Result } from './contracts';
import { storage } from '../../data/cloud/sessionStorage';

type Role = 'learner' | 'mentor';
const key = 'baya.lastEntry';
let role: Role | null = null;

export function enteredRole() { return role; }
export function dashboardForEntry() {
  if (role === 'learner') return '/learner/home';
  if (role === 'mentor') return '/mentor/workspaces';
  return null;
}
export function hasEnteredLearnerAccount() { return role === 'learner'; }

export async function rememberEntry(...[next, profileId]: [next: 'learner', profileId: string] | [next: 'mentor' | null]) {
  await storage.setItem(key, next === 'learner' ? `learner.${profileId}` : next ?? 'signed-out');
  role = next;
}

export async function leaveSession(role: Role, services: CloudServices): Promise<Result<void>> {
  if (role === 'mentor') {
    if (!services.auth.signOut) return { ok: false, code: 'unavailable' };
    const result = await services.auth.signOut();
    if (!result.ok) return result;
  } else if (services.learnerAuth) {
    const session = await services.learnerAuth.session();
    if (!session.ok) return session;
    // Anonymous credentials are the only way to retain this device's membership.
    if (session.data?.email || session.data?.passwordEnabled) {
      const result = await services.learnerAuth.signOut();
      if (!result.ok) return result;
    }
  }
  await rememberEntry(null);
  return { ok: true, data: undefined };
}

async function readEntry(services: CloudServices): Promise<Role | null> {
  const saved = await storage.getItem(key);
  if (saved === 'signed-out') return null;
  const mentor = (saved === 'mentor' || !saved) && !!await services.auth.savedSessionOwner?.();
  if (saved === 'mentor') return mentor ? 'mentor' : null;

  const learner = await localLearnerService.getActiveLearner();
  const matchesProfile = learner && saved === `learner.${learner.profile_id}`;
  const resumeLearner = !!learner?.auth_user_id && (!saved || !!matchesProfile)
    && !await localLearnerService.pendingRegistration()
    && learner.auth_user_id === await services.learnerAuth?.savedSessionOwner?.(learner.profile_id);
  if (resumeLearner === mentor) return null;
  return resumeLearner ? 'learner' : 'mentor';
}

export async function restoreEntry(services: CloudServices, signal?: AbortSignal) {
  const restored = await readEntry(services);
  if (!signal?.aborted) role = restored;
}

export async function restoreOnStartup(services: CloudServices, signal: AbortSignal) {
  try {
    await restoreEntry(services, signal);
  } catch {
    if (signal.aborted) return false;
    await new Promise(resolve => setTimeout(resolve, 500));
    if (signal.aborted) return false;
    try { await restoreEntry(services, signal); }
    catch { return false; }
  }
  return true;
}
