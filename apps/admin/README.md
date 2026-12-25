# YOBBUKO Operations Console

Responsive French-first web console for authorized YOBBUKO administrators.

## Included
- Supabase phone OTP sign-in and server-side role verification.
- Delivery overview, status filters and recent delivery list.
- Pending rider review and approval/suspension through the protected \`admin-operations\` Edge Function.
- Manual retry of nearest eligible rider assignment for pending deliveries.
- Administrative audit log.
- Realtime refresh for delivery and rider changes.

## Setup
1. Copy \`.env.example\` to \`.env\`.
2. Use the Supabase project URL and publishable key only.
3. Ensure the administrator's \`profiles.role\` is already set to \`admin\` by a trusted process.
4. Run \`npm install\`, \`npm run typecheck\`, \`npm run build\`, then \`npm run dev\`.

Never expose the service-role key or Orange credentials in Vite environment variables. All privileged operations call the authenticated \`admin-operations\` Edge Function.

## MVP limitations
- No map view, document uploads, tariff/service-zone editor, payment reconciliation, refunds, incident management or customer support workflow yet.
- The current dispatch action assigns the nearest eligible rider; arbitrary rider selection is not exposed.
- This is an internal development console, not a production-ready operations system.


## Partner preview

A safe, interactive, static demonstration is available at the `/demo` route. It includes customer quote simulation, rider availability simulation and sample operations metrics using fictitious data only. It does not connect to Supabase, send SMS, create deliveries, assign riders, process payments or expose administrative controls.

For Vercel, set the project root directory to `apps/admin`. The included `vercel.json` builds this Vite app and rewrites `/demo` to the app entry point. Deploy the `feature/mobile-mvp` branch as a preview deployment; do not promote it to production until the backend and operational launch gates are cleared.
