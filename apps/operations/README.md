# YOBBUKO Operations Console

Responsive French-first operations dashboard for the Dakar pilot.

## Local setup
1. Copy .env.example to .env.local.
2. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY from the YOBBUKO Supabase project.
3. Run `npm ci` (the committed `package-lock.json` pins the dependency graph), then `npm run dev`.

## Included
- Phone OTP sign-in; no self-service account creation.
- Admin role verification against public.profiles; non-admin sessions are signed out.
- RLS-protected reads for deliveries, riders, profiles and financial ledger.
- Live delivery refresh through the configured Supabase Realtime publication; rider data refreshes on page refresh or after admin actions.
- Rider approval/suspension and pending-delivery assignment through the guarded admin-operations Edge Function.
- Read-only ledger. No direct browser writes to protected tables.
- Launch-readiness view for active service zones and fare rules; missing configuration is shown as a hard booking blocker.

## Deployment
Set the Vercel project root directory to apps/operations and add VITE_SUPABASE_URL plus VITE_SUPABASE_PUBLISHABLE_KEY. Never add a service-role key to client environment variables or this repository.

## Configuration métier YOBBUKO

The authenticated administrator can manage Dakar launch configuration from **Zones & tarifs**:

1. Create a service zone using a closed polygon. Enter one GPS coordinate per line as `longitude,latitude`, in decimal degrees. Repeat the first coordinate as the final line. The server validates the coordinates and PostGIS validates polygon geometry.
2. New zones are saved inactive. Review the boundary before activating it.
3. Create a fare rule for the zone. All monetary values are XOF/FCFA; the minimum fare must be positive and platform commission must be between 0% and 50%.
4. New fare rules are saved inactive. Activate a validated rule only after its service zone is active. Activating a new rule closes the previously active rule for that zone.
5. Deactivate a zone or fare rule to stop new quotes from using it. Existing delivery quotes retain their original fare snapshot.

All configuration writes pass through the `admin-operations` Edge Function. It verifies the user's access token and the `admin` profile role before using the service role. Changes are written to `admin_audit_log`. The service-role key must never be placed in browser or mobile environment variables.

The database also has admin-only SELECT policies for inactive zones and fare rules. Service-role table grants are restricted to the server-side configuration and audit operations.
