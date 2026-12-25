# YOBBUKO Mobile MVP

Expo / React Native application shared by iOS and Android.

## Included in this build
- Supabase phone OTP authentication and session persistence.
- Customer delivery quote using the server-side \`quote_delivery\` RPC.
- Delivery creation using \`create_delivery_from_quote\`, then dispatch through the deployed \`dispatch-delivery\` Edge Function.
- Customer delivery history, Realtime refresh, pending-order cancellation and dispatch retry.
- Fresh rider location tracking for the customer's active delivery; stale locations are not shown as live.
- Six-digit delivery PIN issuance through the deployed \`issue-delivery-pin\` Edge Function.
- Rider application, approval state, availability, foreground GPS updates, offer acceptance/rejection, pickup and PIN-verified completion.

## Setup
1. Install Node.js 20.19.4 or newer.
2. Copy \`.env.example\` to \`.env\`.
3. Set the Supabase URL and publishable key for project \`ykzaibnvikdmmjjbcopu\`.
4. From this directory run \`npm install\`.
5. Run \`npx expo install --check\` and align Expo-managed package versions if required.
6. Run \`npm run typecheck\`, then \`npm start\` and scan the Expo Go QR code.
7. For device builds, install the EAS CLI and authenticate with the Expo account that owns this app. Run \`eas build --profile preview --platform android\` for an installable test APK; use \`eas build --profile production --platform android\` for the Play Store AAB.

For native Android maps, set GOOGLE_MAPS_API_KEY in the local build environment or EAS environment. app.config.ts adds it to the Android native configuration only when supplied. Do not store a real key in Git.

Never put a Supabase service-role key, Orange API secret, or SMS hook secret in the mobile application.

## Known MVP boundaries
- Pickup and destination can be selected by tapping the interactive Dakar map. Separate markers, best-effort reverse geocoded address suggestions, device-GPS shortcuts and editable coordinates are available. Provider-backed autocomplete and turn-by-turn routing are not implemented.
- GPS updates are foreground-only in this iteration; background rider tracking and push notifications are not implemented.
- Payment methods are not enabled until merchant credentials, webhooks and reconciliation are fully verified.
- Rider onboarding creates a rider application; document upload and operations approval remain an operations workflow.
- This is a development MVP, not a production release. Complete dependency checks, device testing, RLS tests, privacy review and field pilot before accepting real orders.
