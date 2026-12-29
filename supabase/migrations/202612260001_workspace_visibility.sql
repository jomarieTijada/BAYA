begin;

alter table public.workspaces add column visibility text not null default 'private'
  check (visibility in ('private','public'));
create index discoverable_workspaces on public.workspaces (lower(workspace_name), workspace_id)
  where visibility='public' and status='active';
create index learner_workspace_history on public.workspace_join_requests
  (learner_profile_id, workspace_id, requested_at desc);

-- Legacy calls still default to private on creation and leave visibility alone on edits.
-- Delegate validation, ownership, ID generation and capacity locking to the existing RPCs.
create function public.create_workspace(p_name text, p_capacity integer, p_visibility text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare receipt jsonb;
begin
  receipt := public.create_workspace(p_name,p_capacity);
  update public.workspaces set visibility=p_visibility
    where workspace_id=(receipt->>'workspace_id')::uuid and mentor_profile_id=baya_private.own_mentor();
  if not found then raise exception 'unauthorized' using errcode='42501'; end if;
  return receipt || jsonb_build_object('visibility',p_visibility);
end $$;

create function public.update_workspace(p_workspace_id uuid, p_name text, p_status text,
  p_capacity integer, p_visibility text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare receipt jsonb;
begin
  if p_capacity is null then
    receipt := public.update_workspace(p_workspace_id,p_name,p_status);
  else
    receipt := public.update_workspace(p_workspace_id,p_name,p_status,p_capacity);
  end if;
  update public.workspaces set visibility=p_visibility
    where workspace_id=p_workspace_id and mentor_profile_id=baya_private.own_mentor();
  if not found then raise exception 'unauthorized' using errcode='42501'; end if;
  return receipt || jsonb_build_object('visibility',p_visibility);
end $$;

-- Keep authorized_workspaces limited to owners and active members. Never publish
-- the invitation code, owner ID, roster, capacity, progress or request history.
create function public.discover_workspaces() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare p uuid := baya_private.own_profile();
begin
  if not exists(select 1 from public.profiles where profile_id=p and role='learner')
    then raise exception 'unauthorized' using errcode='42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
    'workspace_id', w.workspace_id, 'workspace_name', w.workspace_name,
    'visibility', w.visibility, 'membership', case
      when m.is_active then 'joined'
      when r.status in ('pending','rejected') then r.status
      when m.is_active=false then 'inactive'
      else 'none' end
    ) order by lower(w.workspace_name),w.workspace_id),'[]'::jsonb)
    from public.workspaces w
    left join public.workspace_memberships m on m.workspace_id=w.workspace_id and m.learner_profile_id=p
    left join lateral (
      select status from public.workspace_join_requests
      where workspace_id=w.workspace_id and learner_profile_id=p
      order by requested_at desc, request_id desc limit 1
    ) r on true
    where w.visibility='public' and w.status='active');
end $$;

create function public.request_public_workspace(p_workspace_id uuid, p_operation uuid)
returns text language plpgsql security definer set search_path='' as $$
declare code text; receipt jsonb;
begin
  -- Match submit_workspace_request lock order and hold visibility through submission.
  perform 1 from public.profiles where profile_id=baya_private.own_profile() and role='learner' for update;
  if not found then raise exception 'unauthorized' using errcode='42501'; end if;
  select workspace_code into code from public.workspaces
    where workspace_id=p_workspace_id and visibility='public' and status='active' for share;
  if not found then raise exception 'not_discoverable' using errcode='P0002'; end if;
  receipt := public.submit_workspace_request(code,p_operation);
  return receipt->>'kind';
end $$;

revoke all on function public.create_workspace(text,integer,text),
  public.update_workspace(uuid,text,text,integer,text), public.discover_workspaces(),
  public.request_public_workspace(uuid,uuid) from public, anon;
grant execute on function public.create_workspace(text,integer,text),
  public.update_workspace(uuid,text,text,integer,text), public.discover_workspaces(),
  public.request_public_workspace(uuid,uuid) to authenticated;
commit;
