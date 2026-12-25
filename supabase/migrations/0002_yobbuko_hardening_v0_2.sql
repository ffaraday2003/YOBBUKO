-- YOBBUKO backend hardening migration v0.2
-- Target: Supabase PostgreSQL. Apply after YOBBUKO_Backend_Schema_v0.1.sql.
-- This is a deployment-ready starting point, but MUST be tested in a staging
-- Supabase project with real Auth roles before production use.

create or replace function public.set_updated_at()
returns trigger language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists deliveries_set_updated_at on public.deliveries;
create trigger deliveries_set_updated_at
before update on public.deliveries
for each row execute function public.set_updated_at();

-- Generate a short human-readable reference. UUID remains the actual primary key.
create or replace function public.generate_delivery_reference()
returns trigger language plpgsql
set search_path = public
as $$
begin
  if new.public_reference is null or btrim(new.public_reference) = '' then
    new.public_reference := 'YB-' || upper(substr(encode(gen_random_bytes(5), 'hex'), 1, 8));
  end if;
  return new;
end;
$$;

drop trigger if exists deliveries_generate_reference on public.deliveries;
create trigger deliveries_generate_reference
before insert on public.deliveries
for each row execute function public.generate_delivery_reference();

-- Create a one-way event record for inserts and updates. Never log PIN values.
create or replace function public.audit_delivery_change()
returns trigger language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_from public.delivery_status;
  v_to public.delivery_status;
  v_event text;
begin
  if tg_op = 'INSERT' then
    v_to := new.status;
    v_event := 'created';
    insert into public.delivery_events(delivery_id, actor_id, event_type, to_status)
    values (new.id, v_actor, v_event, v_to);
    return new;
  end if;

  v_from := old.status;
  v_to := new.status;
  if v_from is distinct from v_to then
    v_event := 'status_changed';
    insert into public.delivery_events(delivery_id, actor_id, event_type, from_status, to_status)
    values (new.id, v_actor, v_event, v_from, v_to);
  end if;
  return new;
end;
$$;

drop trigger if exists deliveries_audit_change on public.deliveries;
create trigger deliveries_audit_change
after insert or update of status on public.deliveries
for each row execute function public.audit_delivery_change();

-- Secure rider availability changes. An assigned rider cannot go offline while
-- holding an active delivery. This RPC is called by the signed-in rider.
create or replace function public.set_rider_availability(p_available boolean)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  if not exists (
    select 1 from public.profiles
    where id = v_uid and role = 'rider'
  ) then raise exception 'Rider account required'; end if;

  if p_available = false and exists (
    select 1 from public.deliveries
    where rider_id = v_uid and status in ('assigned','accepted','picked_up')
  ) then
    raise exception 'Complete or cancel the active delivery before going offline';
  end if;

  update public.rider_profiles
  set is_available = p_available
  where user_id = v_uid and is_approved = true;

  if not found then raise exception 'Rider is not approved or profile is missing'; end if;
  return true;
end;
$$;

-- Rider accepts an offer that has already been assigned to them.
create or replace function public.accept_delivery(p_delivery_id uuid)
returns public.deliveries
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.deliveries;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  if not exists (select 1 from public.profiles where id=v_uid and role='rider') then
    raise exception 'Rider account required';
  end if;

  select * into v_row from public.deliveries
  where id=p_delivery_id for update;

  if not found or v_row.rider_id is distinct from v_uid then
    raise exception 'Delivery offer not found for this rider';
  end if;
  if v_row.status <> 'assigned' then raise exception 'Delivery is not awaiting acceptance'; end if;

  update public.deliveries
  set status='accepted', accepted_at=now()
  where id=p_delivery_id returning * into v_row;

  return v_row;
end;
$$;

-- Rider confirms pickup. Customer/admin cannot invoke this transition.
create or replace function public.confirm_delivery_pickup(p_delivery_id uuid)
returns public.deliveries
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.deliveries;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  select * into v_row from public.deliveries where id=p_delivery_id for update;
  if not found or v_row.rider_id is distinct from v_uid then raise exception 'Delivery not assigned to this rider'; end if;
  if v_row.status <> 'accepted' then raise exception 'Delivery must be accepted before pickup'; end if;

  update public.deliveries
  set status='picked_up', picked_up_at=now()
  where id=p_delivery_id returning * into v_row;
  return v_row;
end;
$$;

