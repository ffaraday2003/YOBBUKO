# YOBBUKO controlled pilot test plan

Status: prepared for internal QA; not evidence that the tests have been executed. Record each session using the [pilot scorecard template](PILOT_SCORECARD_TEMPLATE.md).

## Test environment and safety

- Use a dedicated test customer and a dedicated approved test rider.
- Use a test phone number controlled by the project team.
- Use Dakar coordinates inside an active service zone configured with a current fare rule.
- Do not use a real customer's phone number, live parcel, or production delivery as a test fixture.
- Confirm Orange SMS credentials, sender approval and account credit before sending any test SMS.
- Keep the pull request in draft until all release gates pass.

## Customer flow

1. Sign in with the test customer's Senegal-format phone number and verify the OTP.
2. Request device location permission; verify denial is handled without a crash and manual map selection remains usable.
3. Select pickup and drop-off points inside the active service zone.
4. Request a quote and confirm the fare is displayed in XOF and expires as expected.
5. Create a delivery; verify exactly one delivery exists, with the quoted fare and customer ownership.
6. Simulate a lost client response after server commit, then retry using the same quote. Verify the RPC returns the original delivery ID and no second delivery is created.
7. Verify the recovered-order path rechecks dispatch and shows the current delivery state.
8. Cancel a pending delivery and verify it cannot be dispatched afterward.
9. Verify a customer cannot read another customer's delivery or tracking details.

## Rider flow

1. Sign in with the dedicated rider account and complete rider onboarding.
2. Verify an unapproved rider cannot become available or receive an offer.
3. Have an admin approve the test rider.
4. Enable availability and grant location permission.
5. Verify location updates are sent while available and stop after going offline or leaving the rider screen.
6. Dispatch a pending test delivery; verify only one active offer is created for the rider.
7. Accept the offer; verify the delivery becomes accepted and the rider cannot receive another active delivery.
8. Reject a separate offer; verify the delivery can return to dispatch and the rider's availability is restored correctly.
9. Confirm pickup; verify the delivery enters picked-up status.
10. Enter an incorrect delivery PIN and verify the delivery remains incomplete and attempt limits are enforced.
11. Enter the correct PIN; verify delivery completion and rider availability restoration.

## Phase 1 fare and service-zone regression checks

- Run `supabase/tests/delivery_quote_contract_test.sql` in the disposable local Supabase test database.
- Confirm the 1–5 km minimum, 8 km, 10 km, 15 km and 20 km example prices match the Phase 1 tariff document.
- Confirm the 15% platform commission and 85% rider share before incentives.
- Confirm a point inside the zone and a point exactly on the boundary are covered, while a point outside is rejected.
- These are deterministic formula and spatial-semantics tests; they do not prove the production commune polygon is accurate. Validate the official boundary geometry separately before activating a live zone.

## Dispatch and concurrency

- Trigger two dispatch requests for the same pending delivery concurrently. Only one rider assignment may win.
- Verify a retry for an already assigned, accepted or picked-up delivery returns the existing state without assigning a second rider.
- Verify expired offers are released and can be offered to another eligible rider.
- Verify rejected or expired riders are not immediately re-offered the same delivery.
- Verify stale rider locations are excluded from dispatch.

## PIN and notifications

- Issue a six-digit delivery PIN and retry issuance with the same PIN. Verify the same PIN remains valid and no duplicate active PIN is created.
- Verify only the delivery's customer can issue the PIN.
- Verify the PIN is accepted only for the assigned rider's active delivery and expires after its configured lifetime.
- After Orange configuration is confirmed, send one consented test OTP and one consented delivery-status SMS to the controlled test number.
- Verify SMS failure is surfaced without falsely reporting that a message was sent.
- Verify queued notifications are claimed once and are not duplicated on worker retries.

## Security and release checks

- Re-run Supabase Security Advisor and review all remaining findings.
- Confirm PostGIS has been moved non-destructively to `extensions` by Supabase Support; then re-test service-zone coverage, quoting, dispatch distance and tracking.
- Confirm application tables retain RLS and client roles cannot directly mutate protected records.
- Run the GitHub application checks and confirm both Android and iOS Expo exports succeed.
- Complete physical-device tests on at least one supported Android device and one supported iPhone.
- Record test date, app commit, tester, result and defect reference for every test.

## Boundary source control

Use the [Dakar boundary source and validation protocol](DAKAR_BOUNDARY_DATA_SOURCE_AND_VALIDATION.md) to acquire, reconcile and review the ONDDL commune GeoJSON before preparing any live service-zone geometry. The source has been identified, but the production geometry is not yet validated or activated.

## Current known blockers

- The live project currently has zero service-zone rows, zero fare-rule rows and zero rider profiles. Customer quoting/booking therefore cannot complete until the operator defines and activates the Dakar service boundary and approved tariff, then onboards and approves test riders. Do not invent or activate a production tariff or service polygon from assumptions.
- Orange SMS provider secrets and sender/account readiness are not yet verified in the Edge Function runtime.
- Supabase Support's non-destructive PostGIS move remains outstanding; `public.spatial_ref_sys` is still the critical Security Advisor finding.
- Physical device and end-to-end customer/rider pilot tests have not been executed. This document is a procedure, not evidence of successful tests.
- EAS build profiles now include the project's public Supabase URL and publishable key. The restricted Google Maps Android key and Expo/EAS project credentials still need to be available in the build environment.
