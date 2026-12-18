create or replace function public.backup_learning_record(p_expected uuid,p_kind text,p_body jsonb,p_permit text) returns text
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
    if (p_body->>'policy_version')::integer=2 then
      if not coalesce(case p_body->>'kind'
        when 'achievement' then p_body->>'source_id'='wallet:opening' and amount=20
        when 'topic' then (p_body->>'checkpoint_id' like 'topic-3-%' or right(p_body->>'source_id',2) in (':0',':1')) and p_body->>'checkpoint_id' ~ '^topic-(1-[1-5]|[23]-[12]|kudlit-(upper|lower))$'
          and exists(select 1 from generate_series(0,3) as milestone(level) where p_body->>'source_id'=(p_body->>'checkpoint_id')||':'||milestone.level::text and amount=case when milestone.level=0 then 10 else 5 end)
        when 'checkpoint' then p_body->>'checkpoint_id' ~ '^checkpoint-v1-topic-(2-[12]|3-2|kudlit-(upper|lower))$'
          and exists(select 1 from generate_series(0,3) as milestone(level) where p_body->>'source_id'=(p_body->>'checkpoint_id')||':'||milestone.level::text and amount=case when milestone.level=0 then 10 else 5 end)
        when 'hint' then amount=case p_body->>'level' when 'clue' then -5 when 'answer-revealed' then -10 end
        else false end,false) then raise exception 'invalid_reward'; end if;
    elsif (p_body->>'policy_version')::integer=1 then
      if not coalesce(case p_body->>'kind'
        when 'topic' then p_body->>'source_id' ~ '^topic-(1-[1-5]|[23]-[12]|kudlit-(upper|lower))$'
        when 'module' then p_body->>'source_id' in ('module-1','module-2','module-3','module-kudlit')
        when 'checkpoint' then p_body->>'source_id' ~ '^checkpoint-v1-topic-(2-[12]|3-2|kudlit-(upper|lower))$'
        when 'matching' then p_body->>'source_id' ~ '^character-[123]-q-(0[1-9]|1[0-9]|2[0-5])$'
        when 'writing' then p_body->>'source_id' ~ '^character-4-q-(0[1-9]|1[0-9]|2[0-5])$'
        when 'achievement' then p_body->>'source_id' in ('first_step','time_traveler','script_sleuth','seventeen_stars','heritage_keeper','vowel_voyager','consonant_companion','character_champion','kudlit_climber','kudlit_diver','three_vowels','first_feather','seven_symbols','fourteen_feathers','symbol_collector','upper_mark_explorer','lower_mark_explorer','kudlit_explorer','writing_pathfinder','writing_foundation','first_sound','sound_collector','listening_legend','pair_pioneer','triple_connection','sound_sleuth','sound_scholar','baybayin_decoder','symbol_builder','perfect_pairboard','first_stroke','first_recognition','little_writer','growing_writer','confident_writer','master_of_strokes','baybayin_writing_hero','base_character_artist','upper_kudlit_artist','lower_kudlit_artist','checkpoint_clearer','checkpoint_explorer','baybayin_trailblazer','second_chance_champion','practice_makes_progress','welcome_back_learner','baya_story_explorer','story_revisited','offline_adventurer','values_hero')
        when 'hint' then true else false end,false) then raise exception 'invalid_reward'; end if;
      if amount is null or not (case p_body->>'kind' when 'hint' then amount in (-2,-3) when 'topic' then amount=2 when 'module' then amount=5
      when 'matching' then amount=1 when 'writing' then amount=1 when 'checkpoint' then amount=3 when 'achievement' then amount between 1 and 100 else false end) then raise exception 'invalid_reward'; end if;
    else raise exception 'invalid_reward';
    end if;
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
-- Charge a signed-in learner against the synchronized wallet on a restored device.
create or replace function public.purchase_learner_hint(p_expected uuid,p_attempt text,p_question text,p_checkpoint text,p_payload text,p_cost integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  owner uuid := baya_private.own_profile();
  source text := p_attempt || ':' || p_question;
  k text := jsonb_build_array('hint',source)::text;
  receipt jsonb;
begin
  if owner is null or owner is distinct from p_expected then raise exception 'unauthorized'; end if;
  perform 1 from baya_private.learner_recovery where profile_id=owner for update;
  if not found then raise exception 'learner_required'; end if;
  if coalesce(p_checkpoint,'') !~ '^checkpoint-v1-topic-(2-[12]|3-2|kudlit-(upper|lower))$'
    or coalesce(p_question,'') !~ '^character-[1-4]-q-(0[1-9]|1[0-9]|2[0-5])$'
    or (p_question like 'character-4-%') <> (p_checkpoint='checkpoint-v1-topic-3-2')
    or (p_question like 'character-4-%') <> (p_payload::jsonb->>'level'='clue')
    or p_cost is null or p_cost <> (case p_payload::jsonb->>'level' when 'clue' then 5 else 10 end) or coalesce(length(source),0) not between 1 and 400
    or coalesce(length(p_checkpoint),0) not between 1 and 200 or coalesce(length(p_payload),0) not between 1 and 5000
    or coalesce(p_payload::jsonb->>'level','') not in ('clue','answer-revealed') then raise exception 'invalid_hint'; end if;
  select body into receipt from baya_private.learning_records where owner_id=owner and category='stars' and record_key=k;
  if found then return receipt; end if;
  if (select coalesce(sum((body->>'amount')::integer),0) from baya_private.learning_records where owner_id=owner and category='stars') < p_cost then
    raise exception 'insufficient_coins';
  end if;
  receipt:=jsonb_build_object('kind','hint','source_id',source,'attempt_id',p_attempt,'checkpoint_id',p_checkpoint,
    'question_id',p_question,'amount',-p_cost,'policy_version',2,'created_at',now(),'level',p_payload::jsonb->>'level','payload',p_payload);
  insert into baya_private.learning_records(owner_id,category,record_key,body) values(owner,'stars',k,receipt);
  return receipt;
end $$;
revoke all on function public.purchase_learner_hint(uuid,text,text,text,text,integer) from public,anon;
grant execute on function public.purchase_learner_hint(uuid,text,text,text,text,integer) to authenticated;

