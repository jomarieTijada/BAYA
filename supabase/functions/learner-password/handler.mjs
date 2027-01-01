import policy from '../_shared/accountPolicy.json' with { type: 'json' };

// Passwords live only for this request. Supabase Auth verifies and hashes them.
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store', 'Content-Type': 'application/json',
};
export function passwordHandler({url, publicKey, secretKey}) {
  const reply = (body,status=200) => new Response(JSON.stringify(body),{status,headers});
  async function api(path, method, body, key, token=key) {
    const response = await fetch(url+path,{method,headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:body===undefined?undefined:JSON.stringify(body)});
    return response.ok ? response.json() : null;
  }
  const verify = (email,password) => api('/auth/v1/token?grant_type=password','POST',{email,password},publicKey);
  return async request => {
    if(request.method==='OPTIONS') return new Response(null,{headers});
    const denied=()=>reply({error:'invalid_credentials'},400);
    if(request.method!=='POST') return reply({},405);
    try {
      const {action,code,password,currentPassword,proof,username}=await request.json();
      if(!['setup','login','reset'].includes(action) || typeof password!=='string' || password.length>128 ||
        (action!=='login' && (password.length < Math.max(8, policy.password.min) || password.length > policy.password.max))) return denied();
      const validUsername=value=>typeof value==='string' && /^[a-z][a-z0-9_]{2,23}$/i.test(value.trim());
      if(username!==undefined && (action!=='setup' || !validUsername(username) ||
        username.trim().length < policy.username.min || username.trim().length > policy.username.max)) return denied();
      if(action!=='setup' && (typeof code!=='string' || !(/^BAYA-[A-F0-9]{12}$/i.test(code.trim()) || (action==='login' && validUsername(code))))) return denied();
      let actor=null;
      if(action==='setup'){
        const authorization=request.headers.get('Authorization') || '';
        if(!authorization.startsWith('Bearer ')) return denied();
        const user=await api('/auth/v1/user','GET',undefined,publicKey,authorization.slice(7));
        if(!user?.id) return denied();
        actor=user.id;
      }
      const resolve=()=>api('/rest/v1/rpc/learner_password_lookup','POST',{
        p_username:username?.trim().toLowerCase() ?? null,p_actor:actor,p_code:action==='setup'?'':code.trim().toUpperCase(),p_action:action,
        p_proof:action==='reset' && typeof proof==='string'?proof:null,
      },secretKey);
      let target=await resolve();
      for(let attempt=0;target?.busy && attempt<3;attempt++){
        await new Promise(done=>setTimeout(done,350*(attempt+1)));
        target=await resolve();
      }
      if(target?.busy) return reply({error:'retry_setup'},503);
      if(target?.taken) return reply({error:'username_taken'},409);
      if(target?.limited) return reply({error:'rate_limited'},429);
      if(!target?.id) return denied();
      const email=target.email || (target.id+'@learners.baya.invalid');
      if(action!=='login'){
        // A retry with the same password is harmless. Changing an established
        // password requires the current password or a consumed private card.
        if(action==='setup' && (target.enabled || target.has_password)){
          const already=await verify(email,password);
          if(already?.user?.id===target.id && target.enabled) return reply({code:target.code});
          if(already?.user?.id!==target.id && (typeof currentPassword!=='string' || (await verify(email,currentPassword))?.user?.id!==target.id)) return denied();
        }
        const update={password,app_metadata:{baya_password:true}};
        if(!target.email) Object.assign(update,{email,email_confirm:true});
        const user=await api('/auth/v1/admin/users/'+target.id,'PUT',update,secretKey);
        if(user?.id!==target.id) return denied();
        return reply({code:target.code});
      }
      const signed=await verify(email,password);
      if(signed?.user?.id!==target.id) return denied();
      return reply({code:target.code,access_token:signed.access_token,refresh_token:signed.refresh_token});
    } catch {return reply({error:'unavailable'},503);}
  };
}

