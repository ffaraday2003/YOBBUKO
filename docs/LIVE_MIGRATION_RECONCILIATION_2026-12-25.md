# Live Supabase migration reconciliation

Review date: 2026-12-25 (UTC)
Project: `ykzaibnvikdmmjjbcopu`
Repository branch reviewed: `feature/mobile-mvp`

## Finding

The connected Supabase database reports PostgreSQL 17.12 and 66 applied migration records. The repository currently contains only the three foundation SQL files (`0001`–`0003`) under `supabase/migrations/`. The live project therefore has substantial schema-history drift: later live migrations are not represented as ordered, replayable source files in this branch.

This is a release and disaster-recovery blocker. A clean local database cannot be expected to reproduce the connected backend from the current migration directory. The local Supabase CLI configuration now targets PostgreSQL 17, but that alone does not make the schema reproducible.

## Applied migration inventory

The following names and versions were returned by the live Supabase migration registry (listed in applied order):

| Version | Migration |
|---|---|
| 20261222030419 | yobbuko_backend_schema_v0_1 |
| 20261222030600 | yobbuko_backend_hardening_v0_2 |
| 20261222030612 | yobbuko_security_hardening_v0_3 |
| 20261222030628 | yobbuko_pricing_payments_dispatch_foundation_v0_4 |
| 20261222030642 | yobbuko_auth_location_pricing_order_functions_v0_5 |
| 20261222030703 | yobbuko_dispatch_offers_and_delivery_pin_v0_6 |
| 20261222030729 | yobbuko_rls_policy_performance_and_function_grants_v0_7 |
| 20261222030740 | yobbuko_policy_and_foreign_key_index_cleanup_v0_8 |
| 20261222030753 | yobbuko_dispatch_accept_reject_expiry_v0_9 |
| 20261222031135 | yobbuko_admin_read_access_v0_10 |
| 20261222031159 | yobbuko_dispatch_pin_reset_on_reassignment_v0_11 |
| 20261222031222 | yobbuko_rls_policy_consolidation_and_postgis_rpc_restrictions_v0_12 |
| 20261222031452 | yobbuko_postgis_public_rpc_and_table_access_restrictions_v0_13 |
| 20261222031535 | yobbuko_delivery_realtime_publication_v0_15 |
| 20261222031619 | yobbuko_delivery_pin_column_privileges_v0_16 |
| 20261222031817 | yobbuko_payment_and_idempotency_client_column_restrictions_v0_17 |
| 20261222032149 | yobbuko_rpc_minimal_returns_and_rejection_redispatch_v0_18 |
| 20261222032206 | yobbuko_revoke_public_execute_on_customer_rider_rpcs_v0_19 |
| 20261222032357 | yobbuko_customer_safe_delivery_tracking_rpc_v0_20 |
| 20261222032651 | yobbuko_restrict_legacy_postgis_admin_helpers_v0_21 |
| 20261222034045 | yobbuko_atomic_rider_activation_v0_22 |
| 20261222034615 | yobbuko_admin_atomic_rider_approval_v0_23 |
| 20261222035416 | yobbuko_idempotent_delivery_pin_issuance_v0_24 |
| 20261222035513 | yobbuko_restrict_spatial_ref_sys_client_writes_v0_25 |
| 20261225052720 | restrict_delivery_quotes_to_service_zone |
| 20261225052836 | add_rider_self_service_onboarding |
| 20261225054234 | revoke_unneeded_truncate_grants |
| 20261225054318 | restrict_direct_client_table_mutations |
| 20261225054326 | grant_authenticated_delivery_reads |
| 20261225054347 | allow_riders_to_order_deliveries |
| 20261225054452 | allow_delivery_participant_tracking |
| 20261225054733 | revoke_client_access_to_spatial_reference_table |
| 20261225054737 | restrict_postgis_estimated_extent_rpc |
| 20261225055458 | include_delivery_route_coordinates_in_tracking |
| 20261225061242 | validate_delivery_inputs_server_side |
| 20261225061500 | enforce_delivery_field_constraints |
| 20261225062516 | optimize_rider_dispatch_candidate_lookup |
| 20261225062622 | index_financial_payment_and_location_history_access |
| 20261225084542 | enforce_one_active_delivery_per_rider |
| 20261225084929 | prevent_reactivating_unapproved_riders_after_offer_release |
| 20261225084958 | keep_unapproved_riders_offline_after_delivery_completion |
| 20261225085017 | schedule_expired_dispatch_offer_cleanup |
| 20261225085106 | require_positive_delivery_and_payment_amounts |
| 20261225085408 | index_expired_dispatch_offer_cleanup |
| 20261225085438 | add_idempotent_delivery_sms_notification_queue |
| 20261225085938 | validate_service_zone_geometry_and_zone_fare_binding |
| 20261225085946 | index_active_service_zone_and_fare_lookups |
| 20261225090001 | use_geography_spatial_index_for_zone_coverage |
| 20261225090023 | automatically_retry_pending_delivery_dispatch |
| 20261225090055 | constrain_profile_phone_and_rider_vehicle_values |
| 20261225090202 | enforce_global_orange_sms_rate_limit |
| 20261225122502 | revoke_client_execute_on_postgis_estimated_extent |
| 20261225123459 | add_service_role_notification_event_scan |
| 20261225124652 | fix_recipient_phone_validation_regex |
| 20261225124719 | use_literal_plus_in_recipient_phone_validation |
| 20261225125135 | handle_expired_rider_offer_rejection |
| 20261225125954 | index_delivery_sms_notifications_customer_fk |
| 20261225204215 | revoke_public_postgis_estimated_extent_execute |
| 20261225204508 | harden_yobbuko_security_definer_search_paths |
| 20261225204524 | prepare_yobbuko_spatial_functions_for_postgis_extensions_schema |
| 20261225204910 | enable_pg_net_in_extensions_schema |
| 20261225204928 | secure_internal_token_for_scheduled_notification_worker |
| 20261225204950 | schedule_secure_yobbuko_delivery_notification_worker |
| 20261225210121 | make_delivery_creation_idempotent |
| 20261225210723 | revoke_unused_rider_activation_rpc |
| 20261225211306 | revoke_public_postgis_estimatedextent |

