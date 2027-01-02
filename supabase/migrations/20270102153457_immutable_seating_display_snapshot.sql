-- Only this checked, private entry point may create/disable publications.
-- Explicit membership AND subscription checks replace the caller's RLS on its narrowly scoped writes.
create function vowora_private.set_seating_publication_checked(
  p_wedding_id uuid, p_plan_id uuid, p_revision numeric, p_publish boolean,
  p_audience text, p_public_lookup boolean, p_publication_id uuid default null
) returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_plan public.seating_plans%rowtype;
  v_pub public.seating_publications%rowtype;
  v_version uuid;
  v_snapshot jsonb;
  v_next numeric;
  v_lookup boolean := p_audience = 'secure_portal' and coalesce(p_public_lookup, false);
begin
  if auth.uid() is null or not coalesce(public.has_wedding_role(p_wedding_id, array['owner','partner','planner']), false) then
    raise exception 'Seating publication requires wedding edit access';
  end if;
  if not coalesce(vowora_private.member_feature(p_wedding_id, 'seating'), false) then
    raise exception 'Seating publication requires seating entitlement';
  end if;
  select * into strict v_plan from public.seating_plans
    where id = p_plan_id and wedding_id = p_wedding_id and archived_at is null for update;
  if v_plan.revision is distinct from p_revision or p_publish is null then
    raise exception 'Reload this seating plan before continuing';
  end if;

  if p_publish then
    if v_plan.linked_event_id is not null and not exists (select 1 from public.wedding_events e where e.id=v_plan.linked_event_id and e.wedding_id=p_wedding_id) then
      raise exception 'Check linked event scope';
    end if;
    if p_audience is null or p_audience not in ('secure_portal','none') then
      raise exception 'Invalid seating audience';
    end if;
    if exists (select 1 from public.seating_publications where wedding_id = p_wedding_id
      and seating_plan_id = p_plan_id and status = 'published' and disabled_at is null) then
      raise exception 'Plan already published';
    end if;
    if exists (
      select 1 from public.guests g
      where g.wedding_id = p_wedding_id and g.status = 'active' and g.rsvp_status = 'accepted'
        and not exists (select 1 from public.seating_assignments a
          where a.wedding_id = p_wedding_id and a.plan_id = p_plan_id and a.guest_id = g.id)
    ) then raise exception 'Confirmed guests still need seats'; end if;
    if exists (
      select 1 from public.seating_assignments a
      left join public.seating_tables t on t.id = a.table_id and t.plan_id = a.plan_id
        and t.wedding_id = a.wedding_id and t.archived_at is null
      left join public.guests g on g.id = a.guest_id and g.wedding_id = a.wedding_id
      where a.plan_id = p_plan_id and a.wedding_id = p_wedding_id
        and (t.id is null or g.id is null or g.status <> 'active' or g.rsvp_status = 'declined')
    ) then raise exception 'Check assigned guests and tables'; end if;
    if exists (select 1 from public.seating_assignments where plan_id = p_plan_id
      and wedding_id = p_wedding_id group by guest_id having count(*) > 1) then
      raise exception 'Duplicate seating assignments';
    end if;
    -- Table-only assignments intentionally remain supported. A concrete seat
    -- must belong to the exact same wedding, plan and table and be usable.
    if exists (
      select 1 from public.seating_assignments a
      left join public.seating_seats s on s.id = a.seating_seat_id
        and s.wedding_id = a.wedding_id and s.seating_plan_id = a.plan_id
        and s.seating_table_id = a.table_id
      where a.plan_id = p_plan_id and a.wedding_id = p_wedding_id
        and a.seating_seat_id is not null
        and (s.id is null or s.seat_status is null
          or s.seat_status not in ('available','assigned','reserved')
          or s.seat_type = 'reserved_empty')
    ) then raise exception 'Check assigned seat scope and availability'; end if;
    if exists (
      select 1 from public.seating_assignments
      where plan_id = p_plan_id and wedding_id = p_wedding_id and seating_seat_id is not null
      group by seating_seat_id having count(*) > 1
    ) then raise exception 'Duplicate concrete seat assignments'; end if;
    if exists (
      select 1 from public.seating_tables t join public.seating_assignments a
        on a.table_id = t.id and a.plan_id = t.plan_id and a.wedding_id = t.wedding_id
      where t.plan_id = p_plan_id and t.wedding_id = p_wedding_id
      group by t.id, t.capacity having count(*) > coalesce(t.capacity, 0)
    ) then raise exception 'Table capacity exceeded'; end if;
    if exists (select 1 from public.seating_conflicts where wedding_id = p_wedding_id
      and seating_plan_id = p_plan_id and severity = 'critical' and status in ('open','reviewed')) then
      raise exception 'Resolve critical conflicts first';
    end if;

    select greatest(coalesce(v_plan.revision, 0), coalesce(max(version_number), 0)) + 1
      into v_next from public.seating_plan_versions
      where wedding_id = p_wedding_id and seating_plan_id = p_plan_id;
    select jsonb_build_object('action','publish','snapshot_version',2,'timestamp',now(),
        'assignments', coalesce((select jsonb_agg(jsonb_build_object('guest_id', a.guest_id,
          'table_id', a.table_id, 'seat_id', a.seating_seat_id,
          'table', case when t.id is null then null else jsonb_build_object('id',t.id,'table_number',t.table_number,'name',t.name,
            'shape',t.shape,'colour',t.colour,'capacity',t.capacity,'zone',t.zone) end,
          'seat', case when s.id is null then null else jsonb_build_object(
            'id',s.id,'seat_label',s.seat_label,'seat_number',s.seat_number) end)
          order by a.guest_id)
          from public.seating_assignments a
          left join public.seating_tables t on t.id=a.table_id and t.wedding_id=a.wedding_id
            and t.plan_id=a.plan_id and t.archived_at is null
          left join public.seating_seats s on s.id=a.seating_seat_id
            and s.wedding_id=a.wedding_id and s.seating_plan_id=a.plan_id and s.seating_table_id=a.table_id
          where a.plan_id=p_plan_id and a.wedding_id=p_wedding_id), '[]'::jsonb)) into v_snapshot;
    if exists (select 1 from jsonb_array_elements(v_snapshot->'assignments') as a(value)
        where value->'table' = 'null'::jsonb
          or (value->>'seat_id' is not null and value->'seat' = 'null'::jsonb)) then
      raise exception 'Check assigned seat scope and availability';
    end if;
    insert into public.seating_plan_versions
      (wedding_id, seating_plan_id, version_number, label, reason, source_revision, snapshot_data)
    values (p_wedding_id, p_plan_id, v_next, 'Published version ' || v_next, 'plan_published',
      v_plan.revision, v_snapshot::text)
    returning id into strict v_version;

    insert into public.seating_publications
      (wedding_id, seating_plan_id, seating_plan_version_id, linked_event_id, status,
       published_at, publication_revision, audience_settings, lookup_settings)
    values (p_wedding_id, p_plan_id, v_version, v_plan.linked_event_id, 'published', now(), v_next,
      jsonb_build_object('audience', p_audience, 'allow_public_lookup', v_lookup,
        'emergency_disable', p_audience = 'none'),
      jsonb_build_object('mode', case when v_lookup then 'name_code' else 'secure_portal' end,
        'reveal_table', p_audience <> 'none', 'reveal_seat', p_audience <> 'none', 'reveal_companions', false))
    returning * into strict v_pub;
    update public.seating_plans set status = 'published', is_published = true,
      published_at = now(), revision = v_next, updated_at = now()
      where id = p_plan_id and wedding_id = p_wedding_id returning * into strict v_plan;
  else
    update public.seating_publications set status = 'disabled', disabled_at = now(), updated_at = now()
      where id = p_publication_id and wedding_id = p_wedding_id and seating_plan_id = p_plan_id
        and status = 'published' and disabled_at is null returning * into strict v_pub;
    update public.seating_plans set status = 'working', is_published = false,
      is_working = true, published_at = null, updated_at = now()
      where id = p_plan_id and wedding_id = p_wedding_id returning * into strict v_plan;
  end if;
  insert into public.seating_activity_log(wedding_id, seating_plan_id, actor_user_id, action, summary)
    values (p_wedding_id, p_plan_id, auth.uid(),
      case when p_publish then 'plan_published' else 'plan_unpublished' end,
      case when p_publish then 'Plan published as revision ' || v_next else 'Publication disabled' end);
  return jsonb_build_object('plan', to_jsonb(v_plan), 'publication', case when p_publish then to_jsonb(v_pub) end);
