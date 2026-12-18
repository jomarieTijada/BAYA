import type { SupabaseClient } from '@supabase/supabase-js';
import type { LocalCloudIdentity } from './learnerEmailAuth';

/** Verify server Auth and role before binding; a local UUID is never authorization. */
export async function verifyLearnerIdentity(client: SupabaseClient, local: LocalCloudIdentity,
  bind: (localId: string, userId: string) => Promise<void>) {
  const { data, error } = await client.auth.getUser();
  if (error) throw error;
  const user = data.user;
  if (!user || (!user.is_anonymous && !user.email_confirmed_at)) throw { code: 'learner_login_required' };
  if (local.auth_user_id && local.auth_user_id !== user.id) throw { code: 'account_mismatch' };
  if (user.is_anonymous || user.app_metadata?.baya_password) {
    const status = await client.rpc('learner_recovery_status');
    if (status.error && status.error.code !== 'PGRST202') throw status.error;
    if (status.data?.profile_id) {
      await bind(local.profile_id, user.id);
      return { email: !user.is_anonymous && user.email && !user.email.endsWith('@learners.baya.invalid') ? user.email : '', profileId: String(status.data.profile_id), publicId: status.data.public_id || undefined, ...(user.app_metadata?.baya_password ? {passwordEnabled:true} : {}) };
    }
  }
  const profile = await client.from('profiles').select('profile_id,role').eq('auth_user_id', user.id).single();
  if (profile.error) throw profile.error;
  if (profile.data.role !== 'learner') throw { code: 'account_mismatch' };
  await bind(local.profile_id, user.id);
  return { email: (user.is_anonymous ? '' : user.email) ?? '', profileId: profile.data.profile_id as string };
}
