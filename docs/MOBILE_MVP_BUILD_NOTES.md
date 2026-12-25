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


## Security review performed (2026-12-25)
- All inspected application tables in \`public\` have RLS enabled except the PostGIS extension reference table \`public.spatial_ref_sys\`.
- Supabase's security advisor classifies this as critical. The table has grants for both \`anon\` and \`authenticated\`, including write privileges, so it should not be left publicly writable.
- No database change was made from this review. The table is extension-managed; enabling RLS without a SELECT policy may break legitimate coordinate reference lookups.
- Suggested review SQL (run only after confirming the intended read policy):
  \`\`\`sql
  ALTER TABLE public.spatial_ref_sys ENABLE ROW LEVEL SECURITY;
  CREATE POLICY "Allow read access to spatial_ref_sys"
    ON public.spatial_ref_sys FOR SELECT
    TO anon, authenticated
    USING (true);
  \`\`\`
  This preserves read access while RLS denies writes unless separate write policies are created. Confirm PostGIS behavior and extension ownership before applying.
- \`public.delivery_sms_notifications\` and \`public.orange_sms_rate_limit\` have RLS enabled and no policies; inspection shows table grants only to \`postgres\` and \`service_role\`, which is appropriate for backend-only access.
- The security advisor also reports extension functions marked SECURITY DEFINER. The app's delivery RPCs are expected to be privileged operations, but each must continue to validate \`auth.uid()\`, ownership, role, delivery assignment and state transitions. Do not grant these RPCs to \`anon\`.


## Customer map selection
- The mobile app includes interactive Dakar map selection for pickup and destination using `react-native-maps` 1.20.1, aligned with Expo SDK 54.
- Map taps set the selected point's GPS coordinates and request a reverse-geocoded address suggestion; customers can edit labels and coordinates before requesting a server quote.
- Expo Go supports development testing. Android production builds require a Google Maps SDK key to be supplied through the build configuration; do not commit API keys to the repository.
