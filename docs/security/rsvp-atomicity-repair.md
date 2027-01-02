# RSVP atomicity and duplicate protection — follow-up (not deployed)

This draft contains only browser-side single-flight and stable exact-payload retry keys. The backend still needs the transaction below; do not merge this draft as a complete atomicity repair.

## Observed backend failure modes
- submit-rsvp writes submission, revision, per-guest responses, custom answers, event responses, guest attendance, optional plus-one/recipient, activity, and a receipt over independent REST calls. A failure after any one write can leave the earlier writes committed.
- The existing idempotency hash lives on the mutable submission row, is cleared before writes, and is overwritten after a subsequent revision. It cannot prove atomic completion or deduplicate older retries.
- Production read-only inventory as of 2027-01-02 found no duplicate groups for submission/submitter, response/recipient, revision/submission, event/recipient, or custom answer/response-question. The corresponding tables had only primary-key indexes. This is not a concurrency test.

## Required backend implementation
1. Add an append-only receipt table keyed by (wedding_id, invitation_id, request_key_hash). Store a normalized payload hash and committed result identity (submission, revision, response IDs); no raw session credentials or payload. Restrict access to service role, enable RLS and explicitly revoke anon/authenticated access. Same key + same payload returns prior receipt without mutations; same key + different payload returns conflict. Never backfill legacy hashes as proven completed receipts.
2. Audit null and duplicate keys and validate existing relationships before adding uniqueness for the five natural keys above, plus invitation recipient and plus-one relationships where valid. Do not silently delete or merge historical records. Index locks and migration cutover need review.
3. Add one service-role-only SECURITY INVOKER RPC. Derive wedding/invitation from the validated server-side session; lock the invitation row and relevant recipient/guest rows in deterministic order, re-read token/session status and expiry, invitation status/deadline, portal enabled/update rules, recipient membership, event/audience permissions and validation inputs. Do not trust identifiers or state from the browser. Reject stale authorization and validation inputs; preserve accepted/declined attendance normalization, draft behavior, event and meal rules. Serialize distinct requests for one invitation; preserve legitimate amendments.
4. Move ALL relational writes (including custom/event answers, plus-one creation and recipient linkage, activity, revision and receipt) into the single database function. No caught database exception that allows partial commit. Return only after success; receipt is inserted in same transaction. No REST fallback to the non-atomic path.
5. Cutover requires compatibility with old clients, explicit decision for requests lacking an idempotency key, migration/Edge deploy order, no new staging project, and rollback that does not reintroduce legacy writes during in-flight requests. Preserve previously stored receipts and guest data.

## Acceptance gates
- identical simultaneous requests: one mutation/revision/activity and equivalent receipt
- same key, different payload: 409, no mutation
- retry after lost acknowledgement and after a later amendment: no overwrite
- two different keys and legitimate accept/decline: monotonic revisions, consistent final guest/dashboard/seating state
- injected failure at every write boundary: all affected rows and receipt unchanged
- draft versus submitted response and amendments-disabled behavior
- concurrent household and plus-one requests: no duplicate guest/recipient
- revoked/expired session and cross-wedding, removed recipient, event audience restrictions fail without writes
- read back Wedding B guest and seating counts; restore original baseline and revoke test invitation
- migration, SQL integration tests and Edge type checks before deploying; do not use production for fault injection.
