# YOBBUKO

YOBBUKO is a Dakar-focused, motorcycle-first delivery platform. This repository is the source of truth for the mobile applications, operations console, API contract, and Supabase backend assets.

## Product surfaces
- Customer mobile app: React Native + Expo, iOS and Android, French-first.
- Rider mobile app: React Native + Expo, role-gated experience.
- Operations console: responsive web admin MVP in `apps/operations/` (Vite + React), with admin OTP sign-in, delivery/rider views, guarded rider approval and dispatch actions, and read-only ledger.
- Backend: Supabase Auth, PostgreSQL/PostGIS, Realtime, Edge Functions.

## Repository map
- `docs/`: product and engineering plans.
- `supabase/migrations/`: ordered SQL foundation and hardening migrations.
- `api/`: OpenAPI contract.
- `apps/mobile/`: shared customer/rider Expo application for iOS and Android.\n- `apps/operations/`: responsive web operations console.

## Safety and engineering principles
- Server calculates fares and controls roles, dispatch, delivery state and ledger entries.
- Never expose Supabase service-role credentials in client applications.
- Track rider location only while on duty or handling an active delivery.
- Treat Postgres as authoritative; Realtime is a notification channel.
- Use integer XOF amounts and idempotency keys for operations that can create duplicate work or charges.
- Validate RLS and privileged functions in staging with distinct customer, rider, admin and service-role identities.

## Backend migration order
1. `supabase/migrations/0001_yobbuko_schema_v0_1.sql`
2. `supabase/migrations/0002_yobbuko_hardening_v0_2.sql`
3. `supabase/migrations/0003_yobbuko_security_hardening_v0_3.sql`

**Do not apply these migrations to production without staging validation.** The v0.1 schema contains permissive self-update policies that are removed by v0.3. Review the complete migration chain and current Supabase project before applying.

## Current integration status
The mobile client and operations-console MVP are now present in the repository. The operations console is deployed to a protected Vercel staging target for review. A successful GitHub push does not mean the mobile apps are published to app stores or that all provider integrations and launch requirements are complete. Provider credentials, sender approval, merchant onboarding, map provider selection, final tariffs and launch-zone boundaries remain environment/onboarding tasks.
