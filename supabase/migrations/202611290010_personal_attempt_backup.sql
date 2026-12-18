begin;

-- Personal backup stays independent of the mentor reporting tables.
create table baya_private.backed_up_attempts (
  owner_id uuid not null references baya_private.learner_recovery(profile_id),
  attempt_id text not null check(length(attempt_id) between 1 and 128),
  activity_id text not null check(length(activity_id) between 1 and 160),
  result_status text not null check(length(result_status) between 1 and 40),
  recognized_result text check(length(recognized_result)<=100),
  confidence_value numeric check(confidence_value between 0 and 1),
  feedback_code text check(length(feedback_code)<=120),
  attempted_at timestamptz not null,
  primary key(owner_id,attempt_id)
);
alter table baya_private.backed_up_attempts enable row level security;
revoke all on baya_private.backed_up_attempts from public,anon,authenticated;

create function public.backup_learner_attempts(p_expected uuid,p_rows jsonb) returns integer
language plpgsql security definer set search_path='' as $$
declare v_owner uuid := baya_private.own_profile(); n integer;
begin
  if p_expected is distinct from v_owner or not exists(select 1 from baya_private.learner_recovery r where r.profile_id=v_owner) then
    raise exception 'unauthorized' using errcode='42501';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows)>100 or octet_length(p_rows::text)>150000 then
    raise exception 'invalid_batch' using errcode='22023';
  end if;
  insert into baya_private.backed_up_attempts
    select v_owner,a.* from jsonb_to_recordset(p_rows) as a(attempt_id text,activity_id text,result_status text,
      recognized_result text,confidence_value numeric,feedback_code text,attempted_at timestamptz)
    on conflict do nothing;
  -- Only acknowledge exact matches, including an earlier successful submission.
  select count(*) into n from jsonb_to_recordset(p_rows) as a(attempt_id text,activity_id text,result_status text,
      recognized_result text,confidence_value numeric,feedback_code text,attempted_at timestamptz)
    join baya_private.backed_up_attempts b on b.owner_id=v_owner and b.attempt_id=a.attempt_id
    where row(b.activity_id,b.result_status,b.recognized_result,b.confidence_value,b.feedback_code,b.attempted_at)
    is not distinct from row(a.activity_id,a.result_status,a.recognized_result,a.confidence_value,a.feedback_code,a.attempted_at);
  if n<>jsonb_array_length(p_rows) then raise exception 'conflicting_attempt' using errcode='40001'; end if;
  return n;
end $$;
create function public.restore_learner_attempts(p_expected uuid,p_after text) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(to_jsonb(a)-'owner_id' order by a.attempt_id),'[]'::jsonb)
  from (select * from baya_private.backed_up_attempts where owner_id=baya_private.own_profile()
    and owner_id=p_expected and attempt_id>coalesce(p_after,'') order by attempt_id limit 100) a
$$;
revoke all on function public.backup_learner_attempts(uuid,jsonb),public.restore_learner_attempts(uuid,text) from public,anon;
grant execute on function public.backup_learner_attempts(uuid,jsonb),public.restore_learner_attempts(uuid,text) to authenticated;
commit;

