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
