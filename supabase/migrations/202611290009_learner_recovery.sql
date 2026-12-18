begin;

-- Existing cloud profile IDs and their membership/history foreign keys stay stable.
create table baya_private.learner_recovery (
  profile_id uuid primary key references public.profiles on delete restrict,
  public_id text not null unique default ('BAYA-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12))),
  verifier bytea not null,
  attempt_window timestamptz,
  attempt_count integer not null default 0
);
create table baya_private.recovered_devices (
  auth_id uuid primary key references auth.users on delete cascade,
  profile_id uuid not null references baya_private.learner_recovery on delete restrict
);
create table baya_private.recovery_attempt_windows (
  auth_id uuid primary key references auth.users on delete cascade,
  started_at timestamptz not null,
  attempts integer not null
);
revoke all on baya_private.learner_recovery,baya_private.recovered_devices,baya_private.recovery_attempt_windows from public, anon, authenticated;

-- An offline UUID may be reserved exactly once. A collision aborts signup.
create or replace function baya_private.create_auth_profile() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  learner boolean := coalesce(new.is_anonymous,false) or coalesce(new.raw_user_meta_data->>'account_type'='learner',false);
  p uuid := gen_random_uuid();
begin
  if new.is_anonymous and new.raw_user_meta_data ? 'new_learner_id' then
    p := (new.raw_user_meta_data->>'new_learner_id')::uuid;
  end if;
  insert into public.profiles(profile_id,auth_user_id,display_name,role)
    values(p,new.id,left(coalesce(nullif(btrim(new.raw_user_meta_data->>'display_name'),''),case when learner then 'Learner' else 'Mentor' end),100),
      case when learner then 'learner' else 'mentor' end);
  if not learner then insert into public.mentor_profiles(profile_id) values(p); end if;
  return new;
end $$;

create or replace function baya_private.own_profile() returns uuid
language sql stable security definer set search_path='' as $$
  select coalesce(d.profile_id,p.profile_id) from public.profiles p
  join auth.users u on u.id=p.auth_user_id
  left join baya_private.recovered_devices d on d.auth_id=u.id and p.role='learner'
  where u.id=auth.uid() and (u.email_confirmed_at is not null or u.is_anonymous)
$$;

create function public.learner_recovery_status() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('profile_id',p.profile_id,'public_id',r.public_id,'display_name',p.display_name)
  from public.profiles p left join baya_private.learner_recovery r using(profile_id)
  where p.profile_id=baya_private.own_profile() and p.role='learner'
$$;

create function public.issue_learner_recovery_card() returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid := baya_private.own_profile();
  secret text := replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','');
  card_id text;
begin
  if not exists(select 1 from public.profiles where profile_id=owner_id and role='learner') then
    raise exception 'unauthorized' using errcode='42501';
  end if;
  insert into baya_private.learner_recovery(profile_id,verifier)
    values(owner_id,sha256(convert_to(secret,'UTF8')))
    on conflict(profile_id) do update set verifier=excluded.verifier returning public_id into card_id;
  return jsonb_build_object('public_id',card_id,'secret',secret);
end $$;

-- One guardian-designated classroom may assist this learner. Membership alone grants nothing.
create table baya_private.recovery_helpers (
  profile_id uuid primary key references baya_private.learner_recovery,
  workspace_id uuid not null references public.workspaces,
  membership_id uuid not null references public.workspace_memberships
);
create table baya_private.temporary_recovery (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references baya_private.learner_recovery,
  workspace_id uuid not null references public.workspaces,
  issued_by uuid not null references public.mentor_profiles,
  verifier bytea not null,
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null default now()+interval '15 minutes',
  consumed_at timestamptz,
  revoked_at timestamptz
);
create function public.set_learner_recovery_helper(p_workspace uuid) returns void
language plpgsql security definer set search_path='' as $$
declare p uuid := baya_private.own_profile(); m uuid;
begin
  perform 1 from baya_private.learner_recovery where profile_id=p for update;
  if not found then raise exception 'unauthorized' using errcode='42501'; end if;
  if p_workspace is not null then
    select wm.membership_id into m from public.workspace_memberships wm join public.workspaces w using(workspace_id)
    where w.workspace_id=p_workspace and wm.learner_profile_id=p and wm.is_active and w.status='active';
    if m is null then raise exception 'unauthorized' using errcode='42501'; end if;
  end if;
  delete from baya_private.recovery_helpers where profile_id=p;
  update baya_private.temporary_recovery set revoked_at=now() where profile_id=p and consumed_at is null and revoked_at is null;
  if m is not null then insert into baya_private.recovery_helpers values(p,p_workspace,m); end if;
end $$;
create function public.mentor_recovery_code(p_workspace uuid,p_learner uuid,p_revoke boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare mentor uuid := baya_private.own_mentor(); card_id text; secret text;
begin
  select r.public_id into card_id from baya_private.recovery_helpers h join baya_private.learner_recovery r using(profile_id)
    join public.workspace_memberships m using(membership_id) join public.workspaces w on w.workspace_id=m.workspace_id
    where h.profile_id=p_learner and w.workspace_id=p_workspace and w.mentor_profile_id=mentor
      and w.status='active' and m.is_active for update of r;
  if card_id is null then raise exception 'unauthorized' using errcode='42501'; end if;
  update baya_private.temporary_recovery set revoked_at=now() where profile_id=p_learner and consumed_at is null and revoked_at is null;
  if p_revoke then return '{}'::jsonb; end if;
  secret := replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','');
  insert into baya_private.temporary_recovery(profile_id,workspace_id,issued_by,verifier)
    values(p_learner,p_workspace,mentor,sha256(convert_to(secret,'UTF8')));
  return jsonb_build_object('public_id',card_id,'secret',secret);
end $$;
create function baya_private.clear_recovery_helper() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  delete from baya_private.recovery_helpers where membership_id=new.membership_id;
  update baya_private.temporary_recovery set revoked_at=now() where profile_id=new.learner_profile_id
    and workspace_id=new.workspace_id and consumed_at is null and revoked_at is null;
  return new;
end $$;
create trigger clear_revoked_helper after update of is_active on public.workspace_memberships
for each row when (old.is_active and not new.is_active) execute function baya_private.clear_recovery_helper();

revoke all on function public.set_learner_recovery_helper(uuid),public.mentor_recovery_code(uuid,uuid,boolean) from public,anon;
grant execute on function public.set_learner_recovery_helper(uuid),public.mentor_recovery_code(uuid,uuid,boolean) to authenticated;
create function public.recover_learner_card(p_public_id text,p_secret text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  caller uuid := auth.uid();
  source_id uuid;
  target_id uuid;
  tries integer;
begin
  -- Only an unused anonymous learner session may become a recovered device.
  select p.profile_id into source_id from public.profiles p join auth.users u on u.id=p.auth_user_id
    where u.id=caller and u.is_anonymous and p.role='learner' for update of p;
  if source_id is null then raise exception 'unauthorized' using errcode='42501'; end if;
  insert into baya_private.recovery_attempt_windows values(caller,now(),1)
    on conflict(auth_id) do update set
      attempts=case when recovery_attempt_windows.started_at < now()-interval '15 minutes' then 1 else recovery_attempt_windows.attempts+1 end,
      started_at=case when recovery_attempt_windows.started_at < now()-interval '15 minutes' then now() else recovery_attempt_windows.started_at end
    returning attempts into tries;
  if tries > 8 or length(p_secret) <> 64 then return null; end if;
  -- Target throttling survives a caller creating a second anonymous session.
  update baya_private.learner_recovery set
    attempt_count=case when attempt_window is null or attempt_window < now()-interval '15 minutes' then 1 else attempt_count+1 end,
    attempt_window=case when attempt_window is null or attempt_window < now()-interval '15 minutes' then now() else attempt_window end
    where public_id=upper(btrim(p_public_id)) and (attempt_count<20 or attempt_window < now()-interval '15 minutes');
  if not found then return null; end if;
  select profile_id into target_id from baya_private.learner_recovery
    where public_id=upper(btrim(p_public_id)) and verifier=sha256(convert_to(p_secret,'UTF8')) for share;
  if target_id is null then
    update baya_private.temporary_recovery t set consumed_at=now()
    from baya_private.learner_recovery r,baya_private.recovery_helpers h,public.workspace_memberships m,public.workspaces w
    where r.public_id=upper(btrim(p_public_id)) and t.profile_id=r.profile_id and h.profile_id=r.profile_id
      and t.workspace_id=h.workspace_id and m.membership_id=h.membership_id and m.is_active
      and w.workspace_id=h.workspace_id and w.mentor_profile_id=t.issued_by and w.status='active'
      and t.verifier=sha256(convert_to(p_secret,'UTF8')) and t.expires_at>now()
      and t.consumed_at is null and t.revoked_at is null returning t.profile_id into target_id;
    if target_id is null then return null; end if;
  end if;
  if exists(select 1 from baya_private.recovered_devices where auth_id=caller and profile_id=target_id) then
    return public.learner_recovery_status();
  end if;
  if exists(select 1 from baya_private.recovered_devices where auth_id=caller)
    or exists(select 1 from baya_private.learner_recovery where profile_id=source_id)
    or exists(select 1 from public.workspace_join_requests where learner_profile_id=source_id)
    or exists(select 1 from public.workspace_memberships where learner_profile_id=source_id)
    then return null; end if;
  insert into baya_private.recovered_devices values(caller,target_id);
  return public.learner_recovery_status();
end $$;

create or replace function baya_private.require_verified_workspace_learner() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from public.profiles p join auth.users u on u.id=p.auth_user_id
    where p.profile_id=new.learner_profile_id and p.role='learner' and
    (u.email_confirmed_at is not null or exists(select 1 from baya_private.learner_recovery r where r.profile_id=p.profile_id)))
  then raise exception 'learner_login_required'; end if;
  return new;
end $$;
revoke all on function public.learner_recovery_status(),public.issue_learner_recovery_card(),public.recover_learner_card(text,text) from public,anon;
grant execute on function public.learner_recovery_status(),public.issue_learner_recovery_card(),public.recover_learner_card(text,text) to authenticated;
commit;
