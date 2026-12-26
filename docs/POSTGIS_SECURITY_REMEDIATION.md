# PostGIS security remediation

## Current project findings

The YOBBUKO Supabase project currently has PostGIS 3.3.7 installed in the `public` schema. The extension is not relocatable with `ALTER EXTENSION ... SET SCHEMA`, and the `anon` role can write to `public.spatial_ref_sys`.

Seven application columns use the PostGIS `geography` type:

- `public.deliveries.pickup_location`
- `public.deliveries.dropoff_location`
- `public.delivery_quotes.pickup_location`
- `public.delivery_quotes.dropoff_location`
- `public.rider_location_history.location`
- `public.rider_profiles.current_location`
- `public.service_zones.boundary`

The security advisor findings on `spatial_ref_sys` and PostGIS functions are caused by the extension being installed in the exposed `public` schema. Enabling RLS on the extension-owned table is not a valid fix: Supabase's `supabase_admin` role owns the extension objects.

## Required remediation

Because application tables already depend on PostGIS geography columns, use the Supabase Support-assisted move to the `extensions` schema. Do not drop/re-create PostGIS or its dependent objects as an ad-hoc fix.

Support request:

> Please move the PostGIS 3.3.7 extension in project `ykzaibnvikdmmjjbcopu` from `public` to `extensions` using your supported non-destructive procedure. This project has application geography columns in deliveries, delivery_quotes, rider_location_history, rider_profiles, and service_zones. Please preserve all data, indexes, views, functions, and extension-owned reference rows.

## Pre-move checks

- The PostGIS extension is in `public`, version 3.3.7, and `extrelocatable = false`.
- The `anon` role has write privileges on `public.spatial_ref_sys`.
- The application functions that use PostGIS must retain a search path containing `extensions` after the move. `assign_nearest_rider`, `get_delivery_tracking`, `quote_delivery`, and `update_rider_location` already set `search_path = public, extensions`. `activate_rider_with_location` uses fully qualified `extensions.*` names with an empty search path.
- Re-scan every function that references PostGIS before Support performs the move.


The PostGIS extent helper overloads in `public` are owned by `supabase_admin` as extension objects; the SQL editor's `postgres` role cannot change their ACLs. The Security Advisor may therefore continue reporting these extension-owned `SECURITY DEFINER` helpers until Supabase Support relocates PostGIS to `extensions`. Do not attempt to change extension ownership or drop/recreate the extension to suppress the warning.

## Post-move verification

1. Confirm `pg_extension.extnamespace` resolves to `extensions`.
2. Confirm the Security Advisor no longer reports PostGIS objects in `public`.
3. Test delivery quotes inside and outside service zones.
4. Test rider-location updates and delivery tracking.
5. Test database triggers and any database webhooks that touch geography columns.
6. Restart application connection pools if existing connections retain the old PostGIS schema resolution.

Do not add the `extensions` schema to the Data API exposed schemas.
