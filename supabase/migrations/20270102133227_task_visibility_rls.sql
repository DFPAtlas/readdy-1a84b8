-- BT-03 / BT-08: enforce the native row visibility contract at the database.
-- Restrictive policies intersect the existing membership and entitlement policies.
-- No additional access is granted. NULL/unknown visibility is editor-only.
create policy task_visibility_guard on public.wedding_tasks
  as restrictive for all to authenticated
  using (public.is_platform_admin() or public.has_wedding_role(wedding_id, array['owner','partner','planner']::text[])
    or (public.has_wedding_role(wedding_id, array['collaborator','viewer']::text[])
        and (visibility = 'public' or (visibility = 'private' and
             (assigned_to = (select auth.uid()) or created_by = (select auth.uid()))))))
  with check (public.is_platform_admin() or public.has_wedding_role(wedding_id, array['owner','partner','planner']::text[])
    or (public.has_wedding_role(wedding_id, array['collaborator','viewer']::text[])
        and (visibility = 'public' or (visibility = 'private' and
             (assigned_to = (select auth.uid()) or created_by = (select auth.uid()))))));

create policy task_item_parent_visibility_guard on public.wedding_task_items
  as restrictive for all to authenticated
  using (exists (select 1 from public.wedding_tasks t
    where t.id = wedding_task_items.task_id and t.wedding_id = wedding_task_items.wedding_id))
  with check (exists (select 1 from public.wedding_tasks t
    where t.id = wedding_task_items.task_id and t.wedding_id = wedding_task_items.wedding_id));

-- Editors keep access to historical activity (including deleted-task entries).
-- Other members can see or modify activity only for a visible parent task.
create policy task_activity_parent_visibility_guard on public.task_activity_log
  as restrictive for all to authenticated
  using (public.is_platform_admin() or public.has_wedding_role(wedding_id, array['owner','partner','planner']::text[]) or exists (select 1 from public.wedding_tasks t
    where t.id = task_activity_log.task_id and t.wedding_id = task_activity_log.wedding_id))
  with check (public.is_platform_admin() or public.has_wedding_role(wedding_id, array['owner','partner','planner']::text[]) or exists (select 1 from public.wedding_tasks t
    where t.id = task_activity_log.task_id and t.wedding_id = task_activity_log.wedding_id));

create policy timeline_visibility_guard on public.wedding_timeline_items
  as restrictive for select to authenticated
  using (public.is_platform_admin() or public.has_wedding_role(wedding_id, array['owner','partner','planner']::text[])
    or (visibility = 'guest' and public.has_wedding_role(wedding_id, array['collaborator','viewer']::text[]))
    or (visibility = 'collaborator' and public.has_wedding_role(wedding_id, array['collaborator']::text[])));
