# YOBBUKO controlled pilot scorecard

Status: blank operational evidence template. No pilot results or acceptance thresholds are implied by this document.

Use one copy per pilot session or reporting period. Record only test deliveries and consented operational data. Do not enter customer names, full phone numbers, exact home addresses, OTPs, delivery PINs, access tokens or other secrets.

## Session record

| Field | Entry |
|---|---|
| Pilot/session ID | |
| Date and time window (Africa/Dakar) | |
| Environment (local/staging/production) | |
| App commit SHA and build identifier | |
| Service zone/configuration version | |
| Tariff/rule version | |
| Test lead | |
| Customer/rider device models and OS versions | |
| Test accounts verified as controlled test identities | |
| Known incidents or deviations | |

## Delivery funnel

Record counts for the same reporting window. Explain exclusions and avoid mixing test and real deliveries.

| Measure | Count | Definition / notes |
|---|---:|---|
| Quote requests | | Server quote requests received |
| Valid quotes returned | | Quotes accepted by server validation |
| Delivery creation attempts | | Client create requests, including retries |
| Unique deliveries created | | Distinct server delivery IDs; retries are not new deliveries |
| Dispatch attempts | | Server dispatch attempts |
| Offers issued | | Distinct rider offers created |
| Offers accepted | | Offers accepted by an eligible rider |
| Pickups confirmed | | Deliveries moved to picked-up state |
| Deliveries completed | | Deliveries completed through the authorized PIN flow |
| Customer cancellations | | Cancelled by customer before dispatch/pickup |
| Expired/unassigned | | Remained unassigned or expired within the reporting window |

Useful derived measures (calculate only when denominator is non-zero):
- Quote validity rate = valid quotes / quote requests.
- Creation idempotency = duplicate deliveries created from retries (expected observed count: 0).
- Offer acceptance rate = accepted offers / offers issued.
- Completion rate = completed deliveries / unique deliveries created. State cohort/window rules if deliveries remain in progress.
- Cancellation rate = customer cancellations / unique deliveries created.

## Service quality

| Measure | Value | Measurement method / notes |
|---|---|---|
| Quote response time (p50 / p95) | | Server-side timestamps; report units |
| Time from creation to first offer (p50 / p95) | | Server-side timestamps |
| Time from offer to acceptance (p50 / p95) | | Server-side timestamps |
| Time from acceptance to pickup (p50 / p95) | | Server-side timestamps |
| Time from pickup to completion (p50 / p95) | | Server-side timestamps |
| Failed or retried API operations | | Separate transient retries from final failures |
| GPS/location errors | | Include permission denial and stale-location cases |
| SMS delivery outcomes | | Distinguish queued, provider-accepted, delivered, failed and blocked; never infer delivery from HTTP 200 alone |
| Customer/rider reported issues | | Categorize without identifying details |

## Financial reconciliation (XOF)

Use server-recorded quote and ledger values. Do not infer collected cash from a completed delivery.

| Measure | Amount (XOF) | Source / notes |
|---|---:|---|
| Quoted delivery value | | Sum of final server quotes |
| Platform commission accrued | | Ledger amount; tariff version recorded above |
| Rider share accrued | | Ledger amount before any separately recorded incentives |
| Cash collected and reconciled | | Only amounts physically reconciled |
| Refunds/adjustments | | Reference internal transaction IDs, not payment credentials |
| Incentives paid | | Record separately from base rider share |
| Unreconciled difference | | Explain each variance |

## Safety, security and support

For each scenario mark Pass, Fail, Not run, or Blocked. Attach a non-sensitive defect reference.

| Scenario | Result | Defect/reference and notes |
|---|---|---|
| Unapproved rider cannot go online or receive offers | | |
| Rider location collection stops when off duty | | |
| Customer cannot read another customer's delivery | | |
| Duplicate create retry does not create a second delivery | | |
| Concurrent dispatch does not assign multiple riders | | |
| Incorrect PIN cannot complete delivery | | |
| Only assigned rider can complete the delivery | | |
| Out-of-zone pickup/drop-off is rejected | | |
| Boundary behavior matches approved polygon | | |
| SMS failure is visible and not reported as sent | | |
| Admin actions are access-controlled and audited | | |
| Incident escalation and customer support process tested | | |

## Decision log

| Decision | Entry |
|---|---|
| Issues requiring immediate pause | |
| Defects requiring correction before next session | |
| Operational changes proposed | |
| Evidence reviewed (test run IDs, defect IDs, sanitized logs) | |
| Decision (continue testing / repeat / pause / request release review) | |
| Decision owner and date | |

## Interpretation rules

- Establish acceptance thresholds with the operating team before the pilot; this template intentionally supplies no invented targets.
- Report sample size and time window alongside every percentage or percentile.
- Separate app defects, network/provider failures, rider coverage constraints and operational process failures.
- A successful CI build is not evidence of a successful physical-device or end-to-end pilot.
- A completed delivery is not proof of payment collection, SMS delivery or customer satisfaction.
- Do not enable public ordering or real deliveries solely because this scorecard is populated. Release requires the documented security, service-zone, provider, device, operational and legal gates to be independently cleared.
