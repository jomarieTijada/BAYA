begin;
create function public.legacy_learner_completions() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('attempt_id',a.attempt_id,'topic',c.source_key,'attempted_at',a.attempted_at)),'[]'::jsonb)
  from public.activity_attempts a join public.activities c using(activity_id)
  where a.learner_profile_id=baya_private.own_profile() and a.result_status='completed' and c.source_key is not null
$$;
revoke all on function public.legacy_learner_completions() from public,anon;
grant execute on function public.legacy_learner_completions() to authenticated;
commit;
