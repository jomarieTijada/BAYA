begin;

alter table baya_private.learner_recovery add column username text unique
  check (username ~ '^[a-z][a-z0-9_]{2,23}$');

create function public.learner_password_lookup(p_actor uuid, p_code text, p_action text,
  p_proof text, p_username text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  login_code text := p_code;
  target jsonb;
begin
  if p_action = 'login' then
    select public_id into login_code from baya_private.learner_recovery
      where username = lower(btrim(p_code));
  end if;
  target := public.learner_password_target(p_actor, coalesce(login_code,p_code), p_action, p_proof);
  if p_action = 'setup' and p_username is not null and target ? 'id' then
    update baya_private.learner_recovery set username = p_username
      where public_id = target->>'code' and
        (username = p_username or (username is null and not (target->>'enabled')::boolean));
    if not found then return jsonb_build_object('taken',true); end if;
  end if;
  return target;
exception when unique_violation then
  return jsonb_build_object('taken',true);
end $$;
revoke all on function public.learner_password_lookup(uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.learner_password_lookup(uuid,text,text,text,text) to service_role;
commit;
