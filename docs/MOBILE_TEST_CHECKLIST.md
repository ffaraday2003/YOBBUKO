# YOBBUKO pilot test checklist

Use a Supabase staging project and test accounts only. Do not create real customer deliveries or collect real payments during development checks.

## Test identities
- Customer: a phone number you control and can receive OTP on.
- Rider: a separate phone number; submit rider application, then approve it using an admin account.
- Admin: a separate account whose \`profiles.role\` is already \`admin\`.
- Confirm the Orange SMS hook and sender configuration before expecting OTP messages.

## Customer mobile flow
1. Install the preview build or run Expo Go from \`apps/mobile\`.
2. Sign in with the customer phone number and verify the SMS OTP.
3. Confirm the profile loads and customer screen is displayed.
4. Select pickup and destination by tapping the interactive Dakar map; confirm separate markers and reverse-geocoded address suggestions. Edit the labels or GPS coordinates, and also test the device-GPS buttons and manual coordinate fallback.
5. Request a quote; confirm fare and distance come from Supabase.
6. Create a delivery and confirm it appears in history.
7. If no rider is available, retry dispatch from the pending delivery card.
8. Once a rider is assigned, issue the six-digit delivery PIN and confirm the SMS status shown by the app.
9. Confirm fresh rider tracking appears only while the backend reports a recent position.

## Rider mobile flow
1. Sign in with the rider phone number.
2. Submit the rider application.
3. From the admin console, approve the rider.
4. Return to rider app, refresh approval state, and go online.
5. Confirm foreground GPS updates are recorded while the rider screen is active.
6. Accept an assigned offer or reject it; verify the delivery is returned to dispatch appropriately.
7. Confirm pickup.
8. If two deliveries are simultaneously in `picked_up`, enter a different PIN in each card and confirm the inputs remain independent.
9. Enter the customer's delivery PIN for the selected delivery and complete it; verify a wrong PIN does not advance the status.
10. Simulate a temporary profile-query failure on rider login and confirm the screen shows a retry action instead of an endless spinner.
11. Confirm rider availability and customer delivery history update.

## Admin console flow
1. Run \`npm install\` and \`npm run dev\` from \`apps/admin\`.
2. Sign in with an authorized admin phone.
3. Verify deliveries, pending riders and audit entries are visible.
4. Approve a test rider.
5. Assign a pending test delivery to the nearest eligible rider.
6. Verify approval/assignment actions appear in the audit log.

## Release gates still required
- iOS and Android physical-device tests, including network loss and app resume.
- OTP delivery and Orange sender approval confirmation.
- RLS and privileged RPC tests with separate customer, rider and admin identities.
- Stale GPS behavior, location consent, retention and privacy review.
- Android/iOS physical-device map rendering, reverse geocoding, destination pin UX and production Google Maps SDK key configuration for Android store builds.
- Payment provider sandbox, idempotent webhooks and reconciliation.
- Rider document collection/review, support and incident workflows.
- Insurance, regulatory and operational sign-off before public launch.
