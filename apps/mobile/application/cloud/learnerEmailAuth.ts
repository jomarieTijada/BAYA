import { verifyLearnerIdentity } from './learnerIdentity';
import type { CloudGateway } from '../../data/cloud/gateway';
import type { CloudServices, FailureCode, LearnerCloudSession, Result } from './contracts';
export type LocalCloudIdentity = { profile_id: string; display_name: string; auth_user_id?: string | null };
export function createLearnerEmailAuth({ clientFor, activeLearner, bind, failure }: {
  clientFor: (id: string) => CloudGateway;
  activeLearner: () => Promise<LocalCloudIdentity | null>;
  bind: (localId: string, userId: string) => Promise<void>;
  failure: (e: unknown) => { ok: false; code: FailureCode };
}): NonNullable<CloudServices['learnerAuth']> {
  const challenges = new Map<string, { localId: string; email: string; type: 'email' | 'email_change' }>();
  let sequence = 0;
  async function run<T>(fn: () => Promise<T>): Promise<Result<T>> { try { return { ok: true, data: await fn() }; } catch (e) { return failure(e); } }
  async function identity() { const local = await activeLearner(); if (!local) throw { code: 'learner_required' }; return local; }
  async function checked(client: CloudGateway, local: LocalCloudIdentity): Promise<LearnerCloudSession> {
    return verifyLearnerIdentity(client, local, bind);
  }
  return {
    session: () => run(async () => {
      const local = await activeLearner(); if (!local) return null;
      const client = clientFor(local.profile_id); const session = await client.session();
      if (session.error) throw session.error;
      if (!session.data.session) return null;
      return checked(client,local);
    }),
    request: email => run(async () => {
      const local = await identity(); const normalized = email.trim().toLowerCase();
      const client = clientFor(local.profile_id);
      const session = await client.session();
      if (session.error) throw session.error;
      const linking = session.data.session?.user?.is_anonymous;
      const { error } = linking
        ? await client.updateEmail(normalized)
        : await client.sendLearnerCode(normalized, local.display_name);
      if (error) throw error;
      const id = `learner-${++sequence}`; challenges.set(id,{localId:local.profile_id,email:normalized,type:linking ? 'email_change' : 'email'}); return {id,email:normalized};
    }),
    verify: (id,code) => run(async () => {
      const local = await identity(); const challenge = challenges.get(id);
      if (!challenge || challenge.localId !== local.profile_id) throw {code:'otp_expired'};
      const client = clientFor(local.profile_id);
      const verified = await client.verifyCode(challenge.email, code.trim(), challenge.type);
      if (verified.error) throw verified.error;
      try { const result = await checked(client,local); challenges.delete(id); return result; }
      catch (error) { await client.signOut(); throw error; }
    }),
    signOut: () => run(async () => { const local = await identity(); const {error} = await clientFor(local.profile_id).signOut(); if(error) throw error; }),
  };
}
