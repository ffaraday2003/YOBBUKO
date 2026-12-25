# YOBBUKO — recommended Dakar pilot service area and tariff

**Decision status:** Recommended operating baseline selected by the project owner's delegate for the controlled pilot. This document is not evidence that the live service zone or tariff has been activated.

## 1. Pilot service area

Start with a contiguous **Dakar Centre–Ouest** zone defined by commune boundaries, not an arbitrary radius. Use the three central/western arrondissements identified by the City of Dakar:

- **Dakar-Plateau arrondissement:** Dakar-Plateau, Médina, Gueule Tapée–Fass–Colobane, and Fann–Amitié–Point E.
- **Grand-Dakar arrondissement:** Biscuiterie, Dieuppeul–Derklé, Grand Dakar, Hann-Bel Air, HLM, and Sicap-Liberté.
- **Almadies arrondissement:** Mermoz–Sacré-Cœur, Ngor, Ouakam, and Yoff.

Exclude Île de Gorée from motorcycle service because it is not road-connected to the peninsula. Exclude the Parcelles Assainies arrondissement (Cambérène, Grand Yoff, Parcelles Assainies and Patte d’Oie), as well as the separate departments/urban areas of Pikine, Guédiawaye, Keur Massar and Rufisque. Add these as expansion zones after rider density, delivery completion rates and unit economics are demonstrated.

This gives YOBBUKO a clearly defined initial operating footprint based on 3 of Dakar's 4 arrondissements, while avoiding a premature promise of metropolitan-wide coverage.

### Boundary implementation rule

The production service-zone column is a PostGIS geography polygon. A list of neighbourhood names or an approximate bounding box is not a safe substitute for a validated polygon. Use the official City of Dakar arrondissement/commune listing to select the communes above, then source the matching commune polygons from the ONDDL municipal GeoJSON layer (OpenStreetMap/Geofabrik, 4 October 2026, ODbL). Dissolve the selected commune geometries, exclude Gorée, inspect the resulting polygon on a map, and test representative pickup/drop-off points along every edge before activating it. Ensure the polygon excludes water and does not accidentally include the excluded suburbs. Until that geometry has been sourced and validated, keep the live zone inactive.

## 2. Recommended motorcycle tariff (XOF)

| Parameter | Selected value |
|---|---:|
| Base fare | 200 FCFA |
| Distance rate | 140 FCFA per km |
| Minimum customer fare | 900 FCFA |
| Platform commission | 15% |
| Rider share before incentives | 85% |
| Currency | XOF |
| Effective period | Pilot launch; review after first 500 completed deliveries |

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

## 3. Competitive position

Publicly displayed Dakar benchmarks reviewed on 25 December 2026:

- Wassa Express: motorcycle minimum 600 FCFA and 115 FCFA/km; displayed examples 1,100 FCFA at 8 km and 1,900 FCFA at 15 km.
- GP Delivery: 1,050 FCFA for 0–5 km, 1,890 FCFA for 5–10 km, and 2,940 FCFA for 10–20 km, inclusive of its service fee.
- Yango Express Moto: published maximum minimum fare of 500 FCFA and up to 115 FCFA/km within the city, with dynamic pricing possible.

The proposed YOBBUKO tariff is deliberately positioned between the low-price Wassa/Yango references and GP Delivery's published bands. It is below GP's published 5–10 km and 10–20 km bands at comparable example distances, while remaining above the lowest-price competitor references. The intended value proposition is dependable dispatch, upfront quotes, order status, rider identity and PIN-confirmed handover—not being the absolute cheapest courier.

## 4. Pilot operating rules

- One simple motorcycle tariff for the initial pilot; no peak-hour multiplier or night surcharge at launch.
- No separate customer service fee during the pilot.
- No waiting, failed-delivery, return-trip or cash-collection surcharge until those rules are implemented transparently in the app and operations procedures.
- Quote only standard parcels that the operator has approved for the pilot. The current quote engine does not apply category-specific weight/size surcharges, so do not publish unsupported weight limits.
- Keep the 15% platform commission consistent with the current business model. Rider payout is 85% of the delivery fare before any separately approved incentive or reward pool.
- Review actual rider earnings per active hour, acceptance rate, completion rate, cancellation rate and contribution margin after the first 100 and 500 completed deliveries. Adjust the tariff only from observed operating data.

## 5. Activation gates

Do not insert or activate an approximate polygon. Before enabling real bookings:

1. Obtain authoritative boundary geometry for the selected neighbourhoods and validate the dissolved polygon.
2. Run spatial regression tests for pickup inclusion, drop-off inclusion, excluded areas and boundary edge cases.
3. Insert the service zone inactive, insert the fare rule inactive, then activate both together after QA.
4. Confirm at least a small approved pilot rider cohort is onboarded and available.
5. Complete Orange SMS, Google Maps native key, EAS signing and controlled end-to-end device tests.

This is the selected recommended pilot baseline. The polygon validation and remaining technical gates are deliberately separate from the commercial pricing decision.
