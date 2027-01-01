import { credentialMessages, password } from '../../constants/accountPolicy';
import { verifyLearnerIdentity } from './learnerIdentity';
import { cloudFailure } from './failure';
import type { LobbyCache } from './workspaceDiscovery';
import { workspaceService } from './workspaceService';
import { field, object } from './workspaceReceipts';
import type { CloudGateway } from '../../data/cloud/gateway';
import { createLearnerEmailAuth, type LocalCloudIdentity } from './learnerEmailAuth';
import { createProgressServices } from '../progress/progressService';
import type { ProgressSnapshot } from '../progress/contracts';
import type { CloudServices, Result, AuthOutcome } from './contracts';

type LearnerIdentity = LocalCloudIdentity;
type Dependencies = {
  lobbyCache?: LobbyCache;
  mentor: CloudGateway;
  learnerClient: (localId: string) => CloudGateway;
  recoveryClient: () => CloudGateway;
  activeLearner: () => Promise<LearnerIdentity | null>;
  bindLearner?: (localId: string, userId: string) => Promise<void>;
  progressSnapshot?: () => Promise<ProgressSnapshot>;
};
const ok = <T>(data: T): Result<T> => ({ ok: true, data });
async function attempt<T>(operation: () => Promise<T>): Promise<Result<T>> {
  try { return ok(await operation()); } catch (e) { return cloudFailure(e); }
}

export function createCloudServices({ mentor, learnerClient, recoveryClient, activeLearner, progressSnapshot, bindLearner, lobbyCache }: Dependencies): CloudServices {
  const challenges = new Map<string, { email: string; type: 'signup' | 'login' }>();
  const learnerAuth = createLearnerEmailAuth({ clientFor: learnerClient, activeLearner, bind: bindLearner ?? (async () => { throw { code: 'unavailable' }; }), failure: cloudFailure });
  let sequence = 0;
  function challenge(email: string, type: 'signup' | 'login' = 'signup'): AuthOutcome {
    const id = `signup-${++sequence}`;
    challenges.set(id, { email, type });
    return { kind: 'otp', challenge: { id, email } };
  }
  const identityRequests = new Map<string, Promise<CloudGateway | null>>();

  async function learner(requireAccount: boolean): Promise<CloudGateway | null> {
    const identity = await activeLearner();
    if (!identity) { if (!requireAccount) return null; throw { code: 'learner_required' }; }
    const key = `${identity.profile_id}:${requireAccount}`;
    const existing = identityRequests.get(key);
    if (existing) return existing;
    const task = (async () => {
      const client = learnerClient(identity.profile_id);
      const { data, error } = await client.session();
      if (error) throw error;
      if (!data.session) {
        if (identity.auth_user_id || requireAccount) throw { code:'learner_login_required' };
        return null;
      }
      await verifyLearnerIdentity(client, identity, bindLearner ?? (async () => { throw { code: 'unavailable' }; }));
      return client;
    })().finally(() => identityRequests.delete(key));
    identityRequests.set(key, task);
    return task;
  }
  return {
    learnerAuth,
    progress: createProgressServices({ mentor, learnerClient, snapshot: progressSnapshot ?? (async () => { throw { code: 'PGRST202' }; }), failure: cloudFailure }),
    policy: {
      passwordError: p => {
        if (p.length < password.min) return credentialMessages.length;
        if (p.length > password.max) return credentialMessages.tooLong;
      },
      workspaceNameError: n => {
        if (n.length > 100) {
          return 'Use 100 characters or fewer.';
        } else {
          return undefined;
        }
      },
      workspaceCodeError: c => {
        if (/^(BAYA-[A-F0-9]{12}|ENROLL-[A-F0-9]{32})$/.test(c)) {
          return undefined;
        } else {
          return 'Enter the full workspace code from your mentor.';
        }
      },
    },
    auth: {
      session: () => attempt(async () => {
        const existing = await mentor.session();
        if (existing.error) throw existing.error;
        if (!existing.data.session) return null;
        const assurance = await mentor.assurance();
        if (assurance.error) throw assurance.error;
        if (!assurance.data?.currentAuthenticationMethods.some(method => (typeof method === 'string' ? method : method.method) === 'otp')) throw { code: '42501' };
        const { data, error } = await mentor.user();
        if (error) throw error;
        if (!data.user || data.user.is_anonymous || !data.user.email_confirmed_at) throw { code: '42501' };
        const profile = await mentor.mentorProfile(data.user.id);
        if (profile.error) throw profile.error;
        if (!profile.data) throw { code: 'mentor_profile_missing' };
        const own = await mentor.mentorDetails(profile.data.profile_id);
        if (own.error) throw own.error;
        if (!own.data) throw { code: 'mentor_profile_missing' };
        return {
          authUserId: data.user.id, profileId: field(object(profile.data), 'profile_id'),
          mentorProfileId: field(object(own.data), 'mentor_profile_id'),
          displayName: profile.data.display_name, email: data.user.email,
        };
      }),
      login: (email, password) => attempt(async () => {
        const client = recoveryClient();
        let error;
        try { ({ error } = await client.passwordLogin(email, password)); }
        finally { await client.signOut(); }
        if (error?.code === 'email_not_confirmed') {
          const resent = await mentor.resendSignup(email);
          if (resent.error) throw resent.error;
          return challenge(email);
        }
        if (error) throw error;
        const sent = await mentor.sendLoginCode(email);
        if (sent.error) throw sent.error;
        return challenge(email, 'login');
      }),
      register: (name, email, password) => attempt(async () => {
        const { data, error } = await mentor.registerMentor(name, email, password);
        if (error) throw error;
        if (data.session) {
          await mentor.signOut();
          const sent = await mentor.sendLoginCode(email);
          if (sent.error) throw sent.error;
          return challenge(email, 'login');
        }
        if (data.user?.identities?.length === 0) throw { code: 'user_already_exists' };
        return challenge(email);
      }),
      verify: (id, code) => attempt(async () => {
        const pending = challenges.get(id);
        if (!pending) throw { code: 'otp_expired' };
        const { email } = pending;
        const { error } = await mentor.verifyCode(email, code, 'email');
        if (error) throw error;
        challenges.delete(id);
        return { kind: 'authenticated' as const };
      }),
      resend: id => attempt(async () => {
        const pending = challenges.get(id);
        if (!pending) throw { code: 'otp_expired' };
        const { email, type } = pending;
        const { error } = type === 'login'
          ? await mentor.sendLoginCode(email)
          : await mentor.resendSignup(email);
        if (error) throw error;
        return { id, email };
      }),
      resetPassword: email => attempt(async () => {
        const { error } = await mentor.requestReset(email);
        if (error) throw error;
      }),
      completePasswordReset: (email, code, password) => attempt(async () => {
        const client = recoveryClient();
        try {
          const verified = await client.verifyCode(email, code, 'recovery');
          if (verified.error) throw verified.error;
          const updated = await client.updatePassword(password);
          if (updated.error) throw updated.error;
        } finally { await client.signOut(); }
      }),
      signOut: () => attempt(async () => {
        const { error } = await mentor.signOut();
        if (error) throw error;
      }),
    },
    workspaces: workspaceService(mentor, learner, attempt, lobbyCache),
  };
}
