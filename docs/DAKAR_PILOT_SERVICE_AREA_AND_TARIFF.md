# YOBBUKO — recommended Dakar pilot service area and tariff

**Decision status:** Approved commercial direction for a controlled, phased launch. The first release is deliberately limited to the Dakar Centre–Ouest core; it is not a region-wide launch. This document is not evidence that the live service zone or tariff has been activated.

## 1. Launch strategy: start with one compact operating zone

YOBBUKO will launch with one contiguous motorcycle-delivery zone covering the three central/western arrondissements identified by the City of Dakar:

- **Dakar-Plateau arrondissement:** Dakar-Plateau, Médina, Gueule Tapée–Fass–Colobane, and Fann–Amitié–Point E.
- **Grand-Dakar arrondissement:** Biscuiterie, Dieuppeul–Derklé, Grand Dakar, Hann-Bel Air, HLM, and Sicap-Liberté.
- **Almadies arrondissement:** Mermoz–Sacré-Cœur, Ngor, Ouakam, and Yoff.

Exclude Île de Gorée from motorcycle service because it is not road-connected to the peninsula. Exclude the Parcelles Assainies arrondissement (Cambérène, Grand Yoff, Parcelles Assainies and Patte d’Oie), and exclude Pikine, Guédiawaye, Keur Massar and Rufisque from the first release.

The objective is to concentrate the initial rider fleet and customer acquisition in a manageable, contiguous area. The app must reject out-of-zone pickup or drop-off points clearly rather than accepting orders that operations cannot reliably fulfil.

### Phased expansion

| Phase | Coverage | Release rule |
|---|---|---|
| 1 — Initial pilot | Dakar-Plateau, Médina, Gueule Tapée–Fass–Colobane, Fann–Amitié–Point E, plus the six Grand-Dakar communes and four Almadies communes listed above | Launch only after the Phase 1 polygon, fare rule, rider cohort and end-to-end controls pass validation. |
| 2 — Inner suburbs | Selected parts of Parcelles Assainies, Pikine and Guédiawaye | Add one validated zone at a time when rider supply, demand and service performance justify it. |
| 3 — Outer suburbs | Keur Massar and Rufisque | Add only after route economics, rider coverage and reliable delivery-time estimates are demonstrated. |

The later phases are roadmap candidates, not live service promises. No Phase 2 or Phase 3 location should be bookable until its own boundaries, dispatch coverage and economics have been approved and tested.

### Boundary implementation rule

The production service-zone column is a PostGIS geography polygon. A list of neighbourhood names or an approximate bounding box is not a safe substitute. Use the official City of Dakar arrondissement/commune listing to select the Phase 1 communes, then source the matching commune polygons from the ONDDL municipal GeoJSON layer (OpenStreetMap/Geofabrik, 4 October 2026, ODbL). Dissolve the selected commune geometries, exclude Gorée, inspect the resulting polygon on a map, and test representative pickup/drop-off points along every edge before activating it. Ensure the polygon excludes water and does not accidentally include excluded suburbs. Until that geometry has been sourced and validated, keep the live zone inactive.

## 2. Recommended motorcycle tariff (XOF)

| Parameter | Selected value |
|---|---:|
| Base fare | 200 FCFA |
| Distance rate | 140 FCFA per km |
| Minimum customer fare | 900 FCFA |
| Platform commission | 15% |
| Rider share before incentives | 85% |
| Currency | XOF |
| Effective period | Phase 1 pilot; review after first 500 completed deliveries |

The current quote function calculates distance using straight-line geodesic distance between the pickup and drop-off coordinates, then applies:

max(minimum fare, base fare + distance in km × per-km rate)

The selected values therefore mean: max(900, 200 + 140 × straight-line kilometres), rounded up to the next whole FCFA by the existing quote function. Do not advertise this as road-kilometre pricing.

### Indicative customer prices

| Straight-line distance | YOBBUKO quote |
|---:|---:|
| 1–5 km | 900 FCFA |
| 8 km | 1,320 FCFA |
| 10 km | 1,600 FCFA |
| 15 km | 2,300 FCFA |
| 20 km | 3,000 FCFA |

Actual quotes are calculated from the precise coordinates. These examples are not fixed zone-to-zone prices.

The Phase 1 tariff is not automatically suitable for longer suburban journeys. Before any expansion, test representative trips using road distance and expected travel time, then confirm customer price and rider net earnings for that zone. Do not extend the core tariff to an expansion zone merely by enlarging the polygon.

## 3. Competitive position

Publicly displayed Dakar benchmarks reviewed on 25 December 2026:

- Wassa Express: motorcycle minimum 600 FCFA and 115 FCFA/km; displayed examples 1,100 FCFA at 8 km and 1,900 FCFA at 15 km.
- GP Delivery: 1,050 FCFA for 0–5 km, 1,890 FCFA for 5–10 km, and 2,940 FCFA for 10–20 km, inclusive of its service fee.
- Yango Express Moto: published maximum minimum fare of 500 FCFA and up to 115 FCFA/km within the city, with dynamic pricing possible.

The proposed YOBBUKO tariff is deliberately positioned between the low-price Wassa/Yango references and GP Delivery's published bands. It is below GP's published 5–10 km and 10–20 km bands at comparable example distances, while remaining above the lowest-price competitor references. The intended value proposition is dependable dispatch, upfront quotes, order status, rider identity and PIN-confirmed handover—not being the absolute cheapest courier.

## 4. Phase 1 operating rules

- One simple motorcycle tariff for the initial pilot; no peak-hour multiplier or night surcharge at launch.
- No separate customer service fee during the pilot.
- No waiting, failed-delivery, return-trip or cash-collection surcharge until those rules are implemented transparently in the app and operations procedures.
- Quote only standard parcels that the operator has approved for the pilot. The current quote engine does not apply category-specific weight/size surcharges, so do not publish unsupported weight limits.
- Keep the 15% platform commission consistent with the current business model. Rider payout is 85% of the delivery fare before any separately approved incentive or reward pool.
- Do not accept an order outside the active Phase 1 polygon or when no eligible rider can reasonably fulfil it.
- Do not promise fixed delivery times until availability and travel-time estimates are reliable.
- Review actual rider earnings per active hour, acceptance rate, completion rate, cancellation rate and contribution margin after the first 100 and 500 completed deliveries.

## 5. Expansion gates

Before adding any new area:

1. Confirm adequate active rider coverage and demand in the existing zone.
2. Obtain authoritative commune boundary geometry and validate the proposed expansion polygon.
3. Test pickup/drop-off inclusion, excluded areas, boundary edge cases and road connectivity.
4. Validate representative road journeys, delivery-time estimates, customer prices and rider net earnings.
5. Insert the new service zone and any zone-specific fare rule inactive, then activate only after QA.
6. Confirm customer support and incident procedures can handle the added geography.

## 6. Initial activation gates

Do not insert or activate an approximate polygon. Before enabling real bookings:

1. Obtain authoritative boundary geometry for the Phase 1 communes and validate the dissolved polygon.
2. Run spatial regression tests for pickup inclusion, drop-off inclusion, excluded areas and boundary edge cases.
3. Insert the service zone inactive, insert the fare rule inactive, then activate both together after QA.
4. Confirm at least a small approved pilot rider cohort is onboarded and available.
5. Complete Orange SMS, Google Maps native key, EAS signing and controlled end-to-end device tests.

This is the selected Phase 1 commercial baseline. The polygon validation and remaining technical gates are deliberately separate from the commercial pricing decision.
