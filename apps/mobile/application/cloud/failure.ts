import type { FailureCode } from './types';

export function cloudFailure(error: unknown): { ok: false; code: FailureCode } {
  const e = error as { code?: string; message?: string; status?: number } | null;
  // A known access denial must never become a retainable offline result.
  if (e?.message === 'learner_login_required') return { ok: false, code: 'learner_login_required' };
  if (e?.status === 401 || e?.status === 403 || ['42501', 'session_not_found', 'refresh_token_not_found'].includes(e?.code ?? '')) return { ok: false, code: 'unauthorized' };
  if (e?.message === 'invalid_capacity' || e?.code === 'invalid_capacity') return { ok: false, code: 'invalid_capacity' };
  if (e?.message === 'workspace_full') return { ok: false, code: 'workspace_full' };
  if (e?.code === 'P0001') return { ok: false, code: 'inactive' };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: false, code: 'offline' };
  const codes: Record<string, FailureCode> = {
    '42501': 'unauthorized', 'P0002': 'not_found', 'P0001': 'inactive',
    '22023': 'invalid_code', '23505': 'conflict', invalid_credentials: 'credentials',
    otp_expired: 'expired_code', user_already_exists: 'exists', email_exists: 'exists', user_not_found: 'account_not_found', workspace_full: 'workspace_full',
    session_not_found: 'unauthorized', refresh_token_not_found: 'unauthorized',
    anonymous_provider_disabled: 'learner_auth_disabled', signup_disabled: 'learner_auth_disabled',
    '40001': 'already_processed',
    '42P01': 'unavailable', PGRST202: 'unavailable',
    weak_password: 'weak_password', over_email_send_rate_limit: 'rate_limited',
    over_request_rate_limit: 'rate_limited', over_sms_send_rate_limit: 'rate_limited',
    unavailable: 'unavailable', learner_required: 'learner_required',
    mentor_profile_missing: 'mentor_profile_missing', PGRST116: 'unavailable',
    learner_login_required: 'learner_login_required', account_mismatch: 'account_mismatch',
  };
  return { ok: false, code: codes[e?.code ?? ''] ?? (e?.status === 429 ? 'rate_limited' : 'network') };
}
