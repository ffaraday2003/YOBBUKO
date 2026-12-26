# YOBBUKO Supabase Edge Functions

These sources were synchronized from the active YOBBUKO Supabase project on 26 December 2026. Keep this directory aligned with every deployed function release.

| Function | Deployed version | JWT verification | Purpose |
|---|---:|---|---|
| `admin-operations` | 10 | Required | Admin-only rider, dispatch, service-zone and fare-rule actions |
| `dispatch-delivery` | 8 | Required | Server-side dispatch and rider assignment |
| `issue-delivery-pin` | 7 | Required | Delivery confirmation PIN and SMS issuance |
| `platform-readiness` | 13 | Required | Authenticated platform configuration/readiness checks |
| `yobbuko-delivery-notification` | 4 | Required | Delivery notification processing |
| `yobbuko-notification-worker` | 12 | Disabled; internal secret required | Scheduled notification worker |
| `yobbuko-send-sms` | 9 | Disabled; internal hook secret required | Supabase Auth Send SMS Hook / Orange SMS gateway |

## Required project secrets

Configure secrets in the Supabase Edge Function secrets manager. Never commit values or put service-role credentials in Vite/Expo public environment variables.

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY` (used by functions that call user-scoped RPCs)
- `SUPABASE_SERVICE_ROLE_KEY` (server-side only)
- `ORANGE_CLIENT_ID`
- `ORANGE_CLIENT_SECRET`
- `ORANGE_SMS_SENDER_ADDRESS`
- `ORANGE_SMS_SENDER_NAME`
- `SEND_SMS_HOOK_SECRET` (must match the Auth Send SMS Hook configuration)
- `YOBBUKO_NOTIFICATION_SCHEDULER_ENABLED` (explicit scheduler feature flag)

## Security notes

- `admin-operations` verifies the bearer token with Supabase Auth, then checks that the matching `profiles.role` is `admin` before any privileged operation.
- `yobbuko-notification-worker` and `yobbuko-send-sms` intentionally disable platform JWT verification because they authenticate using a separate high-entropy internal secret. Keep that application-level verification enabled and rotate secrets deliberately.
- The service-role key must remain server-side. Mobile and browser apps use only the publishable/anon key and RLS.
- Do not test real SMS sends with customer numbers without explicit authorization. Use a controlled test recipient and confirm Orange billing/limits first.

### Atomic fare-rule activation

The admin fare-rule status action calls `public.admin_set_fare_rule_active` as a single database transaction. The function locks the service-zone row, confirms its boundary is active, closes the previous rule and activates the selected rule atomically. A partial unique index guarantees at most one active rule per zone, including concurrent administrator requests. The function is `SECURITY INVOKER` and executable only by `service_role`; the Edge Function verifies the administrator's bearer token and profile role before calling it.
