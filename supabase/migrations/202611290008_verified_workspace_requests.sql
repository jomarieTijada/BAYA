begin;

-- Existing device-only memberships remain readable while their owner links an email.
create function baya_private.require_verified_workspace_learner() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if not exists (
    select 1 from public.profiles p join auth.users u on u.id = p.auth_user_id
    where p.profile_id = new.learner_profile_id and p.role = 'learner'
      and not coalesce(u.is_anonymous, false) and u.email_confirmed_at is not null
  ) then
    raise exception 'learner_login_required';
  end if;
  return new;
end $$;

create trigger verified_workspace_request before insert on public.workspace_join_requests
for each row execute function baya_private.require_verified_workspace_learner();

commit;
