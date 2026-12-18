begin;
create table baya_private.enrollment_codes(
  verifier bytea primary key,
  workspace_id uuid not null references public.workspaces,
  intended_public_id text not null,
  issued_by uuid not null references public.mentor_profiles,
  expires_at timestamptz not null default now()+interval '24 hours',
  redeemed_at timestamptz,
  operation_id uuid not null default gen_random_uuid()
);
revoke all on baya_private.enrollment_codes from public,anon,authenticated;
create function public.issue_enrollment_code(p_workspace uuid,p_public_id text) returns text
language plpgsql security definer set search_path='' as $$
declare code text := 'ENROLL-'||upper(replace(gen_random_uuid()::text,'-','')); learner_ref text:=upper(btrim(p_public_id));
begin
 if not baya_private.owns_workspace(p_workspace) or not exists(select 1 from public.workspaces where workspace_id=p_workspace and status='active')
 then raise exception 'unauthorized' using errcode='42501'; end if;
 if learner_ref is null or learner_ref !~ '^BAYA-[A-F0-9]{12}$' then raise exception 'invalid_code' using errcode='22023'; end if;
 -- Accept the supplied public reference without revealing whether that learner exists.
 insert into baya_private.enrollment_codes(verifier,workspace_id,intended_public_id,issued_by)
 values(sha256(convert_to(code,'UTF8')),p_workspace,learner_ref,baya_private.own_mentor());
 return code;
end $$;
create function public.redeem_enrollment_code(p_code text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare ticket baya_private.enrollment_codes; code text; result jsonb;
begin
 select * into ticket from baya_private.enrollment_codes t
 where verifier=sha256(convert_to(upper(btrim(p_code)),'UTF8'))
 and exists(select 1 from baya_private.learner_recovery r where r.public_id=t.intended_public_id and r.profile_id=baya_private.own_profile()) for update;
 if not found or ticket.expires_at<=now() then raise exception 'invalid_code' using errcode='22023'; end if;
 select workspace_code into code from public.workspaces where workspace_id=ticket.workspace_id and status='active';
 result:=public.submit_workspace_request(code,ticket.operation_id);
 update baya_private.enrollment_codes set redeemed_at=coalesce(redeemed_at,now()) where verifier=ticket.verifier;
 return result;
end $$;
revoke all on function public.issue_enrollment_code(uuid,text),public.redeem_enrollment_code(text) from public,anon;
grant execute on function public.issue_enrollment_code(uuid,text),public.redeem_enrollment_code(text) to authenticated;
commit;
