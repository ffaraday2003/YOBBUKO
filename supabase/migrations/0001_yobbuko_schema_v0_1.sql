-- YOBBUKO production database foundation (Supabase/PostgreSQL)
-- Review and apply only after configuring Supabase Auth and environment secrets.
create extension if not exists pgcrypto;
create extension if not exists postgis;

create type public.app_role as enum ('customer','rider','admin');
create type public.delivery_status as enum ('pending','assigned','accepted','picked_up','delivered','cancelled','failed');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  phone_e164 text not null unique,
  role public.app_role not null default 'customer',
  created_at timestamptz not null default now()
);

create table public.rider_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  is_approved boolean not null default false,
  is_available boolean not null default false,
  vehicle_type text not null default 'motorcycle',
  current_location geography(point,4326),
  last_location_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.deliveries (
  id uuid primary key default gen_random_uuid(),
  public_reference text not null unique,
  customer_id uuid not null references public.profiles(id),
  rider_id uuid references public.profiles(id),
  pickup_label text not null,
  pickup_location geography(point,4326),
  dropoff_label text not null,
  dropoff_location geography(point,4326),
  recipient_name text,
  recipient_phone text,
  customer_note text,
  parcel_category text not null,
  quoted_fare_xof integer not null check (quoted_fare_xof >= 0),
  commission_percent numeric(5,2) not null check (commission_percent between 0 and 50),
  status public.delivery_status not null default 'pending',
  pin_hash text, -- store only a server-generated hash; never expose via rider/admin list APIs
  pin_expires_at timestamptz,
  pin_attempts integer not null default 0 check (pin_attempts >= 0),
  created_at timestamptz not null default now(),
  assigned_at timestamptz,
  accepted_at timestamptz,
  picked_up_at timestamptz,
  delivered_at timestamptz,
  cancelled_at timestamptz,
  cancellation_reason text,
  updated_at timestamptz not null default now()
);

create table public.delivery_events (
  id bigint generated always as identity primary key,
  delivery_id uuid not null references public.deliveries(id) on delete cascade,
  actor_id uuid references public.profiles(id),
  event_type text not null,
  from_status public.delivery_status,
  to_status public.delivery_status,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.rider_location_history (
  id bigint generated always as identity primary key,
  rider_id uuid not null references public.profiles(id) on delete cascade,
  location geography(point,4326) not null,
  recorded_at timestamptz not null default now()
);

create table public.financial_ledger (
  id uuid primary key default gen_random_uuid(),
  delivery_id uuid references public.deliveries(id),
  user_id uuid references public.profiles(id),
  entry_type text not null check (entry_type in ('rider_earning','platform_commission','rider_reward_pool','refund','adjustment')),
  amount_xof bigint not null,
  description text,
  created_at timestamptz not null default now()
);

create index deliveries_status_created_idx on public.deliveries(status, created_at desc);
create index deliveries_customer_created_idx on public.deliveries(customer_id, created_at desc);
create index deliveries_rider_status_idx on public.deliveries(rider_id, status);
create index rider_location_gix on public.rider_profiles using gist(current_location);
create index rider_history_gix on public.rider_location_history using gist(location);
create index delivery_events_delivery_idx on public.delivery_events(delivery_id, created_at);
create index ledger_user_idx on public.financial_ledger(user_id, created_at desc);

-- Enable RLS. Policies below are a conservative starting point, not a substitute
-- for testing with real customer/rider/admin JWTs and server-side transition functions.
alter table public.profiles enable row level security;
alter table public.rider_profiles enable row level security;
alter table public.deliveries enable row level security;
alter table public.delivery_events enable row level security;
alter table public.rider_location_history enable row level security;
alter table public.financial_ledger enable row level security;

create policy "profiles read self" on public.profiles for select
  using (id = auth.uid());
create policy "profiles update self" on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());

create policy "riders read own profile" on public.rider_profiles for select
  using (user_id = auth.uid());
create policy "riders update own availability" on public.rider_profiles for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "customers read own deliveries" on public.deliveries for select
  using (customer_id = auth.uid());
create policy "riders read assigned deliveries" on public.deliveries for select
  using (rider_id = auth.uid());
create policy "customers create own deliveries" on public.deliveries for insert
  with check (customer_id = auth.uid() and rider_id is null and status = 'pending');

create policy "participants read delivery events" on public.delivery_events for select
  using (exists (
    select 1 from public.deliveries d
    where d.id = delivery_id and (d.customer_id = auth.uid() or d.rider_id = auth.uid())
  ));
create policy "riders read own location history" on public.rider_location_history for select
  using (rider_id = auth.uid());
create policy "users read own ledger" on public.financial_ledger for select
  using (user_id = auth.uid());

-- IMPORTANT: do not grant clients direct UPDATE on delivery status, rider assignment,
-- PIN hash, PIN attempts, or financial ledger. Implement these through validated
-- Edge Functions / SECURITY DEFINER RPCs with role checks, row locks, rate limits,
-- event logging, and idempotency keys.