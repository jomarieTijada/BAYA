import type { Result, WorkspaceSummary } from './types';
import type { WorkspaceVisibility, WorkspaceMembership } from '../../data/database/types';
import type { ProgressServices } from '../progress/contracts';
export type { FailureCode, Result, WorkspaceSummary } from './types';
export type { WorkspaceVisibility } from '../../data/database/types';

export type MentorSession = {
  authUserId: string;
  /** The mentor's own PROFILES row, never a learner membership identity. */
  profileId: string;
  mentorProfileId: string;
  displayName?: string;
  email?: string;
};
export type Challenge = { id: string; email: string };
export type AuthOutcome =
  | { kind: 'authenticated' }
  | { kind: 'otp'; challenge: Challenge }
  | { kind: 'check_email' };
export type JoinedWorkspace = {
  workspace: WorkspaceSummary;
  membership: Omit<WorkspaceMembership, 'is_active'> & { is_active: boolean };
  alreadyJoined: boolean;
};
export type LobbyWorkspace = {
  workspace_id: string;
  workspace_name: string;
  membership: 'none' | 'pending' | 'joined' | 'rejected' | 'inactive' | 'unknown';
};
export type WorkspaceLobby = { cached: boolean; workspaces: LobbyWorkspace[] };
export type WorkspaceMember = { profileId: string; displayName: string; active: boolean };
export type JoinRequest = {
  learner_code?:string; similar?:{name:string;code:string|null}[];
  request_id: string; workspace_id: string; learner_profile_id: string;
  display_name: string; workspace_name: string;
  status: 'pending' | 'approved' | 'rejected'; requested_at: string;
  reviewed_at: string | null; reviewed_by: string | null;
};
export type JoinRequestOutcome =
  | { kind: 'request_submitted' | 'already_pending'; request: JoinRequest }
  | { kind: 'already_member'; joined: JoinedWorkspace };
export type LearnerCloudSession = { email: string; publicId?: string; passwordEnabled?:boolean; profileId: string };
/** Adapters must resolve identity from their authenticated session, never from caller-supplied profile IDs. */
export interface CloudServices {
  learnerAuth?: {
    savedSessionOwner?(profileId: string): Promise<string | null>;
    backupStatus?():Promise<Result<{enabled:boolean;last:string|null}>>;
    syncBackup?():Promise<Result<void>>;
    setPassword?(password:string,currentPassword?:string,username?:string):Promise<Result<string>>;
    loginPassword?(code:string,password:string):Promise<Result<string>>;
    resetPassword?(code:string,password:string,proof:string):Promise<Result<void>>;
    issueCard?(): Promise<Result<{public_id:string; secret:string}>>;
    startEmailRecovery?(email:string):Promise<Result<void>>;
    finishEmailRecovery?(email:string,otp:string):Promise<Result<string>>;
    recoverCard?(publicId:string, secret:string): Promise<Result<string>>;
    session(): Promise<Result<LearnerCloudSession | null>>;
    request(email: string): Promise<Result<Challenge>>;
    verify(id: string, code: string): Promise<Result<LearnerCloudSession>>;
    signOut(): Promise<Result<void>>;
  };
  progress: ProgressServices;
  policy: {
    passwordError?: (password: string) => string | undefined;
    workspaceNameError?: (name: string) => string | undefined;
    workspaceCodeError?: (code: string) => string | undefined;
  };
  auth: {
    savedSessionOwner?(): Promise<string | null>;
    session(): Promise<Result<MentorSession | null>>;
    login(email: string, password: string): Promise<Result<AuthOutcome>>;
    register(
      name: string,
      email: string,
      password: string,
    ): Promise<Result<AuthOutcome>>;
    verify(challengeId: string, code: string): Promise<Result<AuthOutcome>>;
    resend(challengeId: string): Promise<Result<Challenge>>;
    resetPassword(email: string): Promise<Result<void>>;
    completePasswordReset?(email: string, code: string, password: string): Promise<Result<void>>;
    signOut?(): Promise<Result<void>>;
  };
  workspaces: {
    discover(): Promise<Result<WorkspaceLobby>>;
    requestPublic(id: string, operationId: string): Promise<Result<'pending' | 'joined'>>;
    requestJoin?(code: string, operationId?:string): Promise<Result<JoinRequestOutcome>>;
    myRequests?(): Promise<Result<JoinRequest[]>>;
    pendingRequests?(id: string): Promise<Result<JoinRequest[]>>;
    reviewRequest?(id: string, decision: 'approved' | 'rejected'): Promise<Result<JoinRequest>>;
    update?(id: string, name: string, status: 'active' | 'archived', capacity?: number, visibility?: WorkspaceVisibility): Promise<Result<WorkspaceSummary>>;
    members?(id: string): Promise<Result<WorkspaceMember[]>>;
    recoveryHelper?(workspaceId:string|null): Promise<Result<void>>;
    inviteLearner?(workspaceId:string,publicId:string):Promise<Result<string>>;
    mentorRecovery?(workspaceId:string,profileId:string,revoke:boolean): Promise<Result<{public_id?:string;secret?:string}>>;
    setMemberActive?(id: string, profileId: string, active: boolean): Promise<Result<void>>;
    listOwned(): Promise<Result<WorkspaceSummary[]>>;
    create(name: string, capacity?: number, visibility?: WorkspaceVisibility): Promise<Result<WorkspaceSummary>>;
    details(workspaceId: string): Promise<Result<WorkspaceSummary>>;
    join(code: string): Promise<Result<JoinedWorkspace>>;
    leave(membership: JoinedWorkspace['membership']): Promise<Result<void>>;
    memberships(): Promise<Result<JoinedWorkspace[]>>;
  };
}
const unavailable = async (): Promise<{ ok: false; code: 'unavailable' }> => ({
  ok: false,
  code: 'unavailable',
});
/** Deliberately no fake session, persistence, codes, or success responses. */
export const pendingCloudServices: CloudServices = {
  progress: { sync: unavailable, dashboard: unavailable, learner: unavailable },
  policy: {},
  auth: {
    session: unavailable,
    login: unavailable,
    register: unavailable,
    verify: unavailable,
    resend: unavailable,
    resetPassword: unavailable,
  },
  workspaces: {
    discover: unavailable,
    requestPublic: unavailable,
    requestJoin: unavailable,
    myRequests: unavailable,
    pendingRequests: unavailable,
    reviewRequest: unavailable,
    listOwned: unavailable,
    create: unavailable,
    details: unavailable,
    join: unavailable,
    leave: unavailable,
    memberships: unavailable,
  },
};
