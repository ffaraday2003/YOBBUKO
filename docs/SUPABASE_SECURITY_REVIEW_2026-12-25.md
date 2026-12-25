# Supabase security review — 25 December 2026

Project: YOBBUKO staging/backend project.

## Critical live finding: PostGIS metadata table

The Supabase security advisor reports \`public.spatial_ref_sys\` with Row Level Security disabled. A read-only privilege inspection confirmed that both \`anon\` and \`authenticated\` currently have SELECT, INSERT and UPDATE privileges on this table.

This is an exposed-schema table and should not remain writable by public client roles. Do not blindly enable RLS without an access plan: that would also block ordinary reads for clients relying on the current grants.

### Proposed least-privilege remediation for review

The application uses PostGIS server-side for spatial calculations. Confirm that client applications do not directly query \`spatial_ref_sys\`. If confirmed, revoke direct client access and enable RLS without client policies:

\`\`\`sql
REVOKE ALL ON TABLE public.spatial_ref_sys FROM anon, authenticated;
ALTER TABLE public.spatial_ref_sys ENABLE ROW LEVEL SECURITY;
\`\`\`

If client-side metadata reads are genuinely required, use a SELECT-only policy and grant SELECT explicitly; never grant client INSERT, UPDATE or DELETE.

**Not executed.** This is a production-impacting permission change and requires owner approval plus a staging regression test.

## Other advisor findings

- \`delivery_sms_notifications\` and \`orange_sms_rate_limit\` have RLS enabled and no policies. A read-only privilege inspection confirmed no direct SELECT, INSERT or UPDATE privileges for \`anon\` or \`authenticated\`. Keep these tables inaccessible to client roles; service-role/Edge Function access should be reviewed separately.
- PostGIS is installed in the \`public\` schema. Moving an extension is a separate migration and may affect function/type references; do not move it without dependency analysis.
- The advisor flags PostGIS \`st_estimatedextent\` overloads as SECURITY DEFINER and executable by client roles. Review extension ownership and grants before changing them; do not revoke extension function privileges blindly.
- The advisor flags application SECURITY DEFINER RPCs callable by authenticated users. This is not automatically a vulnerability: these RPCs may be the intended API boundary. Review each function body for explicit \`auth.uid()\`, role checks, ownership constraints, safe search_path, and restricted grants before changing execution privileges.

## Verification and release gates

1. Confirm whether any client code directly queries \`spatial_ref_sys\`.
2. Apply the proposed permission/RLS change in staging only after approval.
3. Verify quote calculation, dispatch, delivery tracking and all PostGIS-dependent functions.
4. Re-run Supabase security advisors and inspect grants/policies.
5. Review each application SECURITY DEFINER function and its caller authorization.
6. Keep service-role keys server-side only.

This document records observed findings and proposed actions. No live database changes were made as part of this review.

## Follow-up function authorization review

A live catalog inspection of the 12 application SECURITY DEFINER RPCs listed by the advisor confirmed:

- All 12 deny EXECUTE to \`anon\` and grant EXECUTE to \`authenticated\`.
- All 12 application functions explicitly obtain \`auth.uid()\` and enforce identity, ownership or rider-role checks before changing or returning delivery data.
- \`get_delivery_tracking\` limits access to the delivery's customer or assigned rider and suppresses rider coordinates older than two minutes.
- \`confirm_delivery_dropoff\` checks that the caller is the assigned rider, requires a valid unexpired PIN, and caps failed attempts at five.
- \`create_delivery_from_quote\` binds the quote to the authenticated customer and rejects used or expired quotes.
- The inspected functions use fixed search paths. Most use \`public\`; two use an empty search path and schema-qualified objects. The PostGIS dropoff function uses \`public, extensions\`.

The \`anon\` and \`authenticated\` roles do not have CREATE privilege on either \`public\` or \`extensions\`, reducing the risk of object-shadowing by those client roles.

These checks reduce concern that the advisor's authenticated SECURITY DEFINER warnings are automatically exploitable, but they are not a full penetration test. Continue to review every privileged RPC, admin RPC and Edge Function, including all nested function calls and table grants. Do not blanket-revoke authenticated EXECUTE: the app intentionally uses these RPCs as its authenticated API.

## Mobile input safety fix

The customer app now clears an existing quote whenever coordinates or order details are edited, preventing a quote for old coordinates from being submitted with newly edited address labels or recipient information. It also validates latitude and longitude ranges before requesting a new quote. OTP network failures now restore the login button instead of leaving the form in a busy state.
