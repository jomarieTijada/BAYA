begin;
update public.lessons set stage_number=4 where lesson_id='20000000-0000-4000-8000-000000000003';
insert into public.lessons(lesson_id,content_version_id,source_key,stage_number,title)
values ('20000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001','module-kudlit',3,'Kudlit');
insert into public.activities(activity_id,lesson_id,source_key,activity_type,title,sequence_no) values
('30000000-0000-4000-8000-000000000401','20000000-0000-4000-8000-000000000004','topic-kudlit-upper','topic','Kudlit sa Itaas',1),
('30000000-0000-4000-8000-000000000402','20000000-0000-4000-8000-000000000004','topic-kudlit-lower','topic','Kudlit sa Ibaba',2);

create or replace function public.sync_learning_progress(p_version text,p_name text,p_completed jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare p uuid:=baya_private.own_profile(); item jsonb; a uuid; finished timestamptz; receipt timestamptz:=now();
begin
 if p is null or not exists(select 1 from public.profiles where profile_id=p and role='learner') then raise exception 'unauthorized' using errcode='42501'; end if;
 perform 1 from public.profiles where profile_id=p for update;
 -- Serialize against revocation/archive while sharing the same snapshot with active mentors.
 perform 1 from public.workspace_memberships m join public.workspaces w using(workspace_id)
 where m.learner_profile_id=p and m.is_active and w.status='active' for share of m,w;
 if not found then raise exception 'inactive' using errcode='P0001'; end if;
 if p_version is distinct from 'version-baya-modules-1-to-3-v1'
 or jsonb_typeof(p_completed) is distinct from 'array' then raise exception 'unsupported_snapshot' using errcode='22023'; end if;
 if jsonb_array_length(p_completed)>(select count(*) from public.activities a join public.lessons l using(lesson_id) join public.content_versions v using(content_version_id) where v.version_label=p_version) or p_name is null or char_length(btrim(p_name)) not between 1 and 100 then raise exception 'invalid_snapshot' using errcode='22023'; end if;
 for item in select value from jsonb_array_elements(p_completed) loop
  select act.activity_id into a from public.activities act join public.lessons l using(lesson_id)
  join public.content_versions v using(content_version_id)
  where act.source_key=item->>'topicKey' and v.version_label=p_version and v.validation_status='validated' and v.activated_at<=now();
  if a is null then raise exception 'unknown_topic' using errcode='22023'; end if;
  finished:=(item->>'completedAt')::timestamptz;
  if finished is null or not isfinite(finished) then raise exception 'invalid_time' using errcode='22023'; end if;
  finished:=least(finished,receipt);
  insert into public.activity_attempts(learner_profile_id,activity_id,result_status,attempted_at)
  values(p,a,'completed',finished)
  on conflict(learner_profile_id,activity_id) where result_status='completed'
  do update set attempted_at=least(public.activity_attempts.attempted_at,excluded.attempted_at);
 end loop;
 insert into public.learner_progress(learner_profile_id,lesson_id,status,completed_at,last_activity_at,updated_at)
 select p,l.lesson_id,case when count(done.attempt_id)=count(act.activity_id) then 'completed' else 'in_progress' end,
 case when count(done.attempt_id)=count(act.activity_id) then max(done.attempted_at) else null end,max(done.attempted_at),receipt
 from public.lessons l join public.content_versions v using(content_version_id)
 join public.activities act using(lesson_id)
 left join public.activity_attempts done on done.activity_id=act.activity_id and done.learner_profile_id=p and done.result_status='completed'
 where v.version_label=p_version group by l.lesson_id having count(done.attempt_id)>0
 on conflict(learner_profile_id,lesson_id) do update set status=excluded.status,completed_at=excluded.completed_at,last_activity_at=excluded.last_activity_at,updated_at=excluded.updated_at;
 update public.profiles set display_name=btrim(p_name),updated_at=receipt where profile_id=p;
 update public.workspace_memberships m set last_synced_at=receipt from public.workspaces w
 where m.workspace_id=w.workspace_id and m.learner_profile_id=p and m.is_active and w.status='active';
 return jsonb_build_object('syncedAt',receipt);
end $$;

create or replace function baya_private.progress_summary(p uuid,synced timestamptz) returns jsonb
language sql stable security definer set search_path='' as $$
 with topics as (
 select a.activity_id,a.title,l.stage_number,a.sequence_no,done.attempted_at
 from public.activities a join public.lessons l using(lesson_id) join public.content_versions v using(content_version_id)
 left join public.activity_attempts done on done.activity_id=a.activity_id and done.learner_profile_id=p and done.result_status='completed'
 where v.version_label='version-baya-modules-1-to-3-v1'
 order by l.stage_number,a.sequence_no
 )
 select jsonb_build_object('profileId',p,'displayName',(select display_name from public.profiles where profile_id=p),
 'lastSyncedAt',synced,'completedTopics',count(attempted_at),'totalTopics',count(*),
 'percentage',case when synced is null then null else round(100.0*count(attempted_at)/nullif(count(*),0)) end,
 'currentTopic',case when synced is null then 'Not synchronized yet' else coalesce((select title from topics where attempted_at is null order by stage_number,sequence_no limit 1),'All topics completed') end,
 'stage',coalesce((select stage_number from topics where attempted_at is null order by stage_number,sequence_no limit 1),(select max(stage_number) from topics)),'totalStages',(select max(stage_number) from topics))
 from topics
$$;
commit;
