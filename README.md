# YOBBUKO

YOBBUKO is a Dakar-focused, motorcycle-first delivery platform. This repository is the source of truth for the customer and rider apps, operations console, API contract, and Supabase backend assets.

## Product surfaces
- Customer and rider mobile app: React Native + Expo, iOS and Android, French-first. See [apps/mobile](apps/mobile/README.md).
- Operations console: responsive React + Vite web app. See [apps/admin](apps/admin/README.md).
- Backend: Supabase Auth, PostgreSQL/PostGIS, Realtime and Edge Functions.

## Repository map
- \`apps/mobile/\`: shared customer/rider mobile MVP.
- \`apps/admin/\`: internal operations console MVP.
- `docs/`: product, implementation, engineering, [pilot test checklist](docs/MOBILE_TEST_CHECKLIST.md) and [Supabase security review](docs/SUPABASE_SECURITY_REVIEW_2026-12-25.md).
- \`supabase/migrations/\`: ordered SQL foundation and hardening migrations.
- \`api/\`: OpenAPI contract.

## Safety and engineering principles
- Server calculates fares and controls roles, dispatch, delivery state and ledger entries.
- Never expose Supabase service-role credentials in client applications.
- Track rider location only while on duty or handling an active delivery.
- Treat Postgres as authoritative; Realtime is a notification channel.
- Use integer XOF amounts and idempotency keys for operations that can create duplicate work or charges.
- Validate RLS and privileged functions in staging with distinct customer, rider, admin and service-role identities.

## Backend migration order
1. \`supabase/migrations/0001_yobbuko_schema_v0_1.sql\`
2. \`supabase/migrations/0002_yobbuko_hardening_v0_2.sql\`
3. \`supabase/migrations/0003_yobbuko_security_hardening_v0_3.sql\`

**Do not apply these migrations to production without staging validation.** The v0.1 schema contains permissive self-update policies that are removed by v0.3. Review the complete migration chain and current Supabase project before applying.

## Current integration status
The mobile customer/rider MVP and responsive operations console are in active development on the \`feature/mobile-mvp\` branch and proposed in [Pull Request #1](https://github.com/ffaraday2003/YOBBUKO/pull/1). A successful GitHub check does not mean device builds or end-to-end provider tests have passed.

The existing Supabase project has deployed Auth/SMS, dispatch, delivery PIN, notification and admin Edge Functions. Destination map/geocoding, background rider location, push notifications, payment-provider integration, document uploads, tariff/service-zone management and full operations workflows remain outstanding.

Do not accept real delivery orders until provider integrations, regulatory obligations, insurance and operational procedures are approved.