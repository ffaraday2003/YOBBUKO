# YOBBUKO mobile app

Expo / React Native application for the YOBBUKO customer and rider experiences on iOS and Android.

## Requirements
- Node.js 22.13.x and npm
- Expo Go for a device preview, or native build tooling for device builds

## Setup
1. Copy `.env.example` to `.env`.
2. Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for the YOBBUKO Supabase project.
3. For standalone Android builds, set `GOOGLE_MAPS_API_KEY` to a restricted Google Maps key; `app.config.js` injects it through the `react-native-maps` config plugin. Expo Go supplies its own map configuration.
4. Install the pinned dependencies with `npm ci` (the committed `package-lock.json` keeps installs reproducible).
5. Run `npm start` and scan the QR code with Expo Go.

## Implemented
- French-first YOBBUKO mobile shell.
- Phone-number OTP sign-in and verification using Supabase Auth.
- Persistent mobile auth sessions using AsyncStorage and foreground token refresh.
- Profile and role loaded from the protected `profiles` table; the app does not expose a client-side role switch.
- Customer map-based pickup/drop-off selection and server-calculated XOF fare quotes.
- Customer delivery creation from a valid, unexpired quote, followed by dispatch invocation.
- Customer and rider delivery lists from the authenticated user's own records.
- Realtime delivery status refresh through the published `deliveries` table, subject to row-level security.
- Customer live delivery map with pickup, destination and the rider's last fresh position; tracking refreshes every 15 seconds while the tracking screen is open.
- Approved rider foreground GPS sharing while online or handling an active delivery, using the server-validated `update_rider_location` RPC. Sharing stops when the rider is offline or the app is closed.
- Rider application through the server-side `apply_as_rider` RPC.
- Rider approval status and online/offline availability through the server-side `set_rider_availability` RPC.
- Rider delivery actions through server-side accept, reject, pickup and time-limited drop-off PIN RPCs.
- Foreground GPS sharing only while an approved rider is online or has an active delivery; it stops automatically when the rider goes offline or the active delivery ends. The app requests no background location permission.
- Rider delivery completion never reads or exposes the stored PIN hash.

## Configuration still required
- Enable Supabase Phone Auth and configure a supported SMS provider or a verified Auth Send SMS Hook before real OTP sign-in can work. The separate Orange transactional-SMS Edge Function does not automatically configure Supabase Auth OTP delivery.
- Add the YOBBUKO Supabase URL and publishable key to the local `.env`; never place service-role keys or provider secrets in the app.
- Configure and validate Dakar service-zone boundaries and active fare rules before customers can request quotes; the app rejects locations outside configured zones.
- Background/closed-app rider location updates. The current implementation deliberately shares location only while the app is open and requests no background permission.
- Integrate and test payment providers, and finish operational launch checks.

## Security notes
- The role shown in the app is read from the database profile and is not user-selectable.
- Rider approval, availability, dispatch acceptance, pickup and delivery completion are enforced by backend RPCs.
- All customer/rider data access remains subject to Supabase RLS.
- The Expo fingerprint toolchain's transitive `minimatch` dependency is overridden to patched `11.0.27`; keep this override and the npm lockfile synchronized.
- Do not accept live orders until SMS, zone/fare setup, payment providers, insurance, and operational/legal launch checks are complete.

## Checks
Run `npm ci`, `npm run typecheck`, `npx expo install --check`, and `npx expo-doctor` from this directory. CI also audits dependencies and exports Android and iOS bundles.
