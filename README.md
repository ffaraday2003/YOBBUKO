# YOBBUKO

YOBBUKO is a Dakar-focused, motorcycle-first delivery platform. This repository is the source of truth for the customer and rider apps, operations console, API contract, and Supabase backend assets.

## Product surfaces
- Customer and rider mobile app: React Native + Expo, iOS and Android, French-first. See [apps/mobile](apps/mobile/README.md).
- Operations console: responsive React + Vite web app. See [apps/admin](apps/admin/README.md).
- Backend: Supabase Auth, PostgreSQL/PostGIS, Realtime and Edge Functions.

## Repository map
- `apps/mobile/`: shared customer/rider mobile MVP.
- `apps/admin/`: internal operations console.
- `docs/`: product, implementation, [controlled pilot test plan](docs/CONTROLLED_PILOT_TEST_PLAN.md), [pilot scorecard template](docs/PILOT_SCORECARD_TEMPLATE.md), [Dakar boundary source and validation protocol](docs/DAKAR_BOUNDARY_DATA_SOURCE_AND_VALIDATION.md), [mobile test checklist](docs/MOBILE_TEST_CHECKLIST.md), [Orange SMS configuration and verification runbook](docs/ORANGE_SMS_CONFIGURATION_AND_VERIFICATION.md), and [Supabase security review](docs/SUPABASE_SECURITY_REVIEW_2026-12-25.md), [Security Advisor disposition](docs/SUPABASE_SECURITY_ADVISOR_DISPOSITION_2026-12-25.md), [live migration reconciliation](docs/LIVE_MIGRATION_RECONCILIATION_2026-12-25.md), and [provider remediation request](docs/SUPABASE_SUPPORT_POSTGIS_REQUEST.md).
- `supabase/migrations/`: ordered SQL foundation and hardening migrations.
- `supabase/tests/`: pgTAP database security-contract tests.
- `supabase/functions/`: source-controlled snapshots for all seven deployed Edge Functions and the environment-variable template.
- `api/`: OpenAPI contract.

## Safety and engineering principles
- Server calculates fares and controls roles, dispatch, delivery state and ledger entries.
- Never expose Supabase service-role credentials in client applications.
- Track rider location only while on duty or handling an active delivery; current mobile implementation uses foreground location only.
- Treat Postgres as authoritative; Realtime is a notification channel.
- Use integer XOF amounts and idempotency keys for operations that can create duplicate work or charges.
- Validate RLS and privileged functions with distinct customer, rider, admin and service-role identities.

## Backend migration order
1. `supabase/migrations/0001_yobbuko_schema_v0_1.sql`
2. `supabase/migrations/0002_yobbuko_hardening_v0_2.sql`
3. `supabase/migrations/0003_yobbuko_security_hardening_v0_3.sql`

**Do not apply these foundation migrations to an existing production project without staging validation.** The v0.1 schema contains permissive self-update policies that are removed by v0.3. Review the complete migration chain and current Supabase project before applying.

## Database security tests
The [application security contract test](supabase/tests/app_security_contract_test.sql) checks the 15 application tables for RLS, absence of direct client write grants, the intended authenticated customer/rider RPC surface, service-role-only dispatch/admin operations, delivery-quote idempotency, and server-only PIN/SMS functions. The [delivery quote contract test](supabase/tests/delivery_quote_contract_test.sql) checks the Phase 1 fare examples, 15% commission / 85% rider split, and service-zone inside/boundary/outside spatial semantics.

The repository includes `supabase/config.toml` targeting PostgreSQL 17, matching the connected project's server major version. However, the live project reports 66 applied migration records while this branch contains only the three foundation migration files. A clean local stack cannot yet reproduce the connected backend; reconcile the live schema and reconstruct a reviewed migration baseline first. See [live migration reconciliation](docs/LIVE_MIGRATION_RECONCILIATION_2026-12-25.md). Once that work is complete, run the test suite against a disposable local database:

```sh
supabase start
supabase test db
```

Do not link this disposable test stack to the production project or apply test setup changes to production. These checks do not validate row ownership for real JWT identities and do not remediate the separately tracked extension-owned PostGIS/pg_net findings.

## Current integration status
The mobile customer/rider MVP and responsive operations console are implemented on the `feature/mobile-mvp` branch and proposed in [Pull Request #1](https://github.com/ffaraday2003/YOBBUKO/pull/1). GitHub Actions validates Expo dependency alignment, resolved public Expo config, mobile TypeScript, Android/iOS JavaScript bundle exports, TypeScript for every source-controlled Edge Function, admin TypeScript and admin production build.

The mobile app includes pickup/drop-off map selection and reverse geocoding, server-side quoting, delivery creation, order history, cancellation, dispatch retry, rider onboarding, availability, foreground GPS, offer handling, pickup and PIN-verified completion. The operations console includes admin OTP login, delivery overview, rider review, nearest-rider assignment and an audit log.

The connected Supabase project has deployed seven Edge Functions; source snapshots for all seven deployed functions are now tracked under `supabase/functions/`. The protected `platform-readiness` endpoint now requires exactly one active service zone and exactly one current fare rule for Phase 1, avoiding a false-ready result if overlapping or duplicate active configuration is introduced. Notification-scheduler readiness is checked against the actual active `pg_cron` job definition through a service-role-only database function, not a manually set environment flag. Actual OTP and notification SMS are not verified until Orange provider credentials, sender approval and account readiness are configured. The live worker logs currently show the Orange client ID, client secret and sender address are absent; the worker safely skips its cycles without claiming queue items. Follow the [Orange SMS configuration and verification runbook](docs/ORANGE_SMS_CONFIGURATION_AND_VERIFICATION.md). PostGIS remains in the public schema pending a non-destructive Supabase Support relocation. See the security review and pilot plan for release gates.

## Known MVP limitations
- Foreground GPS only; background tracking and push notifications are not implemented.
- Payment-provider integration, refunds, document uploads, tariff/service-zone editor, incident management and customer-support workflows remain outstanding.
- Native Android map rendering requires a restricted Google Maps SDK key supplied through the EAS/build environment.
- Do not accept real delivery orders until provider integrations, regulatory obligations, insurance and operational procedures are approved.
