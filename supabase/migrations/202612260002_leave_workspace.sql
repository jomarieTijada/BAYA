-- Keep the membership and learning records. A voluntary departure needs a
-- fresh approved request, unlike a mentor's reversible suspension.
begin;
alter table public.workspace_memberships
  add column left_at timestamptz,
  add constraint departed_membership_inactive check (left_at is null or not is_active);

create function public.leave_workspace(p_membership_id uuid, p_joined_at timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $$
declare p uuid := baya_private.own_profile(); m public.workspace_memberships;
begin
  perform 1 from public.profiles where profile_id=p and role='learner' for update;
  if not found then raise exception 'unauthorized' using errcode='42501'; end if;
  -- Bind a retry to one enrollment, even after rejoining the same workspace.
  select * into m from public.workspace_memberships
    where membership_id=p_membership_id and learner_profile_id=p and joined_at=p_joined_at for update;
  if not found then raise exception 'unauthorized' using errcode='42501'; end if;
  if m.left_at is null then
    if not m.is_active then raise exception 'inactive' using errcode='P0001'; end if;
    update public.workspace_memberships set is_active=false, left_at=clock_timestamp()
      where membership_id=m.membership_id returning * into m;
  end if;
  return jsonb_build_object('membership_id',m.membership_id,'workspace_id',m.workspace_id,
    'is_active',m.is_active,'left_at',m.left_at);
end $$;
revoke all on function public.leave_workspace(uuid,timestamptz) from public,anon;
grant execute on function public.leave_workspace(uuid,timestamptz) to authenticated;

create or replace function public.set_workspace_member_active(p_workspace_id uuid,p_profile_id uuid,p_active boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not baya_private.owns_workspace(p_workspace_id) then raise exception 'unauthorized' using errcode='42501'; end if;
 if p_active is null then raise exception 'invalid_membership' using errcode='22023'; end if;
 update public.workspace_memberships set is_active=p_active where workspace_id=p_workspace_id and learner_profile_id=p_profile_id and left_at is null;
 if not found then raise exception 'not_found' using errcode='P0002'; end if;
end $$;

create or replace function public.list_workspace_members(p_workspace_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not baya_private.owns_workspace(p_workspace_id) then raise exception 'unauthorized' using errcode='42501'; end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('profileId',p.profile_id,'displayName',p.display_name,'active',m.is_active) order by m.joined_at,m.membership_id),'[]'::jsonb)
 from public.workspace_memberships m join public.profiles p on p.profile_id=m.learner_profile_id where m.workspace_id=p_workspace_id and m.left_at is null);
end $$;

create or replace function public.list_my_memberships() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare p uuid := baya_private.own_profile(); result jsonb;
begin
 if p is null or not exists(select 1 from public.profiles where profile_id=p and role='learner') then raise exception 'unauthorized' using errcode='42501'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('workspace',to_jsonb(w),'membership',to_jsonb(m),'alreadyJoined',true) order by m.joined_at desc),'[]'::jsonb)
 into result from public.workspace_memberships m join public.workspaces w using(workspace_id) where m.learner_profile_id=p and m.left_at is null;
 return result;
end $$;

create or replace function public.list_my_join_requests() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare p uuid:=baya_private.own_profile();
begin
 if p is null or not exists(select 1 from public.profiles where profile_id=p and role='learner') then raise exception 'unauthorized' using errcode='42501'; end if;
 return (select coalesce(jsonb_agg(baya_private.join_request_json(r) order by r.requested_at desc),'[]'::jsonb) from public.workspace_join_requests r where r.learner_profile_id=p
   and not exists (select 1 from public.workspace_memberships m
     where m.learner_profile_id=p and m.workspace_id=r.workspace_id and r.requested_at <= m.left_at));
end $$;

-- The existing approval path owns reactivation. Rotate joined_at on re-entry
-- so a delayed leave from the previous enrollment can never remove the new one.
create or replace function public.review_workspace_join_request(p_request_id uuid,p_decision text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r public.workspace_join_requests; w public.workspaces; m public.workspace_memberships; reviewer uuid:=baya_private.own_mentor();
begin
 if reviewer is null then raise exception 'unauthorized' using errcode='42501'; end if;
 if p_decision is null or p_decision not in ('approved','rejected') then raise exception 'invalid_decision' using errcode='22023'; end if;
 -- Check ownership before locking or exposing the request.
 select w0.* into w from public.workspaces w0 join public.workspace_join_requests r0 using(workspace_id)
 where r0.request_id=p_request_id and w0.mentor_profile_id=reviewer for update of w0;
 if not found then raise exception 'unauthorized' using errcode='42501'; end if;
 select * into r from public.workspace_join_requests where request_id=p_request_id for update;
 if r.status<> 'pending' and r.status<>p_decision then raise exception 'already_processed' using errcode='40001'; end if;
 if r.status='pending' then
  if p_decision='approved' then
   if w.status<>'active' then raise exception 'inactive' using errcode='P0001'; end if;
   if not exists(select 1 from public.profiles where profile_id=r.learner_profile_id and role='learner') then raise exception 'unauthorized' using errcode='42501'; end if;
   insert into public.workspace_memberships as current_member(workspace_id,learner_profile_id) values(r.workspace_id,r.learner_profile_id)
   on conflict(learner_profile_id,workspace_id) do update set is_active=true, left_at=null,
     joined_at=case when current_member.left_at is null then current_member.joined_at else clock_timestamp() end;
  end if;
  update public.workspace_join_requests set status=p_decision,reviewed_at=now(),reviewed_by=reviewer where request_id=r.request_id returning * into r;
 end if;
 select * into m from public.workspace_memberships where workspace_id=r.workspace_id and learner_profile_id=r.learner_profile_id;
 return jsonb_build_object('request',baya_private.join_request_json(r),'membership',case when m.membership_id is null then null else to_jsonb(m) end);
end $$;
commit;
