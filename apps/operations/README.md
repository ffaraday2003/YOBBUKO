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
