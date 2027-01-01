import { workspace as workspacePolicy } from '../../constants/accountPolicy';
import type { WorkspaceVisibility } from '../database/types';
import type { SupabaseClient } from '@supabase/supabase-js';

export function createCloudGateway(client: SupabaseClient) {
  const rpc = async (name: string, args: Record<string, unknown>) => {
    const { data, error } = await client.rpc(name, args);
    if (error) throw error;
    return data as unknown;
  };
  return {
    session: () => client.auth.getSession(),
    user: () => client.auth.getUser(),
    assurance: () => client.auth.mfa.getAuthenticatorAssuranceLevel(),
    saveSession: (tokens: { access_token: string; refresh_token: string }) => client.auth.setSession(tokens),
    signOut: () => client.auth.signOut({ scope: 'local' }),
    passwordLogin: (email: string, password: string) => client.auth.signInWithPassword({ email, password }),
    registerMentor: (name: string, email: string, password: string) =>
      client.auth.signUp({ email, password, options: { data: { display_name: name } } }),
    resendSignup: (email: string) => client.auth.resend({ type: 'signup', email }),
    sendLoginCode: (email: string) => client.auth.signInWithOtp({ email, options: { shouldCreateUser: false } }),
    sendLearnerCode: (email: string, name: string) => client.auth.signInWithOtp({
      email, options: { shouldCreateUser: true, data: { account_type: 'learner', display_name: name } },
    }),
    verifyCode: (email: string, token: string, type: 'email' | 'email_change' | 'recovery') =>
      client.auth.verifyOtp({ email, token, type }),
    requestReset: (email: string) => client.auth.resetPasswordForEmail(email),
    updatePassword: (password: string) => client.auth.updateUser({ password }),
    updateEmail: (email: string) => client.auth.updateUser({ email }),
    newLearner: (id: string, name: string) => client.auth.signInAnonymously({
      options: { data: { new_learner_id: id, display_name: name } },
    }),
    anonymousSession: () => client.auth.signInAnonymously(),
    learnerPassword: (body: Record<string, string | undefined>) => client.functions.invoke('learner-password', { body }),
    learnerProfile: (user: string) => client.from('profiles').select('profile_id,role').eq('auth_user_id', user).single(),
    mentorProfile: (user: string) => client.from('profiles').select('profile_id,display_name')
      .eq('auth_user_id', user).eq('role', 'mentor').maybeSingle(),
    mentorDetails: (id: string) => client.from('mentor_profiles').select('mentor_profile_id').eq('profile_id', id).maybeSingle(),
    recoveryStatus: () => client.rpc('learner_recovery_status'),
    legacyCompletions: () => client.rpc('legacy_learner_completions'),
    issueCard: () => client.rpc('issue_learner_recovery_card'),
    recoverCard: (id: string, secret: string) => client.rpc('recover_learner_card', { p_public_id: id, p_secret: secret }),

    uploadName: (owner: string, revision: number, name: string | null) =>
      client.rpc('backup_learner_name', { p_expected: owner, p_revision: revision, p_name: name }),
    uploadAttempts: (owner: string, rows: unknown[]) =>
      client.rpc('backup_learner_attempts', { p_expected: owner, p_rows: rows }),
    readAttempts: (owner: string, after: string) =>
      client.rpc('restore_learner_attempts', { p_expected: owner, p_after: after }),
    claimInstallation: (token: string) => client.rpc('claim_spending_installation', { p_token: token }),
    purchaseHint: (owner: string, row: Record<string, unknown>, cost: number) => client.rpc('purchase_learner_hint', {
      p_expected: owner, p_attempt: row.attempt_id, p_question: row.question_id,
      p_checkpoint: row.checkpoint_id, p_payload: row.payload, p_cost: cost,
    }),
    uploadRecord: (owner: string, kind: string, body: unknown, permit: string) =>
      client.rpc('backup_learning_record', { p_expected: owner, p_kind: kind, p_body: body, p_permit: permit }),
    readRecords: (owner: string, kind: string, after: string) =>
      client.rpc('restore_learning_records', { p_expected: owner, p_kind: kind, p_after: after }),

    syncProgress: (version: string, name: string, completed: { topicKey: string; completedAt: string }[]) =>
      rpc('sync_learning_progress', { p_version: version, p_name: name, p_completed: completed }),
    dashboard: (id: string, offset: number) => rpc('get_progress_dashboard', { p_workspace_id: id, p_offset: offset }),
    learnerProgress: (id: string, profile: string) =>
      rpc('get_learner_progress', { p_workspace_id: id, p_profile_id: profile }),

    discover: () => rpc('discover_workspaces', {}),
    requestPublic: (id: string, operation: string) =>
      rpc('request_public_workspace', { p_workspace_id: id, p_operation: operation }),
    redeem: (code: string) => rpc('redeem_enrollment_code', { p_code: code }),
    requestJoin: (code: string, operation?: string) => operation
      ? rpc('submit_workspace_request', { p_code: code, p_operation: operation })
      : rpc('request_workspace_join', { p_code: code }),
    myRequests: () => rpc('list_my_join_requests', {}),
    pendingRequests: (id: string) => rpc('list_workspace_join_requests', { p_workspace_id: id }),
    review: (id: string, decision: 'approved' | 'rejected') =>
      rpc('review_workspace_join_request', { p_request_id: id, p_decision: decision }),
    updateWorkspace: (id: string, name: string, status: string, capacity?: number, visibility?: WorkspaceVisibility) =>
      rpc('update_workspace', { p_workspace_id: id, p_name: name, p_status: status,
        ...(visibility ? { p_capacity: capacity ?? null, p_visibility: visibility } : capacity !== undefined && { p_capacity: capacity }) }),
    members: (id: string) => rpc('list_workspace_members', { p_workspace_id: id }),
    recoveryHelper: (id: string | null) => rpc('set_learner_recovery_helper', { p_workspace: id }),
    invite: (id: string, publicId: string) => rpc('issue_enrollment_code', { p_workspace: id, p_public_id: publicId }),
    mentorRecovery: (id: string, profile: string, revoke: boolean) =>
      rpc('mentor_recovery_code', { p_workspace: id, p_learner: profile, p_revoke: revoke }),
    setActive: (id: string, profile: string, active: boolean) =>
      rpc('set_workspace_member_active', { p_workspace_id: id, p_profile_id: profile, p_active: active }),
    owned: () => rpc('list_owned_workspaces', {}),
    createWorkspace: (name: string, capacity?: number, visibility?: WorkspaceVisibility) =>
      rpc('create_workspace', { p_name: name,
        ...(visibility ? { p_capacity: capacity ?? workspacePolicy.defaultCapacity, p_visibility: visibility } : capacity !== undefined && { p_capacity: capacity }) }),
    details: (id: string) => rpc('get_workspace_details', { p_workspace_id: id }),
    join: (code: string) => rpc('join_workspace', { p_code: code }),
    leave: (membershipId: string, joinedAt: string) =>
      rpc('leave_workspace', { p_membership_id: membershipId, p_joined_at: joinedAt }),
    memberships: () => rpc('list_my_memberships', {}),
  };
}

export type CloudGateway = ReturnType<typeof createCloudGateway>;