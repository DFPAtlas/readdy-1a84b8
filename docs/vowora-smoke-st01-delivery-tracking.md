# ST-01 — production invitation delivery tracking

Status: **code path in place after PR #68; production relay configuration still required.**

This note replaces the 27 Dec 2026 recovery gate. That diagnosis found emails could send, while Vowora could not reliably show delivered, bounced or failed. Commit `ST-01: accept authenticated central delivery relay (#68)` added `vowora-delivery-relay`. This follow-up checked the current send, lookup, relay and invitation UI. It did not rotate keys, send live email, or change provider setup.

## What the current code does

- Direct invitation send stores `delivery_status: pending`. The invitations UI labels that **Delivery not confirmed**, not Delivered.
- `invitation-send` `check_delivery` looks up the stored provider message ID only when `VOWORA_RESEND_LOOKUP_KEY` is set. Unknown, queued, sent or delayed provider events stay unconfirmed. Missing or rejected lookup credentials return tracking unavailable.
- `vowora-delivery-relay` accepts only signed `email.delivered`, `email.bounced`, `email.complained` and `email.failed` events for an existing sent invitation with that provider ID. Unknown event types are rejected. The handler returns 503 until `VOWORA_DELIVERY_RELAY_SECRET` is configured.
- The UI shows Delivered only when the stored invitation `delivery_status` is `delivered`.

Unknown provider status is not shown as delivered.

## Remaining production action for Martin

Do not rotate a working shared Resend key, and do not install a shared account’s unrestricted API key in this project.

1. Deploy `vowora-delivery-relay` if it is not already live.
2. Set the independent Edge Function secret `VOWORA_DELIVERY_RELAY_SECRET`. Keep it server-side only.
3. Point the approved central delivery relay at `vowora-delivery-relay`, using the paired signing secret from PR #68. Do not add a new provider account or webhook design in this repository.
4. After that configuration, use an existing QA invitation to confirm provider-backed delivered, bounced or failed status. Leave unknown status as unconfirmed. Do not resend unless necessary and approved.
5. Optional lookup path: set `VOWORA_RESEND_LOOKUP_KEY` only for a dedicated Vowora Resend account, as already prescribed in `supabase/functions/_shared/invitationDelivery.ts`.

Until those production steps are done, sent invitations can remain **Delivery not confirmed**. That is the honest state.
