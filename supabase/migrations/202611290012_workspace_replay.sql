begin;
create table baya_private.workspace_submissions (
  profile_id uuid not null references public.profiles,
  operation_id uuid not null,
  workspace_id uuid not null references public.workspaces,
  request_id uuid references public.workspace_join_requests,
  primary key(profile_id,operation_id)
);
revoke all on baya_private.workspace_submissions from public,anon,authenticated;
alter function public.request_workspace_join(text) set schema baya_private;
revoke all on function baya_private.request_workspace_join(text) from public,anon,authenticated;
create function public.request_workspace_join(p_code text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare p uuid:=baya_private.own_profile(); w uuid;
begin
  select workspace_id into w from public.workspaces where workspace_code=upper(btrim(p_code));
  perform 1 from public.profiles where profile_id=p for update;
  if exists(select 1 from public.workspace_join_requests where learner_profile_id=p and workspace_id=w and status<>'pending')
    and not exists(select 1 from public.workspace_memberships where learner_profile_id=p and workspace_id=w and is_active)
    and not exists(select 1 from public.workspace_join_requests where learner_profile_id=p and workspace_id=w and status='pending')
    then raise exception 'already_processed' using errcode='40001'; end if;
  if exists(select 1 from public.workspace_memberships where learner_profile_id=p and workspace_id=w and not is_active)
    then raise exception 'already_processed' using errcode='40001'; end if;
  return baya_private.request_workspace_join(p_code);
end $$;
revoke all on function public.request_workspace_join(text) from public,anon;
grant execute on function public.request_workspace_join(text) to authenticated;
create function public.submit_workspace_request(p_code text,p_operation uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare p uuid:=baya_private.own_profile(); w uuid; previous baya_private.workspace_submissions; receipt jsonb;
begin
  select workspace_id into w from public.workspaces where workspace_code=upper(btrim(p_code)) and status='active';
  if w is null or p_operation is null then raise exception 'invalid_code' using errcode='22023'; end if;
  perform 1 from public.profiles where profile_id=p and role='learner' for update;
  if not found then raise exception 'unauthorized' using errcode='42501'; end if;
  select * into previous from baya_private.workspace_submissions where profile_id=p and operation_id=p_operation;
  if found and (previous.workspace_id<>w or (
    not exists(select 1 from public.workspace_memberships where learner_profile_id=p and workspace_id=w and is_active)
    and not exists(select 1 from public.workspace_join_requests where request_id=previous.request_id and status='pending')
  )) then raise exception 'already_processed' using errcode='40001'; end if;
  receipt:=baya_private.request_workspace_join(p_code);
  insert into baya_private.workspace_submissions values(p,p_operation,w,(receipt->'request'->>'request_id')::uuid)
    on conflict do nothing;
  return receipt;
end $$;
revoke all on function public.submit_workspace_request(text,uuid) from public,anon;
grant execute on function public.submit_workspace_request(text,uuid) to authenticated;
commit;
