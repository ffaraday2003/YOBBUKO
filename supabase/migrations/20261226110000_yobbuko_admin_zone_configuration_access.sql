-- YOBBUKO: administrator service-zone and fare-rule configuration access.
-- Service-role grants are for trusted Edge Functions only. Never expose the
-- service-role key to browser or mobile clients.
begin;

drop policy if exists "admins read all service zones" on public.service_zones;
create policy "admins read all service zones"
  on public.service_zones for select to authenticated
  using ((select private.is_yobbuko_admin()));

drop policy if exists "admins read all fare rules" on public.fare_rules;
create policy "admins read all fare rules"
  on public.fare_rules for select to authenticated
  using ((select private.is_yobbuko_admin()));

-- Edge Functions verify the caller's JWT and admin profile role before using
-- service-role access for these narrowly scoped operations.
grant select on public.profiles, public.rider_profiles, public.deliveries
  to service_role;

grant select, insert, update on public.service_zones, public.fare_rules
  to service_role;

grant select, insert on public.admin_audit_log to service_role;

commit;