-- Delivery PIN verification. The PIN is hashed using crypt() and is never returned.
-- A trusted server function must set pin_hash = crypt(pin, gen_salt('bf')) and expiry.
create or replace function public.confirm_delivery_dropoff(
  p_delivery_id uuid,
  p_pin text
)
returns public.deliveries
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.deliveries;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  if p_pin is null or p_pin !~ '^[0-9]{4,6}$' then raise exception 'Invalid confirmation code'; end if;

  select * into v_row from public.deliveries where id=p_delivery_id for update;
  if not found or v_row.rider_id is distinct from v_uid then raise exception 'Delivery not assigned to this rider'; end if;
  if v_row.status <> 'picked_up' then raise exception 'Delivery is not awaiting dropoff confirmation'; end if;
  if v_row.pin_hash is null or v_row.pin_expires_at < now() then raise exception 'Confirmation code expired'; end if;
  if v_row.pin_attempts >= 5 then raise exception 'Too many confirmation attempts'; end if;

  if crypt(p_pin, v_row.pin_hash) <> v_row.pin_hash then
    update public.deliveries set pin_attempts=pin_attempts+1 where id=p_delivery_id;
    raise exception 'Incorrect confirmation code';
  end if;

  update public.deliveries
  set status='delivered', delivered_at=now(), pin_hash=null, pin_expires_at=null
  where id=p_delivery_id returning * into v_row;

  update public.rider_profiles set is_available=true where user_id=v_uid;
  return v_row;
end;
$$;

-- Customer cancellation only while still pending. Admin cancellation is delegated
-- to a trusted Edge Function using the service role after checking admin role.
create or replace function public.cancel_own_pending_delivery(
  p_delivery_id uuid,
  p_reason text default null
)
returns public.deliveries
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.deliveries;
begin
  if v_uid is null then raise exception 'Authentication required'; end if;
  select * into v_row from public.deliveries where id=p_delivery_id for update;
  if not found or v_row.customer_id is distinct from v_uid then raise exception 'Delivery not found'; end if;
  if v_row.status <> 'pending' then raise exception 'Only pending deliveries can be cancelled by the customer'; end if;

  update public.deliveries
  set status='cancelled', cancelled_at=now(),
      cancellation_reason=left(coalesce(p_reason,''),500)
  where id=p_delivery_id returning * into v_row;
  return v_row;
end;
$$;

-- Assignment is service-side only. Choose nearest approved, available rider with
-- no active delivery; caller must invoke from a trusted Edge Function.
create or replace function public.assign_nearest_rider(p_delivery_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_delivery public.deliveries;
  v_rider uuid;
begin
  select * into v_delivery from public.deliveries
  where id=p_delivery_id for update;
  if not found then raise exception 'Delivery not found'; end if;
  if v_delivery.status <> 'pending' or v_delivery.rider_id is not null then
    raise exception 'Delivery is not eligible for assignment';
  end if;
  if v_delivery.pickup_location is null then raise exception 'Pickup coordinates are required'; end if;

  select rp.user_id into v_rider
  from public.rider_profiles rp
  join public.profiles p on p.id=rp.user_id and p.role='rider'
  where rp.is_approved=true
    and rp.is_available=true
    and rp.current_location is not null
    and rp.last_location_at > now() - interval '3 minutes'
    and not exists (
      select 1 from public.deliveries d
      where d.rider_id=rp.user_id and d.status in ('assigned','accepted','picked_up')
    )
  order by st_distance(rp.current_location, v_delivery.pickup_location)
  for update of rp skip locked
  limit 1;

  if v_rider is null then return null; end if;

  update public.deliveries
  set rider_id=v_rider, status='assigned', assigned_at=now()
  where id=p_delivery_id;

  update public.rider_profiles set is_available=false where user_id=v_rider;
  return v_rider;
end;
$$;

-- Prevent clients from invoking privileged assignment. Service-role calls only.
revoke all on function public.assign_nearest_rider(uuid) from public, anon, authenticated;
grant execute on function public.assign_nearest_rider(uuid) to service_role;

grant execute on function public.set_rider_availability(boolean) to authenticated;
grant execute on function public.accept_delivery(uuid) to authenticated;
grant execute on function public.confirm_delivery_pickup(uuid) to authenticated;
grant execute on function public.confirm_delivery_dropoff(uuid,text) to authenticated;
grant execute on function public.cancel_own_pending_delivery(uuid,text) to authenticated;

-- Remove direct client mutation privileges from protected operational tables.
revoke insert, update, delete on public.deliveries from anon, authenticated;
revoke insert, update, delete on public.rider_profiles from anon, authenticated;
revoke insert, update, delete on public.delivery_events from anon, authenticated;
revoke insert, update, delete on public.financial_ledger from anon, authenticated;
revoke insert, update, delete on public.rider_location_history from anon, authenticated;

-- The client may read only rows allowed by RLS. Server functions own transitions.
grant select on public.deliveries, public.rider_profiles, public.delivery_events, public.financial_ledger to authenticated;