# YOBBUKO application implementation plan — v0.1

## Application surfaces
- Customer: React Native + Expo (iOS and Android), French-first interface.
- Rider: React Native + Expo (iOS and Android), separate role-gated navigation.
- Operations: responsive web admin console.
- Backend: Supabase Auth, PostgreSQL/PostGIS, Realtime, Edge Functions.

## Core user journeys
1. Customer signs up with phone verification, adds pickup/dropoff pins and address labels, sees server-calculated XOF fare, then places a request.
2. Dispatch service searches approved riders with fresh GPS, no active delivery, and matching service zone. Offer expires if not accepted; dispatch retries.
3. Rider accepts, navigates to pickup, confirms collection, then completes only after customer provides a time-limited PIN.
4. Customer sees order status and rider's last fresh location. Stale GPS must be visibly marked rather than presented as live.
5. Admin monitors all orders, manually reassigns when needed, approves riders, reviews incidents and reconciles payment webhooks.

## Shared engineering rules
- Never trust fare, role, commission, rider identity, or delivery status supplied by a client.
- All amounts are integer XOF; compute and store quote snapshot at order creation.
- Use UUID primary keys plus human-readable public references.
- Every mutating request carries an idempotency key where duplicate execution would charge or create work.
- Realtime is for notification; authoritative state is always read from Postgres.
- Track location only while rider is on duty or handling an active delivery; apply retention limits.
- Keep secrets and payment-provider credentials in Edge Function secrets, never in mobile bundles.
- Build audit trails for assignment, status transitions, refunds and admin actions.
- Enforce role checks server-side and test RLS with separate customer, rider and admin accounts.

## Delivery sequence
A. Create Supabase staging project and configure Auth / SMS provider.
B. Apply database schema and hardening migration; repair any SQL issues found by staging tests.
C. Implement Edge Functions matching the API contract.
D. Build shared TypeScript types and API client.
E. Build customer flow, then rider flow, then admin console.
F. Add payment provider sandbox integration and webhook verification.
G. Run end-to-end tests, load tests for dispatch, privacy/security review and field pilot in Dakar.

## Decisions intentionally left for provider onboarding
- SMS/OTP provider and sender registration.
- Wave and Orange Money merchant accounts, API credentials and webhook URLs.
- Map/geocoding provider and commercial terms.
- Exact launch service-zone polygon and final tariff table.

No cloud project has been created, no migration has been applied, and no provider credentials have been configured by this document.