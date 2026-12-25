# Supabase Support request: non-destructive PostGIS relocation

**Project reference:** `ykzaibnvikdmmjjbcopu`  
**Project URL:** `https://ykzaibnvikdmmjjbcopu.supabase.co`

Hello Supabase Support,

Please assist with the documented, non-destructive relocation of the PostGIS extension from the exposed `public` schema to the `extensions` schema for this existing YOBBUKO project.

The project already contains application tables and indexes that depend on PostGIS spatial types, including `geography` columns used for pickup/drop-off coordinates, service-zone coverage, rider locations, distance-based quotes, dispatch and tracking. PostGIS is currently installed in `public` (version 3.3.7).

The Supabase Security Advisor reports:
- Critical: RLS disabled on extension-owned `public.spatial_ref_sys`.
- Warning: PostGIS extension installed in `public`.
- Warning: three extension-owned `public.st_estimatedextent` SECURITY DEFINER overloads remain executable by `anon` and `authenticated`.

The project SQL role cannot change the ACLs on these `supabase_admin`-owned PostGIS objects. A live catalog check confirms `public.spatial_ref_sys` is owned by `supabase_admin` and currently has effective INSERT, SELECT, UPDATE, DELETE and other table grants for both `anon` and `authenticated`, plus SELECT granted to PUBLIC. An ordinary migration-level REVOKE did not change the effective grants. We have deliberately not attempted to change extension ownership, enable RLS on this extension-owned table without a supported policy, drop PostGIS, or use `DROP EXTENSION ... CASCADE`, because that could break spatial lookups or destroy dependent spatial objects and data.

An additional read-only catalog review found `pg_net` version `0.20.4` installed in `extensions`. Its `net` schema currently grants USAGE to `anon` and `authenticated`, and the extension-owned `net.http_request_queue` and `net._http_response` tables have PUBLIC table ACLs (`arwdm`) with RLS disabled. The active PostgREST exposed-schema list could not be confirmed from the available SQL session, so we are not asserting that these objects are reachable through REST. Supabase's December 2026 changelog states that `pg_net` 1.0.0 removes PUBLIC access to the `net` schema and enables RLS on its tables. Please assess whether this project can be safely upgraded to the supported 1.0.0-or-later release and whether client schema/table grants can be removed without breaking Supabase-managed function invocation or existing database hooks.

Please:
1. Confirm the supported non-destructive procedure for moving the existing PostGIS installation to `extensions` while preserving all dependent geography columns, indexes, constraints and data.
2. Address the exposed `spatial_ref_sys` table: remove direct `anon`/`authenticated` write and read grants and the PUBLIC read grant as appropriate, and apply the supported RLS/policy posture for an extension-owned reference table.
3. Address the three `st_estimatedextent` overloads so they are no longer exposed to anonymous or authenticated API execution.
4. Review the `pg_net` 0.20.4 installation and its current `net` schema/table ACLs. Confirm the safe upgrade path to pg_net 1.0.0 or later, expected behavior of existing hooks, and the supported access model for the `net` schema.
5. Confirm whether `net` is included in the project's PostgREST exposed-schema list; if it is, remove it unless there is a documented need. Please confirm the effective API schema list.
6. Confirm whether any connection-pool recycle, PostgREST schema-cache refresh or application configuration change is required after these operations.
7. Advise when the operation is complete so we can run spatial regression checks for service-zone coverage, quotes, nearest-rider dispatch and tracking.

Please do not drop/recreate the extension or cascade-drop dependent objects. We need the existing spatial data and schema preserved.

Thank you.
