# YOBBUKO backend implementation notes — v0.2

This migration extends the v0.1 schema with timestamp/reference triggers, status audit events, rider availability guards, rider accept/pickup transitions, delivery PIN verification, pending-order cancellation, privileged nearest-rider assignment, and removal of direct client writes to operational tables.

## Apply order
1. Configure a Supabase staging project and Auth providers.
2. Apply the v0.1 schema, then v0.2 hardening, then v0.3 security hardening.
3. Implement trusted Edge Functions for onboarding, PIN generation/delivery, payment initiation/webhooks, admin actions, and dispatch retries.
4. Test with separate customer, rider, admin, and service-role sessions.

## Production checks
- Only trusted onboarding/admin processes may set profiles.role.
- Generate delivery PINs server-side, send through an approved channel, and store only a password hash.
- Never expose pin_hash or raw PINs in list/detail responses. Replace any RPC returning a full delivery row with a safe response that excludes secret fields.
- Add dispatch queue, retry/backoff, service-zone rules, offer timeout and reassignment.
- Add payment records and idempotent webhook processing before enabling Wave or Orange Money.
- Review function ownership, search_path, extension placement, grants and RLS in staging.
- This note and the migration files are not evidence that migrations have been applied to a live project.
