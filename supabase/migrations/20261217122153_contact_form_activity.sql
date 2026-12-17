-- Rate limiting for the public contact form (contact-submit Edge Function).
-- Stores only a hashed device fingerprint and the outcome; no names, emails or messages.
create table if not exists public.contact_form_activity (
  id uuid primary key default gen_random_uuid(),
  fingerprint text not null,
  outcome text not null,
  created_at timestamptz not null default now()
);
alter table public.contact_form_activity enable row level security;
revoke all on public.contact_form_activity from anon, authenticated;
create index if not exists contact_form_activity_rate_idx on public.contact_form_activity(fingerprint, created_at);
create index if not exists contact_form_activity_created_idx on public.contact_form_activity(created_at);
