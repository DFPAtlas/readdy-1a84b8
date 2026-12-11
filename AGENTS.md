# Vowora — house rules

These rules apply to every tool that works in this repo: Claude, Codex and anyone else. Read them before changing anything.

## The project

Vowora (vowora.uk) is a wedding planning SaaS: invitations, guest portal and RSVPs, seating planner, website builder, gallery. It is built and run by Digital Footprint, a sole trader business owned by Martin Hewett, at Salisbury Road, Hoddesdon EN11 0HY. Contact for the product: support@vowora.uk.

- Stack: Vite, React 19, TypeScript, Tailwind, Supabase (Postgres, RLS, Edge Functions in Deno), Stripe, Playwright for browser tests.
- Supabase project: `fbtfomexfcwdwyxwcgot`.
- Launch target: end of January 2027.

## Who works here, and how

- **Readdy** (the AI site builder) pushes straight to `main`. Its commits are titled `From Readdy: ...`. Readdy has overwritten merged work before, so the rules below exist to stop that happening again.
- **Codex and Claude** never push to `main`. Work on a branch named after the job (for example `l4-company-details`), and open a pull request whose title starts with the job board ID (for example `L4: Fill company details`). One job per pull request; keep it small.
- **Martin** reviews and merges pull requests in one batch per working session, then pulls `main` into Readdy once. Do not ask Martin to make Readdy edits between a merge and that pull.
- Never work on this repo with Readdy and Codex on the same day.

## Rules that must not be broken

1. Never delete, rename or edit an existing file in `supabase/migrations`. Database changes go in a new migration file. Do not apply migrations to the live database; that happens after review.
2. Never delete a folder in `supabase/functions`. Retire a function by making it return an error, and say so in the pull request.
3. Never commit secrets. `.env` holds only the public Supabase URL and publishable key; everything else lives in Supabase or hosting secrets.
4. Do not change the legal pages' operator details, prices, plan limits or terms wording unless the job says so.
5. If a pull request deletes any file, list every deleted file and the reason in the description.

## Before opening a pull request

1. Bring the branch up to date with `main`.
2. Run these and make sure they pass:
   - `npm run type-check`
   - `npm run lint`
   - `npx vitest run`
   - `npm run build`
3. In the description, say what changed, how it was tested, and anything Martin needs to do (a secret to set, a migration to apply, a decision to make).

## Project notes

- Edge Functions are type-checked with `npm run check:edge` (needs Deno).
- Paid features are gated by subscription entitlements (`src/lib/paidRoutes.ts`, `supabase/functions/_shared/requireEntitlement.ts`); new paid features must go through them.
- `ops/tron-gallery-scanner` is the photo-scanning worker that runs on Martin's home server (HAL). Never delete it.
- Production refuses a `pk_test_` Stripe key; do not weaken that check.

## Writing

Use UK English in code comments, UI text and pull requests. Write for a non-technical reader in pull request descriptions.

