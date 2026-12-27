# ST-01 — production invitation delivery tracking (27 Dec 2026)

Status: **BLOCKED — provider tracking configuration**, not a confirmed sending failure.

Evidence from the production QA wedding: the existing invitation shows sent/pending in Vowora, while its matching provider email ID was independently confirmed delivered by Resend. The Vowora sending domain is verified. The provider's current webhook inventory does not contain a Vowora delivery-event endpoint. The live delivery status check reports tracking unavailable. A provider account shared by other domains must not have its unrestricted API key installed in this project.

## Approved security path
- Use a Vowora-isolated Resend account with the dedicated lookup credential configured server-side as prescribed in `supabase/functions/_shared/invitationDelivery.ts`, OR implement a centrally administered verified event router restricted by the stored provider message ID and Vowora account/domain. The second option requires an explicit design review and implementation.
- Preserve existing sending setup and tenant boundaries; never expose the lookup key in the frontend, logs, commits or chat. Do not rotate a working shared key or create a paid account without approval.
- After configuration, use an existing QA invitation to verify provider-confirmed delivery is reconciled to its matching invitation record; confirm failed/bounced status handling using test fixtures, authentication and cross-wedding denial. Do not resend unless necessary and approved.
- Verify activity and UI statuses agree and unknown provider status remains unknown, not falsely delivered.

There was no live data mutation, new email send or new provider key during this diagnosis. This document is a recovery gate, not a completed repair.
