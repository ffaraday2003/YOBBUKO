# Mobile MVP build notes

## Existing Supabase project inspected
- Project ref: \`ykzaibnvikdmmjjbcopu\`; region: \`eu-west-1\`.
- Active Edge Functions include \`dispatch-delivery\`, \`issue-delivery-pin\`, \`yobbuko-send-sms\`, \`yobbuko-delivery-notification\`, \`platform-readiness\`, and \`admin-operations\`.
- Auth trigger \`handle_new_auth_user\` creates a customer profile from the verified phone and optional \`full_name\` metadata.
- Delivery pricing is server-side through \`quote_delivery\`; delivery creation is through \`create_delivery_from_quote\`.
- Rider workflow RPCs include \`apply_as_rider\`, \`set_rider_availability\`, \`update_rider_location\`, \`accept_delivery\`, \`confirm_delivery_pickup\`, and \`confirm_delivery_dropoff\`.

## Client security
- The mobile client uses only the publishable key.
- Never bundle service-role, Orange API or webhook secrets.
- Do not let the app directly write delivery status, fare, role, rider approval, ledger or PIN hash.
- Delivery PIN is generated with Expo Crypto and issued through the authenticated Edge Function.
- Server quote is authoritative. A dispatch failure after order creation must not cause duplicate order submission.

## Known backend advisory
Supabase inspection flagged \`public.spatial_ref_sys\` because RLS is disabled. It is a PostGIS extension reference table. Review whether it is exposed to client roles before changing it; do not blindly enable RLS without confirming required read access and policies.
