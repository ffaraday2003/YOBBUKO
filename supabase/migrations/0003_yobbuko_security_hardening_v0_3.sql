-- YOBBUKO security hardening v0.3
-- Apply AFTER v0.1 schema and v0.2 hardening migration in a STAGING project.
-- This migration closes privilege-escalation paths in the initial RLS policies.
begin;

-- 1) Remove overly broad self-update policies. A user must never be able to
-- change their own role, phone verification state, rider approval or vehicle
-- approval fields directly from a mobile client.
drop policy if exists "profiles update self" on public.profiles;
drop policy if exists "riders update own availability" on public.rider_profiles;

-- 2) Keep direct client access read-only for protected operational tables.
-- Trusted Edge Functions use the service-role key server-side; never ship it
-- to a browser or mobile app.
revoke insert, update, delete, truncate, references, trigger
  on public.profiles, public.rider_profiles, public.deliveries,
     public.delivery_events, public.rider_location_history,
     public.financial_ledger
  from anon, authenticated;

-- Read access remains policy-controlled. Authenticated users may read only
-- rows allowed by the existing SELECT policies.
grant select on public.profiles, public.rider_profiles, public.deliveries,
  public.delivery_events, public.rider_location_history,
  public.financial_ledger to authenticated;

-- 3) Do not allow authenticated clients to call the assignment routine.
-- It has no auth.uid() gate and is intended only for trusted dispatch code.
revoke all on function public.assign_nearest_rider(uuid) from public, anon, authenticated;
grant execute on function public.assign_nearest_rider(uuid) to service_role;

-- 4) Restrict security-definer transition RPCs to authenticated callers.
revoke all on function public.set_rider_availability(boolean) from public, anon;
revoke all on function public.accept_delivery(uuid) from public, anon;
revoke all on function public.confirm_delivery_pickup(uuid) from public, anon;
revoke all on function public.confirm_delivery_dropoff(uuid,text) from public, anon;
revoke all on function public.cancel_own_pending_delivery(uuid,text) from public, anon;
grant execute on function public.set_rider_availability(boolean) to authenticated;
grant execute on function public.accept_delivery(uuid) to authenticated;
grant execute on function public.confirm_delivery_pickup(uuid) to authenticated;
grant execute on function public.confirm_delivery_dropoff(uuid,text) to authenticated;
grant execute on function public.cancel_own_pending_delivery(uuid,text) to authenticated;

-- 5) Fix failed-PIN attempt accounting. In v0.2 the function increments the
-- counter and then raises an exception; PostgreSQL rolls back the increment.
-- This replacement returns a non-secret result on wrong PIN so the increment
-- commits. Never return pin_hash or the PIN.
create or replace function public.confirm_delivery_dropoff(
  p_delivery_id uuid,
  p_pin text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.deliveries;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'code', 'AUTH_REQUIRED');
  end if;
  if p_pin is null or p_pin !~ '^[0-9]{4,6}$' then
    return jsonb_build_object('ok', false, 'code', 'INVALID_PIN_FORMAT');
  end if;

  select * into v_row
  from public.deliveries
  where id = p_delivery_id
  for update;

  if not found or v_row.rider_id is distinct from v_uid then
    return jsonb_build_object('ok', false, 'code', 'DELIVERY_NOT_ASSIGNED');
  end if;
  if v_row.status <> 'picked_up' then
    return jsonb_build_object('ok', false, 'code', 'NOT_AWAITING_DROPOFF');
  end if;
  if v_row.pin_hash is null or v_row.pin_expires_at is null
     or v_row.pin_expires_at <= now() then
    return jsonb_build_object('ok', false, 'code', 'PIN_EXPIRED');
  end if;
  if v_row.pin_attempts >= 5 then
    return jsonb_build_object('ok', false, 'code', 'PIN_ATTEMPTS_EXCEEDED');
  end if;

  if crypt(p_pin, v_row.pin_hash) <> v_row.pin_hash then
    update public.deliveries
      set pin_attempts = pin_attempts + 1
      where id = p_delivery_id
      returning * into v_row;
    return jsonb_build_object(
      'ok', false,
      'code', case when v_row.pin_attempts >= 5
                   then 'PIN_ATTEMPTS_EXCEEDED'
                   else 'PIN_INCORRECT' end,
      'attempts_remaining', greatest(0, 5 - v_row.pin_attempts)
    );
  end if;

  update public.deliveries
    set status = 'delivered',
        delivered_at = now(),
        pin_hash = null,
        pin_expires_at = null
    where id = p_delivery_id
    returning * into v_row;

  update public.rider_profiles
    set is_available = true
    where user_id = v_uid;

  return jsonb_build_object(
    'ok', true,
    'delivery_id', v_row.id,
    'reference', v_row.public_reference,
    'status', v_row.status,
    'delivered_at', v_row.delivered_at
  );
end;
$$;

-- Ensure the replacement function cannot be called anonymously.
revoke all on function public.confirm_delivery_dropoff(uuid,text) from public, anon;
grant execute on function public.confirm_delivery_dropoff(uuid,text) to authenticated;

commit;