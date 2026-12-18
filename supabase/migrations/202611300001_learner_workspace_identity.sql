-- An explicit join uses the validated Supabase session. Backup enrollment is optional.
begin;
create or replace function baya_private.require_verified_workspace_learner() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.learner_profile_id is distinct from baya_private.own_profile()
     or not exists (select 1 from public.profiles where profile_id=new.learner_profile_id and role='learner') then
    raise exception 'learner_login_required' using errcode='42501';
  end if;
  return new;
end $$;
commit;
