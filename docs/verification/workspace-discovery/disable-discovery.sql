-- Operational rollback for 202612260001 and optional 202612260002. Run as the migration owner.
-- Retain visibility selections and all learning data. Earlier RPCs stay available.
begin;
revoke execute on function public.discover_workspaces(),
  public.request_public_workspace(uuid,uuid),
  public.create_workspace(text,integer,text),
  public.update_workspace(uuid,text,text,integer,text)
  from public, anon, authenticated;
do $$
begin
  if to_regprocedure('public.leave_workspace(uuid,timestamptz)') is not null then
    revoke execute on function public.leave_workspace(uuid,timestamptz) from public, anon, authenticated;
  end if;
end $$;
commit;
