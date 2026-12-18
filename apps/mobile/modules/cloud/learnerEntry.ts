import { localLearnerService } from '../../database/services/localLearnerService';
import type { CloudServices } from './services';
import { storage } from './sessionStorage';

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