end;
$$;
revoke all on function vowora_private.set_seating_publication_checked(uuid,uuid,numeric,boolean,text,boolean,uuid) from public, anon, authenticated;
grant execute on function vowora_private.set_seating_publication_checked(uuid,uuid,numeric,boolean,text,boolean,uuid) to authenticated;

-- Keep the existing public RPC interface; elevated code lives in a non-exposed schema.
create or replace function public.set_seating_publication(
  p_wedding_id uuid, p_plan_id uuid, p_revision numeric, p_publish boolean,
  p_audience text, p_public_lookup boolean, p_publication_id uuid default null
) returns jsonb language sql security invoker set search_path = '' as $$
  select vowora_private.set_seating_publication_checked(
    p_wedding_id,p_plan_id,p_revision,p_publish,p_audience,p_public_lookup,p_publication_id);
$$;
revoke all on function public.set_seating_publication(uuid,uuid,numeric,boolean,text,boolean,uuid) from public, anon, authenticated;
grant execute on function public.set_seating_publication(uuid,uuid,numeric,boolean,text,boolean,uuid) to authenticated;

-- Publications are read-only to clients; trusted server retention/aftercare
-- retains existing privileges. Trigger guards also survive broad grant refreshes.
revoke insert,update,delete,truncate,trigger on public.seating_publications from public,anon,authenticated;
revoke truncate,trigger on public.seating_plan_versions,public.seating_plans from public,anon,authenticated;

