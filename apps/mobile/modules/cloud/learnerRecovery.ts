import { enableAttemptBackup, restoreSavedAttempts, registerSpendingInstallation, uploadSavedAttempts } from './attemptBackup';
import { getReadyDatabase } from '../../database/lifecycle';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import type { LocalCloudIdentity } from './learnerEmailAuth';
import { cloudFailure } from './supabaseAdapter';
import type { CloudServices } from './services';

type Options = {
  active(): Promise<LocalCloudIdentity | null>;
  client(id:string): SupabaseClient;
  temporary(): SupabaseClient;
  stage(id:string,userId:string,name:string): Promise<void>;
  activate(id:string,userId:string): Promise<void>;
  bind(id:string,userId:string): Promise<void>;
};

export function recoveryActions(options:Options): Pick<NonNullable<CloudServices['learnerAuth']>,'setPassword'|'loginPassword'|'resetPassword'|'issueCard'|'recoverCard'|'backupStatus'|'syncBackup'|'startEmailRecovery'|'finishEmailRecovery'> {
  let recoveryClient:SupabaseClient | undefined;
  let emailChallenge:{email:string;client:SupabaseClient} | undefined;
  async function restore(session:Session, profile:{profile_id:string;display_name:string;public_id?:string}) {
    const db=await getReadyDatabase();
    const existing=await db.getFirstAsync<{profile_id:string}>("SELECT profile_id FROM profiles WHERE auth_user_id=? AND role='learner' LIMIT 1",[session.user.id]);
    const id=existing?.profile_id ?? profile.profile_id;
    const client=options.client(id);
    const saved=await client.auth.setSession({access_token:session.access_token,refresh_token:session.refresh_token});
    if(saved.error) throw saved.error;
    await options.stage(id,session.user.id,profile.display_name);
    if(profile.public_id){
      await enableAttemptBackup(id,profile.profile_id);
      await restoreSavedAttempts(client,id,profile.profile_id);
    }
    {
      const old=await client.rpc('legacy_learner_completions');
      if(old.error) throw old.error;
      const db=await getReadyDatabase();
      if(!db.withTransactionAsync) throw new Error('Recovery requires transactions.');
      await db.withTransactionAsync(async tx=>{
        for(const row of old.data) await tx.runAsync(`INSERT INTO activity_attempts(attempt_id,learner_profile_id,activity_id,result_status,attempted_at)
          SELECT ?,?,activity_id,'completed',? FROM activities WHERE activity_id=? AND NOT EXISTS(SELECT 1 FROM activity_attempts WHERE learner_profile_id=? AND activity_id=? AND result_status='completed')
          ON CONFLICT(attempt_id) DO NOTHING`,[row.attempt_id,id,row.attempted_at,row.topic,id,row.topic]);
      });
    }
    await options.activate(id,session.user.id);
    return id;
  }
  async function currentOwner() {
        const local = await options.active();
        if (!local) throw {code:'learner_required'};
        const client = options.client(local.profile_id);
        const session = await client.auth.getSession();
        if (session.error) throw session.error;
        if (!session.data.session) {
          if (local.auth_user_id) throw {code:'learner_login_required'};
          const signed = await client.auth.signInAnonymously({options:{data:{new_learner_id:local.profile_id,display_name:local.display_name}}});
          if (signed.error) throw signed.error;
        }
        const {data,error} = await client.auth.getUser();
        if (error) throw error;
        if (!data.user || (local.auth_user_id && local.auth_user_id !== data.user.id)) throw {code:'account_mismatch'};
        const status = await client.rpc('learner_recovery_status');
        if (status.error) throw status.error;
        if (!status.data?.profile_id) throw {code:'account_mismatch'};
        await options.bind(local.profile_id,data.user.id);
    return {local,client,status};
  }
  async function passwordRequest(client:SupabaseClient,body:Record<string,string|undefined>) {
    const {data,error}=await client.functions.invoke('learner-password',{body});
    if(error){
      const status=error.context?.status;
      if(status===409) throw {code:'user_already_exists'};
      if(status===400) throw {code:'invalid_credentials'};
      if(status===429) throw {status};
      throw error;
    }
    return data;
  }
  return {
    async setPassword(password,currentPassword,username){
      try {
        const {local,client,status}=await currentOwner();
        const result=await passwordRequest(client,{action:'setup',password,currentPassword,username});
        const tokens=await passwordRequest(options.temporary(),{action:'login',code:result.code,password});
        const signed=await client.auth.setSession(tokens);
        if(signed.error || !signed.data.session) throw {code:'invalid_credentials'};
        const verified=await client.rpc('learner_recovery_status');
        if(verified.error || verified.data?.profile_id!==status.data.profile_id) throw {code:'account_mismatch'};
        if(local.auth_user_id && local.auth_user_id!==signed.data.session.user.id)
          await options.stage(local.profile_id,signed.data.session.user.id,verified.data.display_name);
        await enableAttemptBackup(local.profile_id,status.data.profile_id);
        await registerSpendingInstallation(client,local.profile_id);
        return {ok:true,data:result.code};
      } catch(error){return cloudFailure(error)}
    },
    async loginPassword(code,password){
      try {
        const client=options.temporary();
        const tokens=await passwordRequest(client,{action:'login',code,password});
        const signed=await client.auth.setSession(tokens);
        if(signed.error || !signed.data.session) throw {code:'invalid_credentials'};
        const profile=await client.rpc('learner_recovery_status');
        if(profile.error || !profile.data?.public_id || profile.data.public_id!==(tokens.code ?? code.trim().toUpperCase())) throw {code:'account_mismatch'};
        return {ok:true,data:await restore(signed.data.session,profile.data)};
      } catch(error){return cloudFailure(error)}
    },
    async resetPassword(code,password,proof){
      try{
        await passwordRequest(options.temporary(),{action:'reset',code,password,proof});
        return {ok:true,data:undefined};
      } catch(error){return cloudFailure(error)}
    },
    async startEmailRecovery(email) {
      try {
        const address=email.trim().toLowerCase();
        const client=options.temporary();
        const r=await client.auth.signInWithOtp({email:address,options:{shouldCreateUser:false}});
        if(r.error) throw r.error;
        emailChallenge={email:address,client};
        return {ok:true,data:undefined};
      } catch(error){return cloudFailure(error)}
    },
    async finishEmailRecovery(email,otp){
      try{
        if(!emailChallenge || emailChallenge.email!==email.trim().toLowerCase()) throw {code:'otp_expired'};
        const {client}=emailChallenge;
        const signed=await client.auth.verifyOtp({email:emailChallenge.email,token:otp.trim(),type:'email'});
        if(signed.error) throw signed.error;
        if(!signed.data.session) throw {code:'unauthorized'};
        const profile=await client.rpc('learner_recovery_status');
        if(profile.error) throw profile.error;
        if(!profile.data?.profile_id) throw {code:'account_mismatch'};
        const id=await restore(signed.data.session,profile.data);
        emailChallenge=undefined;
        return {ok:true,data:id};
      }catch(error){return cloudFailure(error)}
    },
    async backupStatus() {
      try {
        const profile = await options.active();
        const db=await getReadyDatabase();
        const read=async (key:string) => (await db.getFirstAsync<{state_value:string}>('SELECT state_value FROM local_app_state WHERE state_key=?',[key+profile?.profile_id]))?.state_value;
        return {ok:true,data:{enabled:!!(await read('backup.owner.')),last:(await read('backup.last.')) ?? null}};
      } catch (error) {return cloudFailure(error);}
    },
    async syncBackup() {
      try {
        const profile=await options.active();
        if(!profile?.auth_user_id) throw {code:'learner_login_required'};
        await uploadSavedAttempts(options.client(profile.profile_id),profile.profile_id);
        return {ok:true,data:undefined};
      } catch(error) {return cloudFailure(error);}
    },
    async issueCard() {
      try {
        const {local,client,status}=await currentOwner();
        const card = await client.rpc('issue_learner_recovery_card');
        if (card.error) throw card.error;
        await enableAttemptBackup(local.profile_id,status.data.profile_id);
        await registerSpendingInstallation(client,local.profile_id);
        return {ok:true,data:card.data};
      } catch (error) {return cloudFailure(error);}
    },
    async recoverCard(publicId,secret) {
      try {
        const client = recoveryClient ??= options.temporary();
        const existing = await client.auth.getSession();
        if (existing.error) throw existing.error;
        const signed = existing.data.session ? existing : await client.auth.signInAnonymously();
        if (signed.error) throw signed.error;
        const session = signed.data.session;
        if (!session) throw {code:'unauthorized'};
        const recovered = await client.rpc('recover_learner_card',{p_public_id:publicId.trim(),p_secret:secret.trim()});
        if (recovered.error) throw recovered.error;
        if (!recovered.data?.profile_id) throw {code:'invalid_credentials'};
        const profile_id=await restore(session,recovered.data);
        recoveryClient=undefined;
        return {ok:true,data:profile_id};
      } catch (error) {return cloudFailure(error);}
    },
  };
}
