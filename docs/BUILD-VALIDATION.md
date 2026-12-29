# Three-phase build validation

This is a code-release report. Supabase production migrations, provider configuration and Readdy publication have not been performed.

## Verified locally

- Production-mode Vite build completes with demo mode disabled and synthetic public backend configuration.
- TypeScript passes without adding suppression directives.
- ESLint has zero errors. There are 138 warnings, chiefly existing hook-dependency and fast-refresh warnings; this is not a warning-free repository.
- 283 unit tests across 16 files pass, including credential boundaries, signup redirects, invitation autosave/render/export and CSV/calendar/time-zone regressions.
- 33 Playwright browser smoke tests pass in Chromium. Backend responses and external assets are stubbed, so these establish route, redirect, layout and JavaScript behaviour rather than live integration delivery.
- All Edge Function entry points pass Deno type checking against pinned current SDK versions.
- All migrations apply to the checked-in existing-schema fixture in PostgreSQL (PGlite). Tests exercise signup profiles, private reads, role escalation denial, cross-wedding references, email preparation/idempotency, provider-event deduplication, forged-payment/sender denial, published-only pages, aftercare revocation and atomic onboarding retries.
- Static Supabase query/column contracts match the migrated schema.
- Production dependency audit reports zero vulnerabilities. Development dependencies are checked separately; unresolved Tailwind 3 tooling advisories require a future major-version migration and do not justify claiming a completely clean all-dependency audit.

## Required before live launch

Run the staging acceptance checks in RELEASE-HANDOFF.md with real Supabase Auth, Resend and Stripe sandbox configuration. In particular, prove email confirmation, invitation delivery and opt-out, paid entitlements after signed webhooks, connected-account gifts, storage uploads, RSVP persistence and the single Readdy import/publication. Local tests cannot substitute for these provider-dependent checks.

The CI workflow now gates frontend checks, database/Edge checks, browser smoke tests and security scans. The release workflow creates a reviewable handoff package; it does not print a simulated deployment or verification success.

## GitHub CI and historical secret findings

The first integrated GitHub run passed frontend, browser and backend jobs. Its full-history secret scan reported seven pre-existing findings: three intentionally public Supabase publishable keys, three synthetic test literals, and one historical Google Maps browser API key. The exact commit/path/rule/line fingerprints are recorded in `.gitleaksignore`; no blanket credential or test-file exclusion was added. New occurrences still fail the scan, and a synthetic canary verifies scanner detection before each history scan.

The historical Google Maps browser key is absent from the current tree but remains in Git history. The current frontend reads `VITE_PUBLIC_GOOGLE_MAPS_KEY` for Maps Embed frames. Removing a file cannot revoke a key. No credential rotation was performed by this build.

Before launch, Martin should do this in Google Cloud for that historical browser key. Do not paste the key into tickets, chat or docs.

1. Open the Google Cloud project that owns the historical Maps browser key.
2. Restrict the key, or rotate it and restrict the replacement:
   - Application restriction: HTTP referrers `https://vowora.uk/*` and `https://www.vowora.uk/*`.
   - API restriction: Maps Embed API only.
3. If rotating: create the replacement key with those restrictions, set it as `VITE_PUBLIC_GOOGLE_MAPS_KEY` in the host environment, republish, confirm maps still load on vowora.uk, then disable or delete the historical key.
4. If keeping the historical key: confirm the same referrer and API restrictions are already in place. Restriction is the minimum; rotation is preferred because the old value remains readable in Git history.
