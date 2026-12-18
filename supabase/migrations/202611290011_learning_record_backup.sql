begin;
create table baya_private.learning_records (
  owner_id uuid not null references baya_private.learner_recovery,
  category text not null, record_key text not null, body jsonb not null,
  primary key(owner_id,category,record_key)
);
alter table baya_private.learning_records enable row level security;
revoke all on baya_private.learning_records from public,anon,authenticated;

create table baya_private.spending_installations(
  profile_id uuid primary key references baya_private.learner_recovery, verifier bytea not null
);
create function public.claim_spending_installation(p_token text) returns boolean
language plpgsql security definer set search_path='' as $$
declare p uuid:=baya_private.own_profile();
begin
  if p_token is null or length(p_token)<>36 or not exists(select 1 from public.profiles where profile_id=p and auth_user_id=auth.uid()) then return false; end if;
  insert into baya_private.spending_installations values(p,sha256(convert_to(p_token,'UTF8'))) on conflict do nothing;
  return exists(select 1 from baya_private.spending_installations where profile_id=p and verifier=sha256(convert_to(p_token,'UTF8')));
end $$;
revoke all on function public.claim_spending_installation(text) from public,anon;
grant execute on function public.claim_spending_installation(text) to authenticated;
create function public.backup_learning_record(p_expected uuid,p_kind text,p_body jsonb,p_permit text) returns text
language plpgsql security definer set search_path='' as $$
declare p uuid:=baya_private.own_profile(); k text; allowed text[]; old jsonb; n integer; amount integer;
begin
  if p_expected is distinct from p or not exists(select 1 from baya_private.learner_recovery where profile_id=p) then
    raise exception 'unauthorized' using errcode='42501';
  end if;
  if jsonb_typeof(p_body) is distinct from 'object' or octet_length(p_body::text)>100000 then raise exception 'invalid_record'; end if;
  case p_kind
  when 'writing' then allowed:=array['attempt_id','character_id','scoring_method']; k:=p_body->>'attempt_id';
  when 'bookmark' then
    allowed:=array['version','profileId','topicId','contentVersion','startedAt','savedAt','draft']; k:=p_body->>'topicId';
    if jsonb_array_length(coalesce(p_body->'draft'->'strokes','[]'::jsonb))>0 then raise exception 'private_drawing_excluded'; end if;
  when 'setting' then allowed:=array['key','value']; k:=p_body->>'key';
    if not ((k='interface_language' and p_body->>'value' in ('en','tl')) or (k='baya.storybook.intro.seen.v1' and p_body->>'value'='true')) then raise exception 'invalid_setting'; end if;
  when 'assessment' then
    allowed:=array['version','id','profileId','activityId','setId','startedAt','updatedAt','cursor','responses','failures','syncState'];
    k:=p_body->>'id';
  when 'achievement' then
    allowed:=array['achievement_id','unlocked_at','definition_version','unlock_source','evidence_reference','notified','reward_amount','reward_attempt_id','reward_checkpoint_id'];
    k:=p_body->>'achievement_id';
  when 'event' then
    allowed:=array['event_type','entity_id','occurred_at']; k:=jsonb_build_array(p_body->>'event_type',p_body->>'entity_id')::text;
  when 'module' then
    allowed:=array['lesson_id','status','completed_at','last_activity_at','updated_at']; k:=p_body->>'lesson_id';
  when 'stars' then
    allowed:=array['kind','source_id','attempt_id','checkpoint_id','amount','policy_version','created_at','question_id','level','payload'];
    k:=jsonb_build_array(p_body->>'kind',p_body->>'source_id')::text;
    amount:=(p_body->>'amount')::integer;
    if amount is null or not (case p_body->>'kind' when 'hint' then amount=-2 when 'topic' then amount=2 when 'module' then amount=5
      when 'matching' then amount=1 when 'writing' then amount=1 when 'checkpoint' then amount=3 when 'achievement' then amount between 1 and 100 else false end) then raise exception 'invalid_reward'; end if;
    if amount<0 then
      -- Only the original installation holds spending authority. Recovered copies can earn and read purchased hints.
      if not exists(select 1 from baya_private.spending_installations where profile_id=p and verifier=sha256(convert_to(p_permit,'UTF8'))) then
        if exists(select 1 from baya_private.learning_records where owner_id=p and category=p_kind and record_key=k) then return k; end if;
        raise exception 'unauthorized' using errcode='42501';
      end if;
      perform 1 from baya_private.learner_recovery where profile_id=p for update;
      if not exists(select 1 from baya_private.learning_records where owner_id=p and category=p_kind and record_key=k)
      and (select coalesce(sum((body->>'amount')::integer),0) from baya_private.learning_records where owner_id=p and category='stars')+amount<0 then raise exception 'insufficient_stars'; end if;
    end if;
  else raise exception 'unknown_record';
  end case;
  if k is null or length(k) not between 1 and 500 or p_body-allowed <> '{}'::jsonb then raise exception 'invalid_record'; end if;
  insert into baya_private.learning_records values(p,p_kind,k,p_body) on conflict do nothing;
  if found then return k; end if;
  select body into old from baya_private.learning_records where owner_id=p and category=p_kind and record_key=k for update;
  if old=p_body then return k; end if;
  if p_kind='assessment' then
    n:=jsonb_array_length(old->'responses');
    if old->>'setId'<>p_body->>'setId' or old->>'startedAt'<>p_body->>'startedAt' or exists(
      select 1 from jsonb_array_elements(old->'responses') with ordinality as r(item,i)
      where i<=jsonb_array_length(p_body->'responses') and item<>p_body->'responses'->(i::int-1)) then
      raise exception 'conflicting_attempt' using errcode='40001';
    end if;
    if jsonb_array_length(p_body->'responses')>=n and (p_body->>'cursor')::int>=(old->>'cursor')::int and (p_body->>'updatedAt')::timestamptz>(old->>'updatedAt')::timestamptz then
      update baya_private.learning_records set body=p_body where owner_id=p and category=p_kind and record_key=k;
    end if;
  elsif p_kind='bookmark' and (p_body->>'savedAt')::timestamptz>(old->>'savedAt')::timestamptz then
    update baya_private.learning_records set body=p_body where owner_id=p and category=p_kind and record_key=k;
  elsif p_kind='module' and (old->>'status'<>'completed' or p_body->>'status'='completed')
    and (p_body->>'updated_at')::timestamptz>(old->>'updated_at')::timestamptz then
    update baya_private.learning_records set body=p_body where owner_id=p and category=p_kind and record_key=k;
  end if;
  return k;
end $$;
create function public.restore_learning_records(p_expected uuid,p_kind text,p_after text) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(to_jsonb(r) order by r.record_key),'[]'::jsonb)
  from (select record_key,body from baya_private.learning_records where owner_id=baya_private.own_profile() and owner_id=p_expected
    and category=p_kind and record_key>p_after order by record_key limit 100) r
$$;
revoke all on function public.backup_learning_record(uuid,text,jsonb,text),public.restore_learning_records(uuid,text,text) from public,anon;
grant execute on function public.backup_learning_record(uuid,text,jsonb,text),public.restore_learning_records(uuid,text,text) to authenticated;
commit;
