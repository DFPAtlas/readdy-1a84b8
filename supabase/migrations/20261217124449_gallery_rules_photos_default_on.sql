-- A rules row created by saving the wall settings used to default to photos_allowed = false,
-- which silently switched off QR photo uploads. Photos are on unless the couple turns them off.
alter table public.gallery_moderation_rules alter column photos_allowed set default true;
