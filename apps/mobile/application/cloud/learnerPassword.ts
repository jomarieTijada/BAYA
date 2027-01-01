import { password as passwordLimits, validUsername } from '../../constants/accountPolicy';
import { localLearnerService } from '../services/localLearnerService';
import { rememberEntry } from './learnerEntry';
import type { CloudServices, Result } from './contracts';

export type PasswordMode = 'create' | 'setup' | 'change' | 'login' | 'reset';
type PasswordRequest = {
  mode: PasswordMode; name: string; code: string; password: string;
  confirm: string; current: string; proof: string;
};

export function passwordIssue({ mode, name, code, password, confirm }: PasswordRequest) {
  if (mode === 'create' && !name.trim()) return 'name';
  if (mode !== 'login') {
    if (password.length < passwordLimits.min) return 'length';
    if (password.length > passwordLimits.max) return 'tooLong';
    if (password !== confirm) return 'mismatch';
  }
  if (mode === 'login' && (!password || password.length > 128)) return 'credentials';
  if (!validUsername(code, mode === 'create')) {
    if (mode === 'login') return 'credentials';
    if (mode === 'create') return 'username';
  }
  return null;
}

export async function submitPassword(
  auth: CloudServices['learnerAuth'], request: PasswordRequest, saved: string | null,
  onStaged: (profileId: string) => void,
): Promise<Result<void>> {
  const { mode, name, code, password, proof, current } = request;
  if (passwordIssue(request)) return { ok: false, code: 'credentials' };
  let localId = saved;
  if (mode === 'create' && !localId) {
    const profile = await localLearnerService.saveProfile(name.trim(), '', undefined, true, true);
    localId = profile.profile_id;
    // Keep the pending registration across a failed remote call, including thrown errors.
    onStaged(localId);
  }
  const result = mode === 'login' ? await auth?.loginPassword?.(code, password)
    : mode === 'reset' ? await auth?.resetPassword?.(code, password, proof.trim())
    : await auth?.setPassword?.(password, current || undefined, mode === 'create' ? code.trim() : undefined);
  if (!result?.ok) return result ?? { ok: false, code: 'unavailable' };
  const accountId = mode === 'login' ? result.data : mode === 'create' ? localId : null;
  if (typeof accountId === 'string') {
    await localLearnerService.finishRegistration(accountId);
    await rememberEntry('learner', accountId);
  }
  return { ok: true, data: undefined };
}
