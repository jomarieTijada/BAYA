import type { Workspace } from '../../data/database/types';

export type FailureCode =
  | 'unavailable'
  | 'learner_auth_disabled'
  | 'already_processed'
  | 'offline'
  | 'unauthorized'
  | 'credentials'
  | 'exists'
  | 'account_not_found'
  | 'invalid_capacity'
  | 'workspace_full'
  | 'invalid_code'
  | 'expired_code'
  | 'not_found'
  | 'inactive'
  | 'conflict'
  | 'rate_limited'
  | 'weak_password'
  | 'learner_required'
  | 'mentor_profile_missing'
  | 'learner_login_required'
  | 'account_mismatch'
  | 'incompatible_progress'
  | 'network';
export type Result<T> =
  | { ok: true; data: T }
  | { ok: false; code: FailureCode };
// Progress dashboards may return a partial workspace without management settings.
export type WorkspaceSummary = Omit<Workspace, 'visibility'> & {
  visibility?: Workspace['visibility'];
  learner_capacity?: number;
  learnerCount?: number;
  pendingCount?: number;
  lastSyncedAt?: string;
};
