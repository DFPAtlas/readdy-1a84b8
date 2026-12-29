# Vowora RLS Matrix

## Summary

Every wedding-scoped table enforces role-based Row Level Security. Live policies come from `supabase/migrations/20261010130800_access_boundaries.sql`, with later table-specific overrides. Guest, invitation and RSVP rows are readable only by owner, partner and planner. Collaborators and viewers cannot read that guest personal data. Anonymous/public access to private wedding data is denied. This update corrects those guest personal-data reads against the live SQL. Some older non-guest rows still use the earlier `edit-role` label.

## Helper Functions

| Function | Returns | Logic |
|----------|---------|-------|
| `has_wedding_role(uuid, text[])` | boolean | `auth.uid()` has an active membership for the wedding and a role in the given list. A planner membership also requires the wedding’s effective plan to be luxury. |
| `is_wedding_member(uuid)` | boolean | Active membership with role owner, partner, planner, collaborator or viewer |

All functions use `auth.uid()` internally — no caller-supplied user ID accepted. Live table policies call `has_wedding_role`, not the earlier Prompt 4 helpers `can_view_wedding` / `can_edit_wedding`.

## Role Baseline

| Role | View | Edit | Guests | Invitations | Budget | Seating | Travel | Gallery | Members | Delete Wedding |
|------|------|------|--------|-------------|--------|---------|--------|---------|---------|---------------|
| owner | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| partner | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| planner | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| collaborator | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| viewer | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |

Planner guest, invitation and RSVP access also requires the luxury plan, because `has_wedding_role` withholds planner rights on lower plans.

## Table Policy Matrix

Legend used below:

- **member**: owner, partner, planner, collaborator or viewer
- **planner+**: owner, partner or planner
- **owner/partner**: owner or partner only

### Wedding Core

| Table | RLS | Wedding FK | SELECT | INSERT | UPDATE | DELETE |
|-------|-----|-----------|--------|--------|--------|--------|
| weddings | ✅ | id (self) | member | denied | edit-role | denied |
| wedding_members | ✅ | wedding_id | member | owner-only | owner-only | owner-only |
| wedding_venues | ✅ | wedding_id | member | edit-role | edit-role | edit-role |
| wedding_elements | ✅ | wedding_id | member | edit-role | edit-role | denied |
| wedding_schedule | ✅ | wedding_id | member | edit-role | edit-role | edit-role |
| wedding_styleboard | ✅ | wedding_id | member | edit-role | edit-role | edit-role |
| wedding_events | ✅ | wedding_id | member | edit-role | edit-role | edit-role |
| wedding_budgets | ✅ | wedding_id | planner+ | planner+ | planner+ | planner+ |
| wedding_contacts | ✅ | wedding_id | member | edit-role | edit-role | edit-role |
| wedding_faqs | ✅ | wedding_id | member | edit-role | edit-role | edit-role |
| wedding_shuttles | ✅ | wedding_id | member | edit-role | edit-role | denied |
| wedding_local_places | ✅ | wedding_id | member | denied | denied | denied |
| wedding_event_audiences | ✅ | wedding_id | member | edit-role | edit-role | edit-role |

### Updates

| Table | RLS | Wedding FK | SELECT | INSERT | UPDATE | DELETE |
|-------|-----|-----------|--------|--------|--------|--------|
| wedding_updates | ✅ | wedding_id | member | edit-role | edit-role | edit-role |
| wedding_update_attachments | ✅ | wedding_id | member | edit-role | edit-role | edit-role |
| wedding_update_audiences | ✅ | wedding_id | member | edit-role | edit-role | edit-role |

### Guests

| Table | RLS | Wedding FK | SELECT | INSERT | UPDATE | DELETE |
|-------|-----|-----------|--------|--------|--------|--------|
| guests | ✅ | wedding_id | planner+ | planner+ | planner+ | planner+ |
| guest_households | ✅ | wedding_id | planner+ | planner+ | planner+ | planner+ |
| guest_tags | ✅ | wedding_id | member | planner+ | planner+ | planner+ |
| guest_tag_assignments | ✅ | wedding_id | member | planner+ | planner+ | planner+ |
| guest_relationships | ✅ | wedding_id | member | planner+ | planner+ | planner+ |
| guest_activity_log | ✅ | wedding_id | planner+ | planner+ | planner+ | planner+ |
| guest_import_jobs | ✅ | wedding_id | member | planner+ | planner+ | planner+ |

### Invitations & RSVP

| Table | RLS | Wedding FK | SELECT | INSERT | UPDATE | DELETE |
|-------|-----|-----------|--------|--------|--------|--------|
| invitations | ✅ | wedding_id | planner+ | planner+ | planner+ | planner+ |
| invitation_templates | ✅ | wedding_id | member | planner+ | planner+ | planner+ |
| invitation_recipients | ✅ | wedding_id | planner+ | planner+ | planner+ | planner+ |
| invitation_access_tokens | ✅ | wedding_id | planner+ | planner+ | planner+ | denied |
| invitation_activity_log | ✅ | wedding_id | planner+ | planner+ | planner+ | planner+ |
| invitation_access_activity | ✅ | wedding_id | owner/partner | planner+ | denied | denied |
| rsvp_submissions | ✅ | wedding_id | planner+ | planner+ | planner+ | planner+ |
| rsvp_responses | ✅ | wedding_id | planner+ | planner+ | planner+ | planner+ |
| rsvp_custom_answers | ✅ | wedding_id | planner+ | planner+ | planner+ | planner+ |
| rsvp_event_responses | ✅ | wedding_id | planner+ | planner+ | planner+ | planner+ |
| rsvp_response_revisions | ✅ | wedding_id | planner+ | planner+ | planner+ | planner+ |

### Budget

| Table | RLS | Wedding FK | SELECT | INSERT | UPDATE | DELETE |
|-------|-----|-----------|--------|--------|--------|--------|
| budget_categories | ✅ | wedding_id | planner+ | planner+ | planner+ | planner+ |
| budget_expenses | ✅ | wedding_id | planner+ | planner+ | planner+ | planner+ |
| budget_payments | ✅ | wedding_id | planner+ | planner+ | planner+ | planner+ |
| budget_scenarios | ✅ | wedding_id | planner+ | planner+ | planner+ | planner+ |
| budget_activity_log | ✅ | wedding_id | planner+ | planner+ | planner+ | planner+ |

### Seating

| Table | RLS | Wedding FK | SELECT | INSERT | UPDATE | DELETE |
|-------|-----|-----------|--------|--------|--------|--------|
| seating_plans | ✅ | wedding_id | member | edit-role | edit-role | edit-role |
| seating_tables | ✅ | wedding_id | member | edit-role | edit-role | edit-role |
| seating_assignments | ✅ | wedding_id | member | edit-role | edit-role | edit-role |
| seating_seats | ✅ | wedding_id | member | edit-role | edit-role | edit-role |
| seating_zones | ✅ | wedding_id | member | edit-role | edit-role | edit-role |
| seating_room_objects | ✅ | wedding_id | member | edit-role | edit-role | edit-role |
| seating_background_assets | ✅ | wedding_id | member | edit-role | edit-role | edit-role |
| seating_groups | ✅ | wedding_id | member | edit-role | edit-role | edit-role |
| seating_group_members | ✅ | wedding_id | member | edit-role | edit-role | edit-role |
| seating_rules | ✅ | wedding_id | member | edit-role | edit-role | edit-role |
| seating_conflicts | ✅ | wedding_id | member | edit-role | edit-role | edit-role |
| seating_plan_versions | ✅ | wedding_id | member | edit-role | edit-role | edit-role |
| seating_assistant_proposals | ✅ | wedding_id | member | edit-role | edit-role | edit-role |
| seating_proposal_assignments | ✅ | wedding_id | member | edit-role | edit-role | edit-role |
| seating_publications | ✅ | wedding_id | member | edit-role | edit-role | denied |
| seating_export_jobs | ✅ | wedding_id | member | edit-role | edit-role | denied |
| seating_report_templates | ✅ | wedding_id | member | edit-role | edit-role | denied |
| seating_lookup_codes | ✅ | wedding_id | member | edit-role | edit-role | denied |
| seating_lookup_activity | ✅ | wedding_id | member | edit-role | denied | denied |
| seating_activity_log | ✅ | wedding_id | member | edit-role | edit-role | edit-role |

### Gallery & Registry

| Table | RLS | Wedding FK | SELECT | INSERT | UPDATE | DELETE |
|-------|-----|-----------|--------|--------|--------|--------|
| gallery_albums | ✅ | wedding_id | member | denied | denied | denied |
| gallery_assets | ✅ | wedding_id | member | denied | denied | denied |
| gallery_asset_derivatives | ✅ | wedding_id | member | denied | denied | denied |
| gallery_album_audiences | ✅ | wedding_id | member | denied | denied | denied |
| gallery_album_read_state | ✅ | wedding_id | member | member | member | member |
| gallery_favourites | ✅ | wedding_id | member | member | denied | member |
| gallery_reports | ✅ | wedding_id | denied | member | denied | denied |
| gallery_upload_settings | ✅ | wedding_id | member | denied | denied | denied |
| gift_registries | ✅ | wedding_id | member | denied | denied | denied |
| gift_registry_items | ✅ | wedding_id | member | denied | denied | denied |
| gift_contributions | ✅ | wedding_id | member | denied | denied | denied |
| gift_contribution_events | ✅ | wedding_id | member | denied | denied | denied |
| gift_item_reservations | ✅ | wedding_id | member | denied | denied | denied |

### Travel, Guest Portal & Activity

| Table | RLS | Wedding FK | SELECT | INSERT | UPDATE | DELETE |
|-------|-----|-----------|--------|--------|--------|--------|
| guest_travel_plans | ✅ | wedding_id | planner+ | planner+ | planner+ | planner+ |
| guest_saved_travel_locations | ✅ | wedding_id | member | planner+ | planner+ | planner+ |
| travel_shuttle_requests | ✅ | wedding_id | member | planner+ | planner+ | planner+ |
| travel_location_event_links | ✅ | wedding_id | member | planner+ | planner+ | planner+ |
| guest_access_sessions | ✅ | wedding_id | owner/partner | denied | denied | denied |
| guest_portal_settings | ✅ | wedding_id | member | planner+ | planner+ | planner+ |
| guest_portal_activity | ✅ | wedding_id | owner/partner | denied | denied | denied |
| guest_notification_preferences | ✅ | wedding_id | planner+ | planner+ | planner+ | planner+ |
| guest_update_state | ✅ | wedding_id | member | planner+ | planner+ | planner+ |
| guest_questions | ✅ | wedding_id | planner+ | planner+ | planner+ | planner+ |
| question_activity | ✅ | via faq_id/question_id | member | planner+ | planner+ | planner+ |
| guest_calendar_activity | ✅ | wedding_id | member | planner+ | planner+ | planner+ |
| guest_consent_records | ✅ | wedding_id | planner+ | planner+ | planner+ | planner+ |
| guest_seating_activity | ✅ | wedding_id | member | denied | denied | denied |
| update_read_states | ✅ | wedding_id | member | member | member | denied |

### Privacy & Profile

| Table | RLS | Wedding FK | SELECT | INSERT | UPDATE | DELETE |
|-------|-----|-----------|--------|--------|--------|--------|
| privacy_requests | ✅ | wedding_id | owner/partner | denied | denied | denied |
| profile_change_records | ✅ | wedding_id | planner+ | planner+ | planner+ | planner+ |

### Profiles (Non-wedding-scoped)

| Table | RLS | SELECT | INSERT | UPDATE | DELETE |
|-------|-----|--------|--------|--------|--------|
| profiles | ✅ | own only (auth.uid() = id) | own only | own only | denied |

## Tables NOT Touched (Readdy Shop Feature)

- product_categories, product_items, product_variants, product_skus, product_custom_fields, product_custom_values
- order_headers, order_items

## Guest/Public Access

Currently fully denied on all wedding-scoped tables. Guest portal access must use Edge Functions with server-side token validation (deferred to later prompt).

## Fixed UUID References

- The fixed UUID `00000000-0000-0000-0000-000000000001` has been removed from all RLS policies.
- Only remaining reference is in `supabase/functions/seed-demo-data/index.ts` (dev-only seed function).

## Storage Policies

Existing buckets: `public`, `private`. No wedding-scoped storage policies exist. Storage path convention recommended: `weddings/{wedding_id}/{category}/{object_id}/{filename}`. Deferred to storage prompt.

## Edge Functions

Audit deferred to dedicated prompt. Known functions: seed-demo-data, guest-settings-interact, guest-question-interact, guest-update-interact, guest-gallery-interact, guest-gallery-upload, save-travel-plan, guest-travel, submit-rsvp, guest-portal-loader, validate-invitation.

## Last Updated

2026-12-28 — Guest, invitation and RSVP reads aligned with live `has_wedding_role` policies in `20261010130800_access_boundaries.sql`.