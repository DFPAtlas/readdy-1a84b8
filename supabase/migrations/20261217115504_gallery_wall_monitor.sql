-- Vowora: simpler wedding-day photo flow + dedicated wall monitor
-- 1) New setting: clean photos from the shared QR link can post automatically.
-- 2) New weddings default to "approved photos go on the wall".
-- 3) Wall monitor link: one private link per wedding for the person moderating on the day.

alter table public.gallery_moderation_rules
  add column if not exists auto_post_shared_uploads boolean not null default false;
alter table public.gallery_moderation_rules
  alter column auto_add_to_wall set default true;

-- ── Wall monitor link (same pattern as gallery_shared_upload_links) ─────────
create table if not exists public.gallery_wall_monitor_links (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null unique references public.weddings(id) on delete cascade,
  token text not null unique,
  monitor_name text check (monitor_name is null or char_length(monitor_name) <= 80),
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  rotated_at timestamptz
);
alter table public.gallery_wall_monitor_links enable row level security;

create or replace function vowora_private.gallery_wall_monitor_link_guard() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
  new.token:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 elsif current_setting('vowora.rotating_monitor_link',true)='on' then
  new.token:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
  new.rotated_at:=now();
  -- a new link signs out every phone that used the old one
  delete from public.gallery_wall_monitor_devices where wedding_id=new.wedding_id;
 else
  new.token:=old.token; new.id:=old.id; new.rotated_at:=old.rotated_at;
  if new.wedding_id is distinct from old.wedding_id then raise exception 'Wedding cannot be reassigned' using errcode='42501'; end if;
 end if;
 new.updated_at:=now();
 return new;
end $$;
revoke all on function vowora_private.gallery_wall_monitor_link_guard() from public,anon,authenticated,service_role;
drop trigger if exists guard_token on public.gallery_wall_monitor_links;
create trigger guard_token before insert or update on public.gallery_wall_monitor_links
  for each row execute function vowora_private.gallery_wall_monitor_link_guard();
drop trigger if exists enforce_subscription on public.gallery_wall_monitor_links;
create trigger enforce_subscription before insert or update on public.gallery_wall_monitor_links
  for each row execute function vowora_private.enforce_wedding_entitlement();

drop policy if exists scoped_read on public.gallery_wall_monitor_links;
drop policy if exists scoped_insert on public.gallery_wall_monitor_links;
drop policy if exists scoped_update on public.gallery_wall_monitor_links;
drop policy if exists scoped_delete on public.gallery_wall_monitor_links;
create policy scoped_read on public.gallery_wall_monitor_links for select to authenticated
  using (public.has_wedding_role(wedding_id,array['owner','partner','planner']));
create policy scoped_insert on public.gallery_wall_monitor_links for insert to authenticated
  with check (public.has_wedding_role(wedding_id,array['owner','partner','planner']));
create policy scoped_update on public.gallery_wall_monitor_links for update to authenticated
  using (public.has_wedding_role(wedding_id,array['owner','partner','planner']))
  with check (public.has_wedding_role(wedding_id,array['owner','partner','planner']));
create policy scoped_delete on public.gallery_wall_monitor_links for delete to authenticated
  using (public.has_wedding_role(wedding_id,array['owner','partner','planner']));
drop policy if exists subscription_read on public.gallery_wall_monitor_links;
drop policy if exists subscription_insert on public.gallery_wall_monitor_links;
drop policy if exists subscription_update on public.gallery_wall_monitor_links;
drop policy if exists subscription_delete on public.gallery_wall_monitor_links;
create policy subscription_read on public.gallery_wall_monitor_links as restrictive for select to authenticated
  using (public.is_platform_admin() or vowora_private.member_feature(wedding_id,'gallery'));
create policy subscription_insert on public.gallery_wall_monitor_links as restrictive for insert to authenticated
  with check (vowora_private.member_feature(wedding_id,'gallery'));
create policy subscription_update on public.gallery_wall_monitor_links as restrictive for update to authenticated
  using (vowora_private.member_feature(wedding_id,'gallery')) with check (vowora_private.member_feature(wedding_id,'gallery'));
create policy subscription_delete on public.gallery_wall_monitor_links as restrictive for delete to authenticated
  using (vowora_private.member_feature(wedding_id,'gallery'));
revoke all on public.gallery_wall_monitor_links from anon;

