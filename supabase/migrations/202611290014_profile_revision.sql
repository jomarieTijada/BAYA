begin;
alter table baya_private.learner_recovery add column profile_revision bigint not null default 0;
create function public.backup_learner_name(p_expected uuid,p_revision bigint,p_name text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare owner_id uuid:=baya_private.own_profile(); rev bigint; stored text;
begin
  if owner_id is distinct from p_expected or owner_id is null then raise exception 'unauthorized' using errcode='42501'; end if;
  select profile_revision into rev from baya_private.learner_recovery where profile_id=owner_id for update;
  if not found then raise exception 'unauthorized' using errcode='42501'; end if;
  select display_name into stored from public.profiles where profile_id=owner_id;
  if p_revision=rev and p_name is not null and length(btrim(p_name)) between 1 and 100 and btrim(p_name)<>stored then
    stored:=btrim(p_name);
    update public.profiles set display_name=stored,updated_at=now() where profile_id=owner_id;
    update baya_private.learner_recovery set profile_revision=profile_revision+1 where profile_id=owner_id returning profile_revision into rev;
  end if;
  return jsonb_build_object('display_name',stored,'revision',rev);
end $$;
revoke all on function public.backup_learner_name(uuid,bigint,text) from public,anon;
grant execute on function public.backup_learner_name(uuid,bigint,text) to authenticated;
commit;
