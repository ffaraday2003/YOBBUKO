# Orange SMS configuration and verification

This runbook covers the production Edge Function secrets required before YOBBUKO can send transactional SMS. It intentionally contains no credential values.

## Current implementation contract

The notification worker reads these secrets from the Supabase Edge Function environment:

| Secret | Required | Purpose |
|---|---:|---|
| `ORANGE_CLIENT_ID` | Yes | Orange Developer API OAuth client ID |
| `ORANGE_CLIENT_SECRET` | Yes | Orange Developer API OAuth client secret |
| `ORANGE_SMS_SENDER_ADDRESS` | Yes | Must currently equal `tel:+2210000` in the worker implementation |
| `ORANGE_SMS_SENDER_NAME` | No | Optional sender label; if supplied, 1–11 ASCII letters, digits or spaces |
| `SEND_SMS_HOOK_SECRET` | Yes for overall OTP/SMS readiness | Shared secret used by the OTP SMS hook; do not reuse an Orange credential |

The worker deliberately refuses to claim notification queue items when the Orange client ID, client secret or expected sender address is missing. It returns a blocked-but-healthy response and does not attempt to send. The platform readiness check also requires the SMS hook secret.

**Important:** Do not assume the sender address is approved just because it appears in the example environment file. Confirm with Orange that the account, API product, destination-country route and sender address are enabled for Senegal. If Orange issues a different sender address, update and review the worker/readiness implementation together before deployment; do not work around the check by entering an unverified value.

## Add the secrets in Supabase

1. Sign in to the Supabase Dashboard and open project `ykzaibnvikdmmjjbcopu`.
2. Open **Edge Functions → Secrets** (the project-level Edge Function secrets page).
3. Add the required secret names above using values obtained directly from the Orange Developer Console and the YOBBUKO OTP-hook configuration.
4. Set the optional sender name only if Orange has approved it and it meets the validation rule.
5. Save. Never put populated values in GitHub, source files, screenshots, support tickets or ChatGPT messages.

Supabase documents that production Edge Function secrets are managed in the Dashboard or with the CLI, and that updated secrets are available to functions without redeployment: https://supabase.com/docs/guides/functions/secrets

## Verification sequence

1. Confirm the secret *names* are present in Supabase; do not copy or expose their values.
2. Open the YOBBUKO operations console and refresh **Préparation du lancement**.
3. Confirm the SMS/OTP, notification worker and scheduler checks are all marked valid. A green readiness check confirms configuration presence, not a successful carrier delivery.
4. Before any customer messaging, arrange a controlled test using a YOBBUKO-owned/test number whose holder has explicitly agreed to receive the message. Confirm Orange API acceptance and handset receipt separately.
5. Inspect the Edge Function logs for successful processing and the notification record status. Redact phone numbers, provider references and all credentials from any shared evidence.
6. Confirm a failure does not mark a message as sent, and verify retries do not create duplicate customer notifications.
7. Only after these checks, document the test date, test number owner/consent, message type, provider result and handset result in the pilot scorecard. Do not store the actual phone number, OTP or credentials in the scorecard.

## Current observed state

The live notification-worker logs on 25 December 2026 showed:

- Supabase URL available.
- Orange client ID absent.
- Orange client secret absent.
- Sender address absent.
- Worker safely skipped its cycle; no notification SMS was attempted in those blocked cycles.

Therefore Orange SMS is **not configured or verified**. Do not describe OTP delivery or customer notifications as operational until the controlled test above passes.

## Security rules

- Never commit populated `.env` files. The tracked `supabase/functions/.env.example` is a names-only template.
- Never send secrets in chat or place them in GitHub Actions variables unless a separately reviewed deployment design explicitly requires it.
- Never expose the Supabase service-role key to a mobile app or browser.
- Do not send unsolicited test messages to customers.
- Do not activate the live pilot solely because secrets exist; complete the full controlled lifecycle and device tests as well.
