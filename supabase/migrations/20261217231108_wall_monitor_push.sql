-- Wall monitor push alerts (Vowora app).
-- When a guest photo or video starts waiting for the monitor's decision, the
-- database asks the wall-monitor-push Edge Function to beep the monitor's phone.
--
-- Setup outside this file (the value never lives in the repo): a Vault secret
-- "wall_monitor_push_secret" holding a long random string:
--   select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'wall_monitor_push_secret');
-- The trigger sends it; the function checks it with check_wall_monitor_push_secret.
-- Until it exists the trigger does nothing, so uploads are never blocked.

create extension if not exists pg_net with schema extensions;

-- Throttle: at most one alert per wedding every 20 seconds.
alter table public.gallery_wall_monitor_links
  add column if not exists last_push_at timestamptz;

create or replace function vowora_private.gallery_needs_monitor(p_status text, p_scan text, p_mime text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p_mime like 'image/%' or p_mime like 'video/%', false)
     and (p_status in ('held', 'awaiting_review') or (p_status = 'pending' and p_scan = 'skipped'));
$$;
revoke all on function vowora_private.gallery_needs_monitor(text, text, text) from public, anon, authenticated;

create or replace function vowora_private.notify_wall_monitor()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_secret text;
begin
  if not vowora_private.gallery_needs_monitor(new.moderation_status, new.scan_status, new.mime_type) then
    return null;
  end if;
  if tg_op = 'UPDATE' and vowora_private.gallery_needs_monitor(old.moderation_status, old.scan_status, old.mime_type) then
    return null; -- already waiting; it was announced when it started waiting
  end if;
  -- Only weddings with an active monitor link and at least one phone signed up.
  if not exists (
    select 1 from public.gallery_wall_monitor_links l
    join public.gallery_wall_monitor_devices d on d.wedding_id = l.wedding_id
    where l.wedding_id = new.wedding_id and l.enabled and d.platform in ('expo', 'ios', 'android')
  ) then
    return null;
  end if;

  begin
    select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'wall_monitor_push_secret' limit 1;
    if v_secret is null then return null; end if;
    perform net.http_post(
      url := 'https://fbtfomexfcwdwyxwcgot.supabase.co/functions/v1/wall-monitor-push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
      body := jsonb_build_object('wedding_id', new.wedding_id, 'asset_id', new.id),
      timeout_milliseconds := 5000
    );
  exception when others then
    -- Never let an alert problem stop a guest's upload or the scanner.
    raise warning 'notify_wall_monitor: %', sqlerrm;
  end;
  return null;
end $$;
revoke all on function vowora_private.notify_wall_monitor() from public, anon, authenticated;

drop trigger if exists notify_wall_monitor on public.gallery_assets;
create trigger notify_wall_monitor
  after insert or update of moderation_status, scan_status on public.gallery_assets
  for each row execute function vowora_private.notify_wall_monitor();

-- The push function checks the trigger's secret here, so it lives only in Vault.
create or replace function public.check_wall_monitor_push_secret(p_secret text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(length(p_secret) >= 32, false) and exists (
    select 1 from vault.decrypted_secrets
    where name = 'wall_monitor_push_secret' and decrypted_secret = p_secret
  );
$$;
revoke all on function public.check_wall_monitor_push_secret(text) from public, anon, authenticated;
grant execute on function public.check_wall_monitor_push_secret(text) to service_role;
