begin;
-- Reuse the existing permanent public ID and backup owner.
alter table baya_private.learner_recovery add column last_password_reset timestamptz, add column enrolling_until timestamptz;
create table baya_private.login_windows (
  bucket integer primary key, started_at timestamptz not null, attempts integer not null
);
revoke all on baya_private.login_windows from public,anon,authenticated;

-- Only the trusted Auth adapter may resolve a login identifier.
create function public.learner_password_target(p_actor uuid,p_code text,p_action text,p_proof text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid; card text; target uuid; email_address text; enabled boolean; has_password boolean;
  counter integer; candidate text;
begin
  if p_action not in ('login','setup','reset') then return null; end if;
  insert into baya_private.login_windows values (
    (hashtext(coalesce(p_actor::text,upper(btrim(p_code)),'')) & 65535),now(),1)
  on conflict(bucket) do update set
    attempts=case when login_windows.started_at<now()-interval '10 minutes' then 1 else login_windows.attempts+1 end,
    started_at=case when login_windows.started_at<now()-interval '10 minutes' then now() else login_windows.started_at end
  returning attempts into counter;
  if counter>20 then return jsonb_build_object('limited',true); end if;
  if p_action='setup' then
    select coalesce(d.profile_id,p.profile_id) into owner_id from public.profiles p
    left join baya_private.recovered_devices d on d.auth_id=p.auth_user_id
    where p.auth_user_id=p_actor and p.role='learner';
    if owner_id is null then return null; end if;
    perform 1 from public.profiles where profile_id=owner_id for update;
    select public_id into card from baya_private.learner_recovery where profile_id=owner_id;
    while card is null loop
      candidate:='BAYA-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
      insert into baya_private.learner_recovery(profile_id,public_id,verifier)
      values(owner_id,candidate,sha256(convert_to(gen_random_uuid()::text,'UTF8')))
      on conflict do nothing;
      select public_id into card from baya_private.learner_recovery where profile_id=owner_id;
    end loop;
  else
    select profile_id,public_id into owner_id,card from baya_private.learner_recovery where public_id=upper(btrim(p_code));
  end if;
  select u.id,u.email,coalesce(u.raw_app_meta_data->>'baya_password'='true',false)
  ,coalesce(u.encrypted_password,'')<>'' into target,email_address,enabled,has_password from public.profiles p join auth.users u on u.id=p.auth_user_id
  where p.profile_id=owner_id and p.role='learner';
  if target is null or (p_action='login' and not enabled) then return null; end if;
  if p_action='setup' and not enabled then
    update baya_private.learner_recovery set enrolling_until=clock_timestamp()+interval '12 seconds'
    where profile_id=owner_id and (enrolling_until is null or enrolling_until<clock_timestamp());
    if not found then return jsonb_build_object('busy',true); end if;
  end if;
  if p_action='reset' then
    update baya_private.learner_recovery set verifier=sha256(convert_to(gen_random_uuid()::text,'UTF8')),last_password_reset=now()
    where profile_id=owner_id and length(p_proof)=64 and verifier=sha256(convert_to(p_proof,'UTF8'));
    if not found then return null; end if;
  end if;
  return jsonb_build_object('id',target,'code',card,'email',email_address,'enabled',enabled,'has_password',has_password);
end $$;
revoke all on function public.learner_password_target(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.learner_password_target(uuid,text,text,text) to service_role;

create or replace function baya_private.require_verified_workspace_learner() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.learner_profile_id is distinct from baya_private.own_profile() or not exists(
    select 1 from public.profiles p join auth.users u on u.id=p.auth_user_id where p.profile_id=new.learner_profile_id
    and p.role='learner' and (u.email_confirmed_at is not null or u.raw_app_meta_data->>'baya_password'='true'
    or exists(select 1 from baya_private.learner_recovery r where r.profile_id=p.profile_id
      and r.verifier is not null and r.card_issued))) then raise exception 'learner_login_required'; end if;
  return new;
end $$;
-- Legacy card holders keep their existing recovery method.
alter table baya_private.learner_recovery add column card_issued boolean not null default true;
alter table baya_private.learner_recovery alter column card_issued set default false;
create or replace function public.issue_learner_recovery_card() returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid := baya_private.own_profile();
  secret text := replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','');
  card_id text;
begin
  if not exists(select 1 from public.profiles where profile_id=owner_id and role='learner') then
    raise exception 'unauthorized' using errcode='42501';
  end if;
  insert into baya_private.learner_recovery(profile_id,verifier,card_issued)
    values(owner_id,sha256(convert_to(secret,'UTF8')),true)
    on conflict(profile_id) do update set verifier=excluded.verifier returning public_id into card_id;
  return jsonb_build_object('public_id',card_id,'secret',secret);
end $$;

-- One guardian-designated classroom may assist this learner. Membership alone grants nothing.
create function baya_private.mark_card_issued() returns trigger language plpgsql set search_path='' as $$
begin new.card_issued:=true; return new; end $$;
create trigger issued_card before update of verifier on baya_private.learner_recovery
for each row execute function baya_private.mark_card_issued();

create function baya_private.comparable_name(s text) returns text language sql immutable strict set search_path='' as $$
 select regexp_replace(lower(normalize(btrim(s),NFKC)),'[[:space:][:punct:]]+','','g')
$$;
create or replace function baya_private.similar_learner_names(a text,b text) returns boolean
language sql immutable strict set search_path='' as $$
  with names as (select baya_private.comparable_name(a) x,baya_private.comparable_name(b) y)
  select x<>'' and (x=y or (least(length(x),length(y))>=7 and left(x,3)=left(y,3)
    and abs(length(x)-length(y))<=1 and exists(
      select 1 from generate_series(4,greatest(length(x),length(y))) pos
      where case when length(x)=length(y) then overlay(x placing '' from pos for 1)=overlay(y placing '' from pos for 1)
        when length(x)>length(y) then overlay(x placing '' from pos for 1)=y
        else overlay(y placing '' from pos for 1)=x end))) from names
$$;
create or replace function public.list_workspace_join_requests(p_workspace_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not baya_private.owns_workspace(p_workspace_id) then raise exception 'unauthorized' using errcode='42501'; end if;
 return (select coalesce(jsonb_agg(baya_private.join_request_json(r)||jsonb_build_object(
   'learner_code',rc.public_id,'similar',coalesce((
     select jsonb_agg(jsonb_build_object('name',other.display_name,'code',oc.public_id)) from public.profiles other
     left join baya_private.learner_recovery oc on oc.profile_id=other.profile_id
     where other.profile_id<>r.learner_profile_id and baya_private.similar_learner_names(other.display_name,p.display_name)
     and (exists(select 1 from public.workspace_memberships m where m.workspace_id=r.workspace_id and m.learner_profile_id=other.profile_id and m.is_active)
       or exists(select 1 from public.workspace_join_requests j where j.workspace_id=r.workspace_id and j.learner_profile_id=other.profile_id and j.status='pending'))
   ),'[]'::jsonb)) order by r.requested_at,r.request_id),'[]'::jsonb)
   from public.workspace_join_requests r join public.profiles p on p.profile_id=r.learner_profile_id
   left join baya_private.learner_recovery rc on rc.profile_id=p.profile_id
   where r.workspace_id=p_workspace_id and r.status='pending');
end $$;
commit;
