-- RSVP natural keys. Fail on inconsistent historical data; never remove it.
begin;
alter table public.rsvp_submissions alter column wedding_id set not null, alter column invitation_id set not null, alter column submitted_by_guest_id set not null;
alter table public.rsvp_responses alter column wedding_id set not null, alter column invitation_id set not null, alter column guest_id set not null;
alter table public.rsvp_response_revisions alter column submission_id set not null, alter column revision_number set not null;
alter table public.rsvp_event_responses alter column wedding_id set not null, alter column invitation_id set not null, alter column guest_id set not null, alter column event_id set not null;
alter table public.rsvp_custom_answers alter column response_id set not null, alter column question_key set not null;
alter table public.invitation_recipients alter column wedding_id set not null, alter column invitation_id set not null, alter column guest_id set not null;
create unique index rsvp_submission_natural_unique on public.rsvp_submissions(wedding_id, invitation_id, submitted_by_guest_id);
create unique index rsvp_response_natural_unique on public.rsvp_responses(wedding_id, invitation_id, guest_id);
create unique index rsvp_revision_natural_unique on public.rsvp_response_revisions(submission_id, revision_number);
create unique index rsvp_event_natural_unique on public.rsvp_event_responses(wedding_id, invitation_id, guest_id, event_id);
create unique index rsvp_answer_natural_unique on public.rsvp_custom_answers(response_id, question_key);
create unique index invitation_recipient_natural_unique on public.invitation_recipients(wedding_id, invitation_id, guest_id);
create unique index guest_named_plus_one_unique on public.guests(wedding_id, named_plus_one_guest_id) where named_plus_one_guest_id is not null;

create table public.rsvp_commit_receipts (
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  invitation_id uuid not null references public.invitations(id) on delete cascade,
  request_key_hash text not null check (request_key_hash ~ '^[0-9a-f]{64}$'),
  payload_hash text not null check (payload_hash ~ '^[0-9a-f]{64}$'),
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key (wedding_id, invitation_id, request_key_hash)
);
alter table public.rsvp_commit_receipts enable row level security;
revoke all on public.rsvp_commit_receipts from public, anon, authenticated, service_role;
grant select, insert on public.rsvp_commit_receipts to service_role;