create function public.guard_seating_publication_write()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if current_user in ('anon','authenticated') then
    raise exception 'Use the seating publication RPC';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function public.guard_seating_publication_write() from public,anon,authenticated;
create trigger guard_seating_publication_write before insert or update or delete on public.seating_publications
for each row execute function public.guard_seating_publication_write();

-- Keep ordinary plan edits possible, but never permit a raw client to set or
-- clear publication state, move a published plan across scope, or archive/delete it.
create function public.guard_seating_plan_publication_state()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare old_published boolean; new_published boolean;
begin
  if current_user not in ('anon','authenticated') then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op <> 'INSERT' then
    old_published := coalesce(old.is_published,false) or coalesce(old.status='published',false) or old.published_at is not null;
  end if;
  if tg_op <> 'DELETE' then
    new_published := coalesce(new.is_published,false) or coalesce(new.status='published',false) or new.published_at is not null;
  end if;
  if tg_op = 'INSERT' then
    if new_published then raise exception 'Use the seating publication RPC'; end if;
  elsif tg_op = 'DELETE' then
    if old_published then raise exception 'Disable the seating publication first'; end if;
    return old;
  elsif (old_published or new_published) and
    (new.id,new.wedding_id,new.status,new.is_published,new.published_at,new.archived_at)
       is distinct from
    (old.id,old.wedding_id,old.status,old.is_published,old.published_at,old.archived_at)
  then raise exception 'Use the seating publication RPC'; end if;
  return new;
end;
$$;
revoke all on function public.guard_seating_plan_publication_state() from public,anon,authenticated;
create trigger guard_seating_plan_publication_state before insert or update or delete on public.seating_plans
for each row execute function public.guard_seating_plan_publication_state();

-- A snapshot remains immutable after publication is disabled. Label and
-- description edits may remain separate from the authoritative payload.
create function public.protect_published_seating_version()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.reason = 'plan_published' and current_user in ('anon','authenticated') then
      raise exception 'Published seating snapshot is immutable';
    end if;
    return old;
  end if;
  if new.reason = 'plan_published' and current_user in ('anon','authenticated') then
    if tg_op = 'INSERT' then raise exception 'Use the seating publication RPC'; end if;
    if old.reason is distinct from 'plan_published' then raise exception 'Use the seating publication RPC'; end if;
  end if;
  if tg_op = 'UPDATE' and old.reason = 'plan_published' and
    (new.id,new.wedding_id,new.seating_plan_id,new.version_number,new.reason,new.source_revision,new.snapshot_data)
    is distinct from
    (old.id,old.wedding_id,old.seating_plan_id,old.version_number,old.reason,old.source_revision,old.snapshot_data)
  then raise exception 'Published seating snapshot is immutable'; end if;
  return new;
end;
$$;
revoke all on function public.protect_published_seating_version() from public,anon,authenticated;
create trigger protect_published_seating_version before insert or update or delete on public.seating_plan_versions
for each row execute function public.protect_published_seating_version();
