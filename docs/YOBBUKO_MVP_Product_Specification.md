# YOBBUKO — MVP Product Specification

**Product:** Motorcycle-first delivery platform for Dakar, Senegal  
**Launch language:** French  
**Platforms:** Customer iOS/Android app, rider iOS/Android app, responsive web operations console  
**Tagline:** La livraison, simplement.

## Product scope
A single shared mobile codebase serves customers and riders through role-gated navigation. Operations staff use a separate responsive web console. The first release focuses on intra-city deliveries; merchant tools and intercity/multi-country services are out of MVP scope.

## Customer journey
1. Register/sign in by phone with OTP.
2. Maintain profile, saved addresses and recipient details.
3. Enter pickup/dropoff, parcel category and instructions.
4. Receive a server-calculated price before confirming.
5. Select only an enabled payment method (cash, Wave or Orange Money after provider approval and integration).
6. Follow order status and permitted rider location.
7. Confirm receipt using a time-limited PIN or approved proof.
8. View history, rate service and report an issue.

## Rider journey
1. Submit identity, licence, motorcycle, insurance and payout documents.
2. Wait for administrative approval; unapproved riders cannot receive jobs.
3. Toggle availability and share location only while working.
4. Receive offer with pickup/dropoff summary, distance, expected earnings and expiry.
5. Accept/decline, navigate to pickup, confirm collection and complete delivery.
6. View trip history, earnings, platform commission and any separately approved rewards.
7. Access support and incident/emergency reporting.

## Operations console
- Live operations map and order list with filters.
- Customer and rider management, document review and rider approval.
- Automatic dispatch and manual assignment/reassignment.
- Service zones, hours, tariffs, fees and commission configuration.
- Payment/refund/reconciliation views.
- Incident and complaint handling with audit trail.
- Metrics: volume, delivery time, acceptance, cancellation, completion, revenue and zone performance.

## Delivery lifecycle
Request → server pricing → eligible-rider dispatch → rider acceptance → pickup → transit → recipient PIN/proof → settlement and audit.

## Safety and compliance requirements
- Server is authoritative for price, roles, commission, rider eligibility, assignment and status transitions.
- No plaintext passwords or OTPs; keep secrets server-side.
- Request location permission explicitly; track only when operationally necessary.
- Minimize personal data and define retention/access/deletion policies.
- Never store payment-card data; use approved hosted/tokenized payment flows.
- Confirm Senegal regulatory, insurance, contractual, tax and data-protection requirements before public operations.

## MVP acceptance
- Customer and rider flows work on representative iOS and Android devices.
- End-to-end request, assignment, acceptance, pickup and completion work.
- Admin can view, assign, reassign and resolve deliveries.
- Fare, commission and rider payout are reproducible and auditable.
- Notifications, offline/network recovery, refusals, cancellations and incidents are tested.
- Security, backup/restore and load testing pass.
- Terms, privacy, insurance and required authorizations are approved before public launch.

## Commercial assumptions (configurable, not hard-coded)
Working assumptions for pilot validation: average fare 2,500 XOF, platform commission 15%, rider share 85%, target productivity 12 deliveries per rider per day. These are configurable hypotheses, not fixed pricing commitments.

## Launch gates
No real delivery orders should be accepted until provider integrations, regulatory obligations, insurance and operational procedures are approved.
