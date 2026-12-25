# Supabase security review — 25 December 2026

Project: YOBBUKO Supabase staging/backend project.

## Executive status

The live database has received additional hardening migrations and the notification worker is now scheduled. The main remaining database security finding is the PostGIS extension installed in `public`; Supabase Support must move it non-destructively because application tables depend on its spatial types.

## Applied database hardening

- Set an empty, fixed `search_path` on 16 application SECURITY DEFINER functions that do not need implicit PostGIS resolution.
- Revoked `PUBLIC`, `anon` and `authenticated` execution on the unused legacy `activate_rider_with_location` RPC. The current mobile client uses the separate `set_rider_availability` and `update_rider_location` operations; a live privilege check confirms the legacy RPC is no longer executable by client roles.
- Set `search_path = public, extensions` on the four spatial RPCs: `assign_nearest_rider`, `get_delivery_tracking`, `quote_delivery`, and `update_rider_location`. Client roles have no CREATE privilege on either schema, preventing object shadowing by those roles.
- Enabled `pg_net` in the `extensions` schema.
- Added a private worker-token hash table and a SECURITY DEFINER verification RPC. The raw random token is stored in Supabase Vault; the hash table is not readable by client roles. Only `service_role` can execute the verification RPC.
- Scheduled `yobbuko-notification-worker` through pg_cron once per minute. The Edge Function uses a custom internal token check before any privileged work. A negative test returned HTTP 401; the authorized scheduler request reached the worker.

The matching SQL migrations and Edge Function source are tracked under `supabase/migrations/` and `supabase/functions/yobbuko-notification-worker/`. The migration that attempts to revoke the extension-owned `st_estimatedextent` grants is recorded for audit, but live verification shows the owner ACLs remain unchanged.

## RLS and direct table access

A live catalog check confirmed RLS is enabled on all 15 application tables. The only table in `public` without RLS is the extension-owned `public.spatial_ref_sys` table.

A separate privilege check found no direct INSERT, UPDATE or DELETE grants for `anon` or `authenticated` on application tables. The exception is `public.spatial_ref_sys`, whose owner is `supabase_admin`; client roles still have write grants there because PostGIS created the table in the exposed `public` schema.

Do not keep retrying ordinary REVOKE or ALTER TABLE RLS statements against this extension-owned table. The project SQL role is not its owner, and previous revocations did not change the effective ACLs.

## Remaining critical PostGIS remediation

PostGIS 3.3.7 remains installed in `public`. The database contains geography/spatial columns used by delivery quotes, service-zone coverage, rider locations and dispatch.

Do not run `DROP EXTENSION postgis CASCADE` or attempt an ordinary `ALTER EXTENSION ... SET SCHEMA`. Dropping/recreating PostGIS would remove dependent spatial columns, indexes and objects. Supabase's documented path for an existing project with spatial columns is to contact Support and request an in-place move to `extensions`.

Official remediation: https://supabase.com/kb/troubleshooting/security-advisor-flags-spatial_ref_sys-and-other-postgis-objects-in-the-public-schema-f9d408

The spatial RPC search paths have been prepared for the move. After Support completes it:
1. Confirm PostGIS is installed in `extensions`.
2. Confirm all existing geography columns, indexes, service-zone coverage, quote calculations, dispatch and tracking still work.
3. Re-run the Security Advisor; the `spatial_ref_sys`, extension-in-public and PostGIS `st_estimatedextent` findings should disappear.
4. Recycle application connection pools so they no longer look for `public.spatial_ref_sys`.

The remaining PostGIS findings are not fixed yet. Current Security Advisor output reports one critical finding for `public.spatial_ref_sys` with RLS disabled, plus three anonymous-executable and three authenticated-executable PostGIS helper warnings for `st_estimatedextent`.

## SECURITY DEFINER RPC findings

The advisor still reports authenticated execution of the active customer/rider application RPCs. These are intentionally used as the authenticated API boundary and are not safe to blanket-revoke without breaking customer/rider workflows. The inspected functions apply caller identity, ownership, role or delivery-state checks. The unused legacy `activate_rider_with_location` RPC has been removed from client execution privileges. Keep reviewing the active RPCs as code changes; the advisor warning alone is not proof of an exploit.

