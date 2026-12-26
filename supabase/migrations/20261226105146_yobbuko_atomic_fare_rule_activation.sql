-- YOBBUKO: atomically switch the active fare rule for a service zone.
begin;

create unique index if not exists fare_rules_one_active_per_zone_idx
  on public.fare_rules (zone_id)
  where is_active = true;

create or replace function public.admin_set_fare_rule_active(
  p_rule_id uuid,
  p_is_active boolean
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_zone_id uuid;
  v_zone public.service_zones;
  v_rule public.fare_rules;
begin
  if p_rule_id is null or p_is_active is null then
    raise exception 'A rule ID and active state are required';
  end if;

  -- Always lock zone before any fare-rule row. This serializes activation and
  -- deactivation for one zone and avoids cross-rule deadlocks.
  select zone_id into v_zone_id
    from public.fare_rules
   where id = p_rule_id;

  if not found then
    raise exception 'Fare rule not found';
  end if;

  select * into v_zone
    from public.service_zones
   where id = v_zone_id
   for update;

  if not found then
    raise exception 'Service zone not found';
  end if;

  select * into v_rule
    from public.fare_rules
   where id = p_rule_id
   for update;

  if not found or v_rule.zone_id <> v_zone_id then
    raise exception 'Fare rule changed; retry the operation';
  end if;

  if p_is_active then
    if not v_zone.is_active or v_zone.boundary is null then
      raise exception 'Activate a service zone with a valid boundary first';
    end if;

    update public.fare_rules
       set is_active = false,
           effective_until = coalesce(effective_until, now())
     where zone_id = v_zone_id
       and is_active = true
       and id <> p_rule_id;

    update public.fare_rules
       set is_active = true,
           effective_from = now(),
           effective_until = null
     where id = p_rule_id;
  else
    update public.fare_rules
       set is_active = false,
           effective_until = coalesce(effective_until, now())
     where id = p_rule_id;
  end if;

  return jsonb_build_object(
    'ok', true,
    'rule_id', p_rule_id,
    'is_active', p_is_active
  );
end;
$function$;

revoke all on function public.admin_set_fare_rule_active(uuid, boolean)
  from public, anon, authenticated;
grant execute on function public.admin_set_fare_rule_active(uuid, boolean)
  to service_role;

commit;
