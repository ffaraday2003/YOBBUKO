# Mobile MVP build notes

## Existing Supabase project inspected
- Project ref: `ykzaibnvikdmmjjbcopu`; region: `eu-west-1`.
- Active Edge Functions include `dispatch-delivery`, `issue-delivery-pin`, `yobbuko-send-sms`, `yobbuko-delivery-notification`, `platform-readiness`, and `admin-operations`.
- Auth trigger `handle_new_auth_user` creates a customer profile from the verified phone and optional `full_name` metadata.
- Delivery pricing is server-side through `quote_delivery`; delivery creation is through `create_delivery_from_quote`.
- Rider workflow RPCs include `apply_as_rider`, `set_rider_availability`, `update_rider_location`, `accept_delivery`, `confirm_delivery_pickup`, and `confirm_delivery_dropoff`.

## Client security
- The mobile client uses only the publishable key.
- Never bundle service-role, Orange API or webhook secrets.
- Do not let the app directly write delivery status, fare, role, rider approval, ledger or PIN hash.
- Delivery PIN is generated with Expo Crypto and issued through the authenticated Edge Function.
- Server quote is authoritative. A dispatch failure after order creation must not cause duplicate order submission.

## Current database security status
The live security review is maintained in [SUPABASE_SECURITY_REVIEW_2026-12-25.md](SUPABASE_SECURITY_REVIEW_2026-12-25.md). Its current findings supersede the older preliminary advisory notes in this file.

- RLS is enabled on all 15 application tables.
- No direct INSERT, UPDATE or DELETE grants exist for `anon` or `authenticated` on application tables.
- The remaining extension-related exception is PostGIS's extension-owned `public.spatial_ref_sys` table. It is owned by `supabase_admin`; ordinary project-role REVOKE or RLS changes did not alter its effective ACLs.
- Do not attempt to fix this by dropping PostGIS or running ordinary `ALTER EXTENSION ... SET SCHEMA`. The application has spatial columns that depend on PostGIS. Supabase Support must perform the documented non-destructive move to `extensions`.
- The SECURITY DEFINER RPCs used by the app are intentional authenticated API boundaries. Do not blanket-revoke them; continue to validate caller identity, ownership, role and delivery-state transitions in their implementations.

## Notification worker status
- The scheduled `yobbuko-notification-worker` is deployed and runs once per minute.
- Its internal-token check was tested: an invalid token receives HTTP 401.
- The authorized worker currently returns HTTP 503 because the Orange client ID, client secret and sender address are absent from the Edge Function runtime.
- Set provider credentials only in Supabase Dashboard → Edge Functions → Secrets. Never commit credentials or paste them into chat.
- After configuring secrets, verify the worker succeeds and run a real, consented SMS test. Confirm Orange sender approval and account credit/bundle as well.

## Customer map selection
- The mobile app includes interactive Dakar map selection for pickup and destination using `react-native-maps` 1.20.1, aligned with Expo SDK 54.
- Map taps set the selected point's GPS coordinates and request a reverse-geocoded address suggestion; customers can edit labels and coordinates before requesting a server quote.
- Expo Go supports development testing. Android production builds require a Google Maps SDK key to be supplied through build configuration; do not commit API keys to the repository.

## Build and pilot readiness
- EAS profiles are configured for development, internal preview (Android APK), and production (Android app bundle).
- The preview profile is intended for internal testing, not public release.
- Follow [MOBILE_TEST_CHECKLIST.md](MOBILE_TEST_CHECKLIST.md) using staging data and separate customer, rider and admin test accounts.
- Release gates include the PostGIS support-assisted move and spatial regression tests, Orange SMS verification, full customer-to-rider lifecycle tests, physical iOS/Android device testing, and operational sign-off before a public Dakar pilot.