-- Service-only, invoker rights; no external I/O or exceptions swallowed.
-- Every mutable write and its receipt commits together or rolls back together.
create function public.commit_guest_rsvp(
  p_session_hash text, p_request_key uuid, p_submitter uuid,
  p_guest_responses jsonb, p_save_draft boolean
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  s public.guest_access_sessions%rowtype;
  t public.invitation_access_tokens%rowtype;
  inv public.invitations%rowtype;
  cfg public.guest_portal_settings%rowtype;
  rec public.invitation_recipients%rowtype;
  g public.guests%rowtype;
  ev public.wedding_events%rowtype;
  sub public.rsvp_submissions%rowtype;
  prior public.rsvp_commit_receipts%rowtype;
  w uuid; i uuid; gid uuid; rid uuid; plusid uuid; eventid uuid;
  data jsonb; evt jsonb; answer jsonb; flags jsonb; snapshot jsonb := '{}'::jsonb;
  responses jsonb := '{}'::jsonb; result jsonb; k text; payload_hash text;
  v_late boolean := false; is_update boolean := false; rev integer;
  response_status text; has_audience boolean; matches_audience boolean; event_allowed boolean;
  old_submitted timestamptz; submitted_time timestamptz; ts timestamptz;
  v_draft boolean := coalesce(p_save_draft,false);
begin
  if p_session_hash is null or p_session_hash !~ '^[0-9a-f]{64}$'
     or p_guest_responses is null or jsonb_typeof(p_guest_responses) <> 'object'
     or p_submitter is null or not (p_guest_responses ? p_submitter::text)
     or (select count(*) from jsonb_object_keys(p_guest_responses)) not between 1 and 50
     or p_request_key is null then
    raise exception using errcode='P0001', message='RSVP_INVALID';
  end if;
  -- Resolve the invitation from the authenticated session, then serialise its writes.
  select * into s from public.guest_access_sessions where session_hash=p_session_hash and status='active';
  if not found then raise exception using errcode='P0001',message='RSVP_SESSION'; end if;
  w := s.wedding_id; i := s.invitation_id;
  select * into inv from public.invitations where id=i and wedding_id=w for update;
  if not found then raise exception using errcode='P0001',message='RSVP_SESSION'; end if;
  select * into s from public.guest_access_sessions where session_hash=p_session_hash and wedding_id=w and invitation_id=i for update;
  ts := clock_timestamp();
  if not found or s.status <> 'active' or (s.expires_at is not null and s.expires_at <= ts) then
    raise exception using errcode='P0001',message='RSVP_SESSION';
  end if;
  select * into t from public.invitation_access_tokens where id=s.access_token_id and wedding_id=w and invitation_id=i for update;
  if not found or t.status <> 'active' or (t.expires_at is not null and t.expires_at <= ts) then
    raise exception using errcode='P0001',message='RSVP_SESSION';
  end if;
  -- Lock guests in deterministic order, including cross-invitation plus-one updates.
  for gid in select key::uuid from jsonb_object_keys(p_guest_responses) as j(key) order by key::uuid loop
    select * into g from public.guests where id=gid and wedding_id=w and status='active' for update;
    if not found then raise exception using errcode='P0001',message='RSVP_FORBIDDEN'; end if;
    select * into rec from public.invitation_recipients where wedding_id=w and invitation_id=i and guest_id=gid for update;
    if not found then raise exception using errcode='P0001',message='RSVP_FORBIDDEN'; end if;
  end loop;
  ts := clock_timestamp();
  if (s.expires_at is not null and s.expires_at <= ts) or (t.expires_at is not null and t.expires_at <= ts) then
    raise exception using errcode='P0001',message='RSVP_SESSION';
  end if;
  -- Historical mutable hashes are not proof that a previous write completed.
  if p_request_key is not null then
    k := encode(sha256(convert_to(w::text||':'||i::text||':'||p_request_key::text,'UTF8')),'hex');
    payload_hash := encode(sha256(convert_to(jsonb_build_object('submitter',p_submitter,'draft',v_draft,'responses',p_guest_responses)::text,'UTF8')),'hex');
    select * into prior from public.rsvp_commit_receipts where wedding_id=w and invitation_id=i and request_key_hash=k;
    if found then
      if prior.payload_hash <> payload_hash then raise exception using errcode='P0001',message='RSVP_KEY_CONFLICT'; end if;
      return prior.result;
    end if;
    if exists(select 1 from public.rsvp_submissions where wedding_id=w and invitation_id=i and idempotency_key_hash=k) then
      raise exception using errcode='P0001',message='RSVP_LEGACY_RETRY';
    end if;
  end if;
  select * into cfg from public.guest_portal_settings where wedding_id=w for share;
  if not found or inv.status not in ('ready','sent') or cfg.portal_enabled is not true or cfg.rsvp_enabled is not true
     or (cfg.portal_closes_at is not null and cfg.portal_closes_at <= ts) then
    raise exception using errcode='P0001',message='RSVP_CLOSED';
  end if;
  if (select count(*) from jsonb_object_keys(p_guest_responses)) > 1 and cfg.household_rsvp_enabled is not true then
    raise exception using errcode='P0001',message='RSVP_HOUSEHOLD';
  end if;
  -- Preserve the existing UTC end-of-date deadline used by the Edge runtime.
  v_late := not v_draft and inv.rsvp_deadline is not null and ts >= ((inv.rsvp_deadline+1)::timestamp at time zone 'UTC');
  if v_late and cfg.allow_late_rsvp is not true then raise exception using errcode='P0001',message='RSVP_DEADLINE'; end if;

  for gid,data in select key::uuid,value from jsonb_each(p_guest_responses) order by key::uuid loop
    select * into g from public.guests where id=gid and wedding_id=w;
    select * into rec from public.invitation_recipients where wedding_id=w and invitation_id=i and guest_id=gid;
    if jsonb_typeof(data) <> 'object' or coalesce(data->>'response_status','') not in ('attending','not_attending','maybe','pending') then
      raise exception using errcode='P0001',message='RSVP_INVALID';
    end if;
    response_status := data->>'response_status';
    if exists(select 1 from public.rsvp_responses r where r.wedding_id=w and r.invitation_id=i and r.guest_id=gid and (r.submitted_at is not null or r.is_draft is false)) then
      if cfg.allow_rsvp_updates is false then raise exception using errcode='P0001',message='RSVP_UPDATES_DISABLED'; end if;
      -- A draft must never replace a committed attendance or event response.
      if v_draft then raise exception using errcode='P0001',message='RSVP_DRAFT_AFTER_FINAL'; end if;
    end if;
    flags := jsonb_build_object('ceremony',coalesce((data->>'ceremony_attending')::boolean,false),'reception',coalesce((data->>'reception_attending')::boolean,false),'evening',coalesce((data->>'evening_attending')::boolean,false),'welcome',coalesce((data->>'welcome_attending')::boolean,false),'day_after',coalesce((data->>'day_after_attending')::boolean,false));
    if response_status='not_attending' then
      flags := '{"ceremony":false,"reception":false,"evening":false,"welcome":false,"day_after":false}';
      data := data || '{"event_responses":[],"plus_one_confirmed":false,"plus_one_name":null,"children_attending_count":0,"children_names":null}';
    end if;
    if ((flags->>'ceremony')::boolean and rec.ceremony_included is not true)
       or ((flags->>'reception')::boolean and rec.reception_included is not true)
       or ((flags->>'evening')::boolean and rec.evening_included is not true)
       or ((flags->>'welcome')::boolean and rec.welcome_event_included is not true)
       or ((flags->>'day_after')::boolean and rec.day_after_event_included is not true) then
      raise exception using errcode='P0001',message='RSVP_EVENT_FORBIDDEN';
    end if;
    if response_status='attending' and not v_draft and not exists(select 1 from jsonb_each(flags) f where f.value='true'::jsonb) then
      raise exception using errcode='P0001',message='RSVP_EVENT_REQUIRED';
    end if;
    if coalesce((data->>'plus_one_confirmed')::boolean,false) and (rec.plus_one_allowed is not true
       or (g.plus_one_status='approved_unnamed' and nullif(btrim(data->>'plus_one_name'),'') is null)) then
      raise exception using errcode='P0001',message='RSVP_PLUS_ONE';
    end if;
    if coalesce((data->>'children_attending_count')::integer,0) not between 0 and coalesce(g.approved_additional_children,0) then
      raise exception using errcode='P0001',message='RSVP_CHILDREN';
    end if;
    if response_status='attending' and not v_draft and cfg.require_meal_choices is true and
       (nullif(btrim(data->>'meal_choice'),'') is null or
        (jsonb_typeof(cfg.meal_options)='array' and jsonb_array_length(cfg.meal_options)>0 and not(cfg.meal_options ? (data->>'meal_choice')))) then
      raise exception using errcode='P0001',message='RSVP_MEAL';
    end if;
    if data ? 'custom_answers' then
      if jsonb_typeof(data->'custom_answers') <> 'array' or jsonb_array_length(data->'custom_answers')>100 then raise exception using errcode='P0001',message='RSVP_INVALID'; end if;
      if cfg.rsvp_questions_locked_after is not null and cfg.rsvp_questions_locked_after<=ts and jsonb_array_length(data->'custom_answers')>0 then
        raise exception using errcode='P0001',message='RSVP_QUESTIONS_LOCKED';
      end if;
      if exists(select 1 from jsonb_array_elements(data->'custom_answers') a where nullif(btrim(a->>'question_key'),'') is null)
        or exists(select 1 from jsonb_array_elements(data->'custom_answers') a group by a->>'question_key' having count(*)>1) then
        raise exception using errcode='P0001',message='RSVP_INVALID';
      end if;
    end if;
    if data ? 'event_responses' then
      if jsonb_typeof(data->'event_responses') <> 'array' or jsonb_array_length(data->'event_responses')>100 then raise exception using errcode='P0001',message='RSVP_INVALID'; end if;
      if exists(select 1 from jsonb_array_elements(data->'event_responses') a group by a->>'event_id' having count(*)>1) then raise exception using errcode='P0001',message='RSVP_INVALID'; end if;
      for evt in select value from jsonb_array_elements(data->'event_responses') order by value->>'event_id' loop
        eventid := (evt->>'event_id')::uuid;
        select * into ev from public.wedding_events where id=eventid and wedding_id=w for share;
        if not found or ev.status not in ('active','published') or ev.visibility not in ('public','invitation_holders','included_guests','reveal_on_date')
          or (ev.visibility='reveal_on_date' and (ev.reveal_at is null or ev.reveal_at>ts))
          or coalesce(evt->>'attendance_status','') not in ('attending','not_attending','maybe','pending') then
          raise exception using errcode='P0001',message='RSVP_EVENT_FORBIDDEN';
        end if;
        perform 1 from public.wedding_event_audiences where wedding_id=w and event_id=eventid for share;
        select count(*)>0, coalesce(bool_or((a.audience_type='invitation' and a.invitation_id=i) or (a.audience_type='guest' and a.guest_id=gid) or (a.audience_type='household' and a.household_id=g.household_id)),false)
          into has_audience,matches_audience from public.wedding_event_audiences a where a.wedding_id=w and a.event_id=eventid;
        event_allowed := case ev.event_type when 'ceremony' then rec.ceremony_included when 'reception' then rec.reception_included when 'evening' then rec.evening_included when 'welcome' then rec.welcome_event_included when 'day_after' then rec.day_after_event_included else matches_audience end;
        if event_allowed is not true or (has_audience and not matches_audience) then raise exception using errcode='P0001',message='RSVP_EVENT_FORBIDDEN'; end if;
        if nullif(evt->>'meal_option_id','') is not null and (jsonb_typeof(cfg.meal_options) is distinct from 'array' or not(cfg.meal_options ? (evt->>'meal_option_id'))) then raise exception using errcode='P0001',message='RSVP_MEAL'; end if;
      end loop;
    end if;
    snapshot := snapshot || jsonb_build_object(gid::text,jsonb_build_object('response_status',response_status,'events',flags,'plus_one',case when coalesce((data->>'plus_one_confirmed')::boolean,false) then coalesce(data->>'plus_one_name','confirmed') else 'none' end,'meal',coalesce(data->>'meal_choice','none'),'dietary',coalesce(data->'structured_dietary',jsonb_build_object('preference',data->>'dietary_requirements')),'accessibility',coalesce(data->'structured_accessibility',jsonb_build_object('notes',data->>'accessibility_notes')),'transport',coalesce(data->>'transport_status','unspecified'),'accommodation',coalesce(data->>'accommodation_status','unspecified')));
  end loop;

  select * into sub from public.rsvp_submissions where wedding_id=w and invitation_id=i and submitted_by_guest_id=p_submitter for update;
  if found then
    is_update := not v_draft and (sub.submitted_at is not null or sub.status in ('submitted','updated'));
    rev := coalesce(sub.revision,1) + case when v_draft then 0 else 1 end;
    update public.rsvp_submissions set status=case when v_draft then 'draft' when is_update then 'updated' else 'submitted' end,
      is_draft=v_draft, revision=rev,is_late=v_late,
      submitted_at=case when v_draft then sub.submitted_at else ts end,updated_at=ts
      where id=sub.id;
  else
    rev := 1;
    insert into public.rsvp_submissions(wedding_id,invitation_id,submitted_by_guest_id,status,is_draft,revision,is_late,started_at,submitted_at)
      values(w,i,p_submitter,case when v_draft then 'draft' else 'submitted' end,v_draft,rev,v_late,ts,case when v_draft then null else ts end)
      returning * into sub;
  end if;
  if not v_draft then
    insert into public.rsvp_response_revisions(wedding_id,invitation_id,submission_id,revision_number,snapshot_data,change_summary)
      values(w,i,sub.id,rev,snapshot,case when is_update then 'RSVP response updated' else 'RSVP response submitted' end);
  end if;

  for gid,data in select key::uuid,value from jsonb_each(p_guest_responses) order by key::uuid loop
    select * into g from public.guests where id=gid and wedding_id=w;
    select * into rec from public.invitation_recipients where wedding_id=w and invitation_id=i and guest_id=gid;
    response_status := data->>'response_status';
    if response_status='not_attending' then
      data := data || '{"ceremony_attending":false,"reception_attending":false,"evening_attending":false,"welcome_attending":false,"day_after_attending":false,"event_responses":[],"plus_one_confirmed":false,"plus_one_name":null,"children_attending_count":0,"children_names":null}';
    end if;
    select r.submitted_at into old_submitted from public.rsvp_responses r where r.wedding_id=w and r.invitation_id=i and r.guest_id=gid for update;
    submitted_time := case when v_draft then old_submitted else coalesce(old_submitted,ts) end;
    insert into public.rsvp_responses(wedding_id,invitation_id,guest_id,submission_id,response_status,
       ceremony_attending,reception_attending,evening_attending,welcome_attending,day_after_attending,
       plus_one_confirmed,plus_one_name,children_attending_count,children_names,meal_choice,dietary_requirements,allergy_notes,accessibility_notes,
       transport_status,accommodation_status,song_request,message_to_couple,updated_at,is_draft,submitted_at)
    values(w,i,gid,sub.id,response_status,coalesce((data->>'ceremony_attending')::boolean,false),coalesce((data->>'reception_attending')::boolean,false),
       coalesce((data->>'evening_attending')::boolean,false),coalesce((data->>'welcome_attending')::boolean,false),coalesce((data->>'day_after_attending')::boolean,false),
       coalesce((data->>'plus_one_confirmed')::boolean,false),nullif(data->>'plus_one_name',''),coalesce((data->>'children_attending_count')::integer,0),
       nullif(data->>'children_names',''),nullif(data->>'meal_choice',''),nullif(data->>'dietary_requirements',''),nullif(data->>'allergy_notes',''),nullif(data->>'accessibility_notes',''),
       nullif(data->>'transport_status',''),nullif(data->>'accommodation_status',''),nullif(data->>'song_request',''),nullif(data->>'message_to_couple',''),ts,v_draft,submitted_time)
    on conflict(wedding_id,invitation_id,guest_id) do update set submission_id=excluded.submission_id,response_status=excluded.response_status,
       ceremony_attending=excluded.ceremony_attending,reception_attending=excluded.reception_attending,evening_attending=excluded.evening_attending,welcome_attending=excluded.welcome_attending,day_after_attending=excluded.day_after_attending,
       plus_one_confirmed=excluded.plus_one_confirmed,plus_one_name=excluded.plus_one_name,children_attending_count=excluded.children_attending_count,children_names=excluded.children_names,
       meal_choice=excluded.meal_choice,dietary_requirements=excluded.dietary_requirements,allergy_notes=excluded.allergy_notes,accessibility_notes=excluded.accessibility_notes,
       transport_status=excluded.transport_status,accommodation_status=excluded.accommodation_status,song_request=excluded.song_request,message_to_couple=excluded.message_to_couple,updated_at=excluded.updated_at,is_draft=excluded.is_draft,submitted_at=excluded.submitted_at
    returning id into rid;
    responses := responses || jsonb_build_object(gid::text,rid);
    if data ? 'custom_answers' and (cfg.rsvp_questions_locked_after is null or cfg.rsvp_questions_locked_after>ts) then
      delete from public.rsvp_custom_answers where response_id=rid and wedding_id=w;
      for answer in select value from jsonb_array_elements(data->'custom_answers') loop
        insert into public.rsvp_custom_answers(wedding_id,invitation_id,response_id,question_key,question_label,answer,answer_type)
          values(w,i,rid,answer->>'question_key',answer->>'question_label',answer->>'answer',answer->>'answer_type');
      end loop;
    end if;
    if not v_draft and response_status='not_attending' then
      update public.rsvp_event_responses set attendance_status='not_attending',meal_option_id=null,submission_id=sub.id,updated_at=ts where wedding_id=w and invitation_id=i and guest_id=gid;
    elsif data ? 'event_responses' then
      delete from public.rsvp_event_responses where wedding_id=w and invitation_id=i and guest_id=gid;
      for evt in select value from jsonb_array_elements(data->'event_responses') loop
        insert into public.rsvp_event_responses(wedding_id,invitation_id,submission_id,guest_id,event_id,attendance_status,meal_option_id,updated_at)
          values(w,i,sub.id,gid,(evt->>'event_id')::uuid,evt->>'attendance_status',nullif(evt->>'meal_option_id',''),ts);
      end loop;
    end if;
    if not v_draft then
      update public.guests set rsvp_status=case response_status when 'attending' then 'accepted' when 'not_attending' then 'declined' else 'pending' end,updated_at=ts where id=gid and wedding_id=w;
      if coalesce((data->>'plus_one_confirmed')::boolean,false) and nullif(btrim(data->>'plus_one_name'),'') is not null and g.plus_one_status='approved_unnamed' and g.named_plus_one_guest_id is null then
        insert into public.guests(wedding_id,full_name,guest_type,rsvp_status,relationship_label,plus_one_allowed,approved_additional_children,status,household_id)
          values(w,btrim(data->>'plus_one_name'),'plus_one','accepted','Plus-one of '||g.full_name,false,0,'active',g.household_id) returning id into plusid;
        update public.guests set plus_one_name=btrim(data->>'plus_one_name'),plus_one_status='confirmed',named_plus_one_guest_id=plusid,updated_at=ts where id=gid and wedding_id=w;
        insert into public.invitation_recipients(wedding_id,invitation_id,guest_id,recipient_role,ceremony_included,reception_included,evening_included,welcome_event_included,day_after_event_included,plus_one_allowed)
          values(w,i,plusid,'plus_one',coalesce(rec.ceremony_included,false),coalesce(rec.reception_included,false),coalesce(rec.evening_included,false),coalesce(rec.welcome_event_included,false),coalesce(rec.day_after_event_included,false),false);
      end if;
    end if;
  end loop;
  insert into public.guest_portal_activity(wedding_id,invitation_id,session_id,actor_type,event_type,summary)
    values(w,i,s.id,'guest',case when v_draft then 'rsvp_draft_saved' when is_update then 'rsvp_updated' else 'rsvp_submitted' end,
      case when v_draft then 'RSVP draft saved' when is_update then 'RSVP response updated (revision '||rev||')' when v_late then 'RSVP response submitted (late)' else 'RSVP response submitted (on time)' end);
  result := jsonb_build_object('success',true,'message',case when v_draft then 'Your draft has been saved.' when is_update then 'Your RSVP has been updated. Thank you!' else 'Thank you! Your RSVP has been received.' end,'submission_id',sub.id,'revision',rev,'is_update',is_update,'is_late',v_late,'response_ids',responses);
  if k is not null then
    insert into public.rsvp_commit_receipts(wedding_id,invitation_id,request_key_hash,payload_hash,result)
      values(w,i,k,payload_hash,result);
  end if;
  return result;
end;
$$;
revoke all on function public.commit_guest_rsvp(text,uuid,uuid,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.commit_guest_rsvp(text,uuid,uuid,jsonb,boolean) to service_role;
commit;
