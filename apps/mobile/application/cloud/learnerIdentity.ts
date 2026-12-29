import type { CloudGateway } from '../../data/cloud/gateway';
import type { LocalCloudIdentity } from './learnerEmailAuth';

/** Verify server Auth and role before binding; a local UUID is never authorization. */
export async function verifyLearnerIdentity(client: CloudGateway, local: LocalCloudIdentity,
  bind: (localId: string, userId: string) => Promise<void>) {
  const { data, error } = await client.user();
  if (error) throw error;
  const user = data.user;
  if (!user || (!user.is_anonymous && !user.email_confirmed_at)) throw { code: 'learner_login_required' };
  if (local.auth_user_id && local.auth_user_id !== user.id) throw { code: 'account_mismatch' };
  if (user.is_anonymous || user.app_metadata?.baya_password) {
    const status = await client.recoveryStatus();
    if (status.error && status.error.code !== 'PGRST202') throw status.error;
    if (status.data?.profile_id) {
      await bind(local.profile_id, user.id);
      return { email: !user.is_anonymous && user.email && !user.email.endsWith('@learners.baya.invalid') ? user.email : '', profileId: String(status.data.profile_id), publicId: status.data.public_id || undefined, ...(user.app_metadata?.baya_password ? {passwordEnabled:true} : {}) };
    }
  }
  const profile = await client.learnerProfile(user.id);
  if (profile.error) throw profile.error;
  if (profile.data.role !== 'learner') throw { code: 'account_mismatch' };
  await bind(local.profile_id, user.id);
  return { email: (user.is_anonymous ? '' : user.email) ?? '', profileId: profile.data.profile_id as string };
}
