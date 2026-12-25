# Supabase Security Advisor findings: disposition and live verification

Review date: 2026-12-25 (UTC)
Project: `ykzaibnvikdmmjjbcopu`
Scope: read-only review using Supabase Security Advisor and PostgreSQL catalog queries. No grants, policies, extension ownership, data or configuration were changed.

## Executive disposition

The live Security Advisor returned one critical finding, four groups of warnings, and three informational RLS-without-policy findings. The findings must be distinguished between unintended exposure, intentionally guarded application RPCs, and extension-owned PostGIS objects that require provider-supported remediation.

## Critical: PostGIS spatial reference table

- Finding: `rls_disabled_in_public`
- Object: `public.spatial_ref_sys`
- Owner: `supabase_admin`
- RLS: disabled
- Effective ACL observed: `anon` and `authenticated` have INSERT, SELECT, UPDATE and DELETE; PUBLIC has SELECT.
- Disposition: unresolved critical provider-managed extension issue. Do not attempt to enable RLS, alter ownership, drop PostGIS, or force ACL changes without Supabase Support.

## PostGIS SECURITY DEFINER functions

Security Advisor identifies three anonymous-executable and three authenticated-executable overloads of:
- `public.st_estimatedextent(text,text)`
- `public.st_estimatedextent(text,text,text)`
- `public.st_estimatedextent(text,text,text,boolean)`

These are PostGIS extension-owned functions in the exposed `public` schema. Previous direct revocation attempts did not change effective privileges because ownership is provider-managed. Disposition: unresolved; ask Supabase Support to move PostGIS into the supported `extensions` schema (or their currently recommended extension schema), remove inappropriate client EXECUTE grants, refresh PostgREST schema cache and confirm the resulting ACLs.

## Authenticated SECURITY DEFINER application RPCs

Security Advisor lists 11 application RPCs executable by `authenticated`:
- `accept_delivery(uuid)`
- `apply_as_rider(text)`
- `cancel_own_pending_delivery(uuid,text)`
- `confirm_delivery_dropoff(uuid,text)`
- `confirm_delivery_pickup(uuid)`
- `create_delivery_from_quote(uuid,text,text,text,text,text,text)`
- `get_delivery_tracking(uuid)`
- `quote_delivery(double precision,double precision,double precision,double precision)`
- `reject_delivery_offer(uuid)`
- `set_rider_availability(boolean)`
- `update_rider_location(double precision,double precision)`

These are intentional customer/rider application entry points, not a blanket grant to mutate tables. A read-only catalog and function-definition audit confirmed that all 11 listed application RPCs have a function-level `search_path` setting (either empty, with schema-qualified object references, or explicitly `public, extensions`). The reviewed bodies check `auth.uid()` and enforce caller identity/ownership, rider assignment, quote ownership/expiry, or lifecycle state as applicable. `confirm_delivery_dropoff` additionally checks the assigned rider, PIN format, expiry and attempt limit. The two operational functions `assign_nearest_rider(uuid)` and `admin_set_rider_approval(uuid,boolean)` are not executable by anon or authenticated; the latter also checks `auth.role() = service_role`. These controls must remain covered by regression tests and code review. Do not revoke the 11 customer/rider RPCs as a blanket response to the Advisor warning; doing so would break the app. Re-audit their bodies whenever they change.

## Informational RLS-without-policy findings

Live catalog inspection confirmed all three findings have RLS enabled and zero policies, with no direct client table privileges:

| Table | RLS | Policies | anon/authenticated table access | service_role |
|---|---:|---:|---|---|
| `private.yobbuko_notification_worker_secret` | on | 0 | no SELECT or INSERT | no direct SELECT |
| `public.delivery_sms_notifications` | on | 0 | no SELECT or INSERT | full table privileges |
| `public.orange_sms_rate_limit` | on | 0 | no SELECT or INSERT | full table privileges |

The private schema has authenticated USAGE, but the secret table itself has no anon/authenticated table privileges; the service worker secret is not readable through the observed table ACL. The two public notification/rate-limit tables are service-role-only. These RLS-without-policy notices are expected deny-by-default hardening for these tables; do not add permissive client policies merely to silence the linter.

## Additional extension schema note: pg_net 0.20.4

Read-only catalog checks found `pg_net` 0.20.4 installed in `extensions`. The `net` schema grants USAGE to `anon` and `authenticated`; `net.http_request_queue` and `net._http_response` have RLS disabled and PUBLIC table ACLs (`arwdm`). The PostgREST exposed-schema configuration was not verifiable through the available SQL session, so REST reachability is unconfirmed. The Advisor did not report these tables as exposed RLS findings.

Supabase's December 2026 changelog says pg_net 1.0.0 removes PUBLIC access to the `net` schema and enables RLS on its tables. The current 0.20.4 ACLs therefore merit a provider-supported upgrade and grants review. Do not independently upgrade or alter extension-owned grants until Supabase confirms compatibility with the project's hooks and the safe migration path. Request confirmation that `net` is not exposed through PostgREST and ask Support to assess upgrade to pg_net 1.0.0 or later. Ask Support to confirm that `net` is not in the exposed API schema list and that its extension ACLs are appropriate.

## Required follow-up

1. Open a Supabase Support request using `SUPABASE_SUPPORT_POSTGIS_REQUEST.md`.
2. Request supported PostGIS relocation and ACL remediation; include the exact live ACLs above.
3. Ask Support to confirm the `net` schema is not exposed to PostgREST and its extension grants are intentional.
4. After Support remediation, re-run Security Advisor and catalog checks; verify PostGIS functions and `spatial_ref_sys` effective grants.
5. Re-run the app security contract tests and controlled API access checks.
6. Keep customer bookings disabled until the critical finding and all other documented pilot launch gates are cleared.

## Evidence limitations

- This review is read-only; it does not prove exploitability of every warning.
- SQL session settings did not expose the active PostgREST schema list, so `net` API exposure remains unverified.
- No production mutation or provider support request was submitted.
- The pgTAP regression files are committed but have not been executed against a disposable local Supabase database in this review.