## Required remediation

1. Preserve the current live database; do not reset it or replay the three foundation migrations against it.
2. In a separately authenticated, controlled environment, use the Supabase CLI schema-diff/pull workflow to capture the live schema as a reviewed baseline. Do not commit secrets, auth users, production data, or generated dumps containing sensitive records.
3. Compare the captured baseline against all three repository foundation migrations and the application SQL contract tests. Identify which changes are schema, grants, policies, functions, triggers, extension configuration, and scheduled jobs.
4. Reconstruct a clean ordered migration chain in a disposable local PostgreSQL 17/Supabase stack. Prefer a documented baseline plus forward migrations rather than fabricating historical SQL files from migration names.
5. Run pgTAP, function privilege checks, RLS checks and application integration tests on that disposable stack.
6. Verify a fresh local reset reproduces the reviewed schema and that the app's customer, rider, admin and service-role workflows pass.
7. Only after review, decide whether to baseline the existing project or keep the original migration history. Do not edit the live migration registry manually to conceal drift.

## Live pilot configuration snapshot

At the time of this review, read-only SQL checks returned:

- Active service zones with a non-null boundary: 0.
- Current active fare rules: 0.
- Rider applications: 0.
- Fresh, approved, available riders with a location update in the last three minutes: 0.
- PostgreSQL: 17.12.
- PostGIS: 3.3.7.
- pg_net: 0.20.4.

No production data, service-zone configuration, fare rules, or credentials were changed during this review. Customer booking must remain disabled until the service boundary, tariff configuration, rider readiness, provider integrations and security release gates are verified.

## Separate extension security work

The PostGIS `public.spatial_ref_sys` and PostGIS-owned function ACL findings, plus the pg_net 0.20.4 extension ACL review, remain provider-support items. Do not change ownership, relocate extensions, or alter extension-owned ACLs directly without Supabase Support's supported procedure. See [the Security Advisor disposition](SUPABASE_SECURITY_ADVISOR_DISPOSITION_2026-12-25.md) and [the provider request](SUPABASE_SUPPORT_POSTGIS_REQUEST.md).
