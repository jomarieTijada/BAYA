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
  if p_cost is null or p_cost not in (2,3) or coalesce(length(source),0) not between 1 and 400
    or coalesce(length(p_checkpoint),0) not between 1 and 200 or coalesce(length(p_payload),0) not between 1 and 5000
    or coalesce(p_payload::jsonb->>'level','') not in ('clue','answer-revealed') then raise exception 'invalid_hint'; end if;
  select body into receipt from baya_private.learning_records where owner_id=owner and category='stars' and record_key=k;
  if found then return receipt; end if;
  if (select coalesce(sum((body->>'amount')::integer),0) from baya_private.learning_records where owner_id=owner and category='stars') < p_cost then
    raise exception 'insufficient_stars';
  end if;
  receipt:=jsonb_build_object('kind','hint','source_id',source,'attempt_id',p_attempt,'checkpoint_id',p_checkpoint,
    'question_id',p_question,'amount',-p_cost,'policy_version',1,'created_at',now(),'level',p_payload::jsonb->>'level','payload',p_payload);
  insert into baya_private.learning_records(owner_id,category,record_key,body) values(owner,'stars',k,receipt);
  return receipt;
end $$;
revoke all on function public.purchase_learner_hint(uuid,text,text,text,text,integer) from public,anon;
grant execute on function public.purchase_learner_hint(uuid,text,text,text,text,integer) to authenticated;
