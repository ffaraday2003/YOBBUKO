-- YOBBUKO: administrator service-zone and fare-rule configuration access.
-- Service-role grants are for trusted Edge Functions only. Never expose the
-- service-role key to browser or mobile clients.
begin;

drop policy if exists "active service zones readable" on public.service_zones;
drop policy if exists "admins read all service zones" on public.service_zones;
drop policy if exists "service zones readable by active users and admins" on public.service_zones;
create policy "service zones readable by active users and admins"
  on public.service_zones for select to authenticated
  using (is_active or (select private.is_yobbuko_admin()));

drop policy if exists "active fare rules readable" on public.fare_rules;
drop policy if exists "admins read all fare rules" on public.fare_rules;
drop policy if exists "fare rules readable by active users and admins" on public.fare_rules;
create policy "fare rules readable by active users and admins"
  on public.fare_rules for select to authenticated
  using (
    (
      is_active = true
      and effective_from <= now()
      and (effective_until is null or effective_until > now())
    )
    or (select private.is_yobbuko_admin())
  );

-- Remove unused PostGIS helper RPCs from the exposed API. Application code
-- uses only the validated YOBBUKO geography functions, not these extent helpers.
revoke all on function public.st_estimatedextent(text,text) from public, anon, authenticated;
revoke all on function public.st_estimatedextent(text,text,text) from public, anon, authenticated;
revoke all on function public.st_estimatedextent(text,text,text,boolean) from public, anon, authenticated;

-- Edge Functions verify the caller's JWT and admin profile role before using
-- service-role access for these narrowly scoped operations.
grant select on public.profiles, public.rider_profiles, public.deliveries
  to service_role;

grant select, insert, update on public.service_zones, public.fare_rules
  to service_role;

grant select, insert on public.admin_audit_log to service_role;

commit;