The three PostGIS `st_estimatedextent` overloads are owned by `supabase_admin`. A migration attempted to revoke `PUBLIC`, `anon` and `authenticated` execution, but a live ACL check confirmed those grants remain unchanged. Do not attempt to change extension ownership or force-revoke them with unsafe workarounds; have Supabase Support remediate them as part of the non-destructive PostGIS move.

## SMS notification worker: scheduled, awaiting provider secrets

The worker is deployed and the once-per-minute cron job is active. Its internal-token authorization was tested: an invalid token received HTTP 401. When Orange credentials are absent, the worker now logs a warning and returns HTTP 200 with an explicit `blocked: orange_sms_not_configured` result, without claiming queue items or attempting SMS. This treats a known configuration pause as a healthy scheduler cycle instead of generating a continuous 5xx health alert. After adding secrets, the normal worker path must still be verified with a real, consented test SMS.

The worker's latest authorized scheduler cycle returns HTTP 200 with an explicit blocked result because these Edge Function environment variables are absent in the connected runtime:
- `ORANGE_CLIENT_ID`
- `ORANGE_CLIENT_SECRET`
- `ORANGE_SMS_SENDER_ADDRESS` (expected value: `tel:+2210000`)

Set these values in Supabase Dashboard → Edge Functions → Secrets. The separate `yobbuko-send-sms` OTP webhook also requires `SEND_SMS_HOOK_SECRET`; its presence in the live runtime has not yet been verified. The admin `platform-readiness` function checks this secret as part of `orange_sms_configured`. Do not put provider credentials or webhook secrets in GitHub or chat. `ORANGE_SMS_SENDER_NAME` is optional and, if used, must meet Orange's sender-name format/approval requirements.

Until the required variables are set, OTP SMS and delivery-status SMS cannot be confirmed working. The expected no-credentials response is HTTP 200 with `ok: false`; this does not mean SMS is operational. The latest Supabase Health Advisor check is clear (no current health issues). The notification queue was empty during the latest inspection; no queued delivery messages were lost in that check. After adding secrets, verify the worker returns success and run a real, consented test SMS. Orange account credit/bundle and sender approval still need live verification.

## Performance and health

- Supabase health advisor returned no issues.
- The latest Performance Advisor check returned no current issues.
- Security advisor still reports the PostGIS findings described above and authenticated execution of the intended application RPCs.

## Delivery creation retry safety

The live database now records the originating quote on each delivery through
`deliveries.source_quote_id`, with a unique partial index preventing more than
one delivery from being created from the same quote. The
`create_delivery_from_quote` RPC locks the customer's quote row and, when it
has already been consumed, returns the original delivery to that same customer
instead of creating another one. The mobile client also retries dispatch for
the recovered delivery; the dispatch endpoint checks the current delivery state
before attempting a new assignment.

This protects the customer flow against a lost RPC response and a retry with
the same quote. It does not replace device-level lifecycle testing or validate
the external SMS provider.

## Release gates

1. Supabase Support completes the non-destructive PostGIS move and spatial regression tests pass.
2. Add the three missing Orange secrets in the Supabase Dashboard; verify OTP and delivery-status SMS using a real test number and confirm Orange credits/sender approval.
3. Test the full customer-to-rider lifecycle: quote, create, dispatch, accept, pickup, PIN issue, PIN completion and notifications.
4. Complete physical iOS/Android device tests and a controlled Dakar pilot.
5. Keep the pull request in draft until these gates pass.



## Application security contract verification

A read-only catalog verification against the connected Supabase project was run while preparing the pgTAP contract test. All nine contract assertions currently pass:

- Exactly 15 application tables are present and RLS is enabled on all 15.
- Neither `anon` nor `authenticated` has direct or inherited INSERT, UPDATE or DELETE privileges on those application tables.
- Anonymous execution is denied for the customer quote/create/tracking and rider-application RPCs.
- Authenticated customer and rider lifecycle RPCs are executable by the authenticated role.
- Dispatch assignment and rider approval are executable only by `service_role`, not by authenticated users.
- The unique delivery quote idempotency index exists.
- Delivery PIN storage and SMS notification-claim RPCs are not executable by client roles.

The matching pgTAP test is committed at `supabase/tests/app_security_contract_test.sql`. The connected database does not currently have the pgTAP extension installed, so the pgTAP file itself has not been run in this project. The live catalog check above validates the same privilege/index predicates without changing database state. It does not test row ownership with real customer/rider JWTs or replace the controlled end-to-end pilot.
