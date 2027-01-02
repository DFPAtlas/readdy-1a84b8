-- BT-08: organiser notes are private even on a shared timeline row.
-- Existing row-level membership, entitlement and write policies remain in force.
-- Coordinate website client rollout: wildcard reads are deliberately disallowed.
revoke select on public.wedding_timeline_items from public, anon, authenticated;
revoke select (internal_notes) on public.wedding_timeline_items from public, anon, authenticated;
grant select (id,wedding_id,timeline_date,title,category,start_at,end_at,duration_min,description,location,wedding_event_id,supplier_id,assigned_user_id,responsible_contact,shared_notes,visibility,status,priority,sort_order,created_at,updated_at) on public.wedding_timeline_items to authenticated;

-- The privileged function lives in the unexposed schema and independently
-- checks active editor membership and the wedding-day entitlement.
create function vowora_private.timeline_internal_notes(p_wedding_id uuid)
returns table(id uuid, internal_notes text)
language sql stable security definer set search_path = ''
as $$
  select t.id, t.internal_notes from public.wedding_timeline_items t
  where t.wedding_id = p_wedding_id
    and auth.uid() is not null
    and public.has_wedding_role(p_wedding_id, array['owner','partner','planner']::text[])
    and vowora_private.member_feature(p_wedding_id, 'weddingDay')
$$;
revoke all on function vowora_private.timeline_internal_notes(uuid) from public, anon;
grant execute on function vowora_private.timeline_internal_notes(uuid) to authenticated;

create function public.get_wedding_timeline_internal_notes(p_wedding_id uuid)
returns table(id uuid, internal_notes text)
language sql stable security invoker set search_path = ''
as $$
  select * from vowora_private.timeline_internal_notes(p_wedding_id)
$$;
revoke all on function public.get_wedding_timeline_internal_notes(uuid) from public, anon;
grant execute on function public.get_wedding_timeline_internal_notes(uuid) to authenticated;