create or replace function public.rotate_gallery_wall_monitor_link(p_wedding_id uuid) returns text
language plpgsql set search_path='' as $$
declare new_token text;
begin
 perform set_config('vowora.rotating_monitor_link','on',true);
 update public.gallery_wall_monitor_links set enabled=enabled where wedding_id=p_wedding_id returning token into new_token;
 perform set_config('vowora.rotating_monitor_link','off',true);
 if new_token is null then raise exception 'No wall monitor link to replace' using errcode='P0002'; end if;
 return new_token;
end $$;
revoke all on function public.rotate_gallery_wall_monitor_link(uuid) from public,anon;
grant execute on function public.rotate_gallery_wall_monitor_link(uuid) to authenticated;

-- Phones registered by the wall monitor for push alerts (web push now, native app later).
-- Only the wall-monitor Edge Function (service role) reads or writes this.
create table if not exists public.gallery_wall_monitor_devices (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null references public.weddings(id) on delete cascade,
  platform text not null check (platform in ('web','ios','android','expo')),
  push_token text not null check (char_length(push_token) <= 4096),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  unique (wedding_id, push_token)
);
alter table public.gallery_wall_monitor_devices enable row level security;
revoke all on public.gallery_wall_monitor_devices from anon, authenticated;

-- ── Scanner: let clean QR-link photos post when the couple has opted in ─────
-- Identical to the previous version except the "auto" line.
create or replace function public.record_gallery_scan(p_asset_id uuid, p_verdict text, p_labels jsonb default '[]'::jsonb, p_score numeric default null, p_model text default null, p_reason text default null)
returns text language plpgsql security definer set search_path='' as $$
declare a public.gallery_assets; r public.gallery_moderation_rules; undecided boolean; auto boolean; final text;
begin
 if p_verdict not in ('clean','flagged','error') then raise exception 'Unknown verdict' using errcode='22023'; end if;
 select * into a from public.gallery_assets where id=p_asset_id for update;
 if not found or a.scan_status<>'claimed' then return 'ignored'; end if;
 perform set_config('vowora.recording_scan','on',true);
 undecided:=a.moderation_status in ('pending','scanning','uploading','processing','awaiting_review');
 if p_verdict='error' then
  update public.gallery_assets set
   scan_status=case when scan_attempts>=3 then 'failed' else 'queued' end,
   moderation_status=case when scan_attempts>=3 and undecided then 'awaiting_review' else moderation_status end,
   moderation_ai_label=case when scan_attempts>=3 then coalesce(moderation_ai_label,'Not checked') else moderation_ai_label end,
   updated_at=now()
  where id=p_asset_id returning moderation_status into final;
  return final;
 end if;
 select * into r from public.gallery_moderation_rules where wedding_id=a.wedding_id;
 auto:=p_verdict='clean' and undecided and found and (
   (r.manual_approval_required is false and a.uploaded_by_invitation_id is not null)
   or (r.auto_post_shared_uploads is true and a.source_type='guest' and a.uploaded_by_invitation_id is null)
 );
 update public.gallery_assets set
  scan_status='done', scan_claimed_at=null,
  scan_score=p_score,
  scan_labels=coalesce(p_labels,'[]'::jsonb),
  scanned_by=left(coalesce(nullif(p_model,''),'tron'),120),
  moderation_scanned_at=now(),
  moderation_ai_label=case when p_verdict='clean' then 'No issues found'
   else left('Flagged: '||coalesce((select string_agg(value,', ') from jsonb_array_elements_text(case when jsonb_typeof(p_labels)='array' then p_labels else '[]'::jsonb end) value),'needs review'),120) end,
  moderation_reason=case when p_verdict='flagged' then left(coalesce(nullif(p_reason,''),'Flagged by the automatic safety check'),300) else moderation_reason end,
  moderation_status=case when not undecided then moderation_status when p_verdict='flagged' then 'held' when auto then 'approved' else 'awaiting_review' end,
  moderation_updated_by=case when undecided then 'tron' else moderation_updated_by end,
  moderation_updated_at=case when undecided then now() else moderation_updated_at end,
  publication_status=case when auto then 'published' else publication_status end,
  published_at=case when auto then now() else published_at end,
  wall_visible=case when auto and r.auto_add_to_wall and vowora_private.has_feature(a.wedding_id,'weddingDay') then true else wall_visible end,
  wall_added_at=case when auto and r.auto_add_to_wall and vowora_private.has_feature(a.wedding_id,'weddingDay') then now() else wall_added_at end,
  updated_at=now()
 where id=p_asset_id returning moderation_status into final;
 return final;
end $$;
revoke all on function public.record_gallery_scan(uuid,text,jsonb,numeric,text,text) from public,anon,authenticated;
grant execute on function public.record_gallery_scan(uuid,text,jsonb,numeric,text,text) to service_role;
