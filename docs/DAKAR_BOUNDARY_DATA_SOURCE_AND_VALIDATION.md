# Dakar Phase 1 service-zone boundary data: source and validation protocol

Status: source identified; production geometry has **not** been downloaded, inspected, reconciled or activated. This document is not authorization to create a live service zone.

## Primary source identified

The ONDDL (Observatoire national de la Décentralisation et du Développement local) map page publishes a direct commune-boundary GeoJSON resource:

- ONDDL map and source notes: https://onddl.sn/carte-collectivites/
- ONDDL downloadable source catalogue: https://onddl.sn/decentralisation/gouvernance-proximite/
- Direct commune-boundary GeoJSON: https://onddl.sn/wp-content/plugins/cartoia/assets/territories/admin4.geojson
- ONDDL describes the commune contours as OpenStreetMap contributors / Geofabrik, extract dated 4 October 2026, under ODbL.
- ONDDL says administrative attachments use its territorial directory.
- ONDDL separately identifies OCHA / HDX COD-AB administrative boundaries, reference 20 May 2024, under CC BY-IGO.

The ONDDL page reports 545 commune contours displayed, while its territorial directory references 553 communes (2024) and the page's broader directory lists 601 territorial entries. These counts are not interchangeable. Reconcile the exact feature count and administrative levels in the downloaded GeoJSON before selecting features.

## Source interpretation

The GeoJSON is an OSM-derived commune-contour layer, not a government-certified cadastral survey. ONDDL is the publishing source and provides the administrative attachment context. The OCHA COD-AB dataset describes administrative levels 1–3 (region, department, arrondissement) and is a separate source; it should not be silently substituted for commune polygons.

The source page and licenses must be retained with any derived geometry:
- OSM-derived commune geometry: preserve ODbL attribution and applicable share-alike obligations.
- OCHA / HDX COD-AB boundaries: preserve CC BY-IGO attribution and applicable terms.
- ONDDL directory: retain the version/date and the mapping used to attach communes to arrondissements.

## Required processing before a live zone can exist

1. Acquire the exact GeoJSON from the ONDDL direct resource and preserve the original file unchanged with retrieval date, source URL, byte size and SHA-256 checksum.
2. Parse the GeoJSON and inventory feature count, geometry types, CRS, properties, duplicate names, invalid geometries and empty geometries.
3. Reconcile feature names and administrative attachments against the ONDDL territorial directory. Do not infer arrondissement membership from names alone.
4. Confirm the Phase 1 service-area definition with operations. The current proposed footprint is Dakar Centre–Ouest, but the prior arrondissement/commune list must be reconciled against the 2026 administrative directory before selecting polygons.
5. Select only validated communes in the approved footprint. Explicitly exclude Île de Gorée and all areas outside the approved Phase 1 scope.
6. Dissolve selected commune geometries into one contiguous multipolygon; repair invalid geometries only with a logged, reproducible method.
7. Inspect the resulting geometry on a map with commune labels, coastlines, road access and excluded areas visible. Check holes, disconnected components, overlaps, water areas and sliver polygons.
8. Test representative inside, outside and exact-boundary points for each edge and exclusion. Record the coordinates and expected result in a regression fixture.
9. Record source attribution, selected feature IDs/names, transformation steps, geometry hash, reviewer and approval date.
10. Only after review, prepare a migration/seed file for the staging environment. Do not insert into production or activate a service zone as part of data acquisition.

## Activation gates

- Source file retrieved and checksum recorded.
- ONDDL administrative mapping reconciled.
- Phase 1 commune list explicitly approved.
- Dissolved geometry reviewed and visually inspected.
- Spatial regression tests pass, including boundary and excluded-area tests.
- PostGIS security remediation completed by Supabase Support and spatial functions re-tested.
- Tariff and zone configuration reviewed and approved separately.
- Test riders and controlled customer/rider device testing completed.

Until every gate is cleared, live `service_zones` and `fare_rules` should remain unconfigured and customer booking should remain unavailable.
