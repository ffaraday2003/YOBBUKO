import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const respond = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const isUuid = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const textValue = (value: unknown, max: number) =>
  typeof value === "string" && value.trim().length > 0 && value.trim().length <= max ? value.trim() : null;

function parsePolygon(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 12000) return null;
  const pairs = value.split(/[\n;]+/).map((line) => line.trim()).filter(Boolean);
  if (pairs.length < 4 || pairs.length > 101) return null;
  const points: Array<[number, number]> = [];
  for (const pair of pairs) {
    const match = pair.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    if (!match) return null;
    const longitude = Number(match[1]);
    const latitude = Number(match[2]);
    if (!Number.isFinite(longitude) || !Number.isFinite(latitude) ||
        longitude < -180 || longitude > 180 || latitude < -90 || latitude > 90) return null;
    points.push([longitude, latitude]);
  }
  const first = points[0], last = points[points.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) return null;
  return "SRID=4326;POLYGON((" + points.map(([lng, lat]) => lng + " " + lat).join(",") + "))";
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return respond({ error: "Method not allowed" }, 405);
  const authorization = req.headers.get("Authorization") ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!token) return respond({ error: "Authentication required" }, 401);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return respond({ error: "Server configuration unavailable" }, 500);
  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await db.auth.getUser(token);
  if (authError || !authData.user) return respond({ error: "Invalid session" }, 401);
  const adminId = authData.user.id;
  const { data: profile, error: profileError } = await db.from("profiles").select("role").eq("id", adminId).maybeSingle();
  if (profileError || profile?.role !== "admin") return respond({ error: "Administrator access required" }, 403);

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return respond({ error: "Invalid JSON body" }, 400);
    body = parsed as Record<string, unknown>;
  } catch { return respond({ error: "Invalid JSON body" }, 400); }

  const audit = async (action: string, type: string, id: string, details: Record<string, unknown> = {}) => {
    const { error } = await db.from("admin_audit_log").insert({
      admin_id: adminId, action, resource_type: type, resource_id: id, details,
    });
    return !error;
  };

  if (body.action === "approve_rider" || body.action === "suspend_rider") {
    if (!isUuid(body.rider_id)) return respond({ error: "Valid rider_id is required" }, 400);
    const riderId = body.rider_id;
    const { data: rider, error: riderError } = await db.from("rider_profiles")
      .select("user_id,is_approved").eq("user_id", riderId).maybeSingle();
    if (riderError) return respond({ error: "Rider record unavailable" }, 500);
    if (!rider) return respond({ error: "Rider profile not found" }, 404);
    const approve = body.action === "approve_rider";
    const { error: updateError } = await db.rpc("admin_set_rider_approval", {
      p_rider_id: riderId, p_approved: approve,
    });
    if (updateError) return respond({ error: updateError.message.includes("active delivery") ? "Rider has an active delivery; complete it before suspension" : "Rider status could not be updated" }, 409);
    const audited = await audit(approve ? "rider_approved" : "rider_suspended", "rider_profile", riderId, {
      previous_approval: rider.is_approved, new_approval: approve,
    });
    return respond({ ok: true, action: body.action, audit_warning: !audited });
  }

  if (body.action === "assign_pending_delivery") {
    if (!isUuid(body.delivery_id)) return respond({ error: "Valid delivery_id is required" }, 400);
    const { data: delivery, error: deliveryError } = await db.from("deliveries")
      .select("id,status,rider_id").eq("id", body.delivery_id).maybeSingle();
    if (deliveryError) return respond({ error: "Delivery unavailable" }, 500);
    if (!delivery) return respond({ error: "Delivery not found" }, 404);
    if (delivery.status !== "pending" || delivery.rider_id) return respond({ error: "Delivery is no longer pending" }, 409);
    const { data: assignedRider, error: assignError } = await db.rpc("assign_nearest_rider", { p_delivery_id: body.delivery_id });
    if (assignError) {
      const { data: latest } = await db.from("deliveries").select("status,rider_id").eq("id", body.delivery_id).maybeSingle();
      if (latest?.rider_id && ["assigned", "accepted", "picked_up"].includes(latest.status)) {
        return respond({ ok: true, assigned: true, already_assigned: true, status: latest.status });
      }
      return respond({ error: "Assignment failed; refresh delivery state" }, 409);
    }
    if (!assignedRider) return respond({ ok: false, message: "No eligible rider is currently available" });
    const audited = await audit("delivery_assigned_by_admin", "delivery", String(body.delivery_id), { method: "nearest_eligible_rider" });
    return respond({ ok: true, assigned: true, audit_warning: !audited });
  }

  if (body.action === "create_service_zone") {
    const name = textValue(body.name, 100);
    const boundary = parsePolygon(body.coordinates);
    if (!name || !boundary) return respond({ error: "Enter a zone name and a closed polygon with 4–101 longitude,latitude points." }, 400);
    const { data: zone, error } = await db.from("service_zones")
      .insert({ name, boundary, is_active: false }).select("id,name,is_active").single();
    if (error || !zone) return respond({ error: "Zone could not be saved. Check that the polygon is valid and does not self-intersect." }, 400);
    const audited = await audit("service_zone_created", "service_zone", zone.id, { name });
    return respond({ ok: true, zone, message: "Zone enregistrée en brouillon. Activez-la après vérification.", audit_warning: !audited });
  }

  if (body.action === "set_service_zone_active") {
    if (!isUuid(body.zone_id) || typeof body.is_active !== "boolean") return respond({ error: "Valid zone_id and is_active are required." }, 400);
    const { data: zone, error: readError } = await db.from("service_zones").select("id,name,boundary").eq("id", body.zone_id).maybeSingle();
    if (readError || !zone) return respond({ error: "Service zone not found." }, 404);
    if (body.is_active && !zone.boundary) return respond({ error: "A zone needs a valid geographic boundary before activation." }, 409);
    const { error } = await db.from("service_zones").update({ is_active: body.is_active }).eq("id", body.zone_id);
    if (error) return respond({ error: "Zone status could not be updated." }, 409);
    const audited = await audit(body.is_active ? "service_zone_activated" : "service_zone_deactivated", "service_zone", String(body.zone_id), { name: zone.name });
    return respond({ ok: true, message: body.is_active ? "Zone activée." : "Zone désactivée.", audit_warning: !audited });
  }

  if (body.action === "create_fare_rule") {
    if (!isUuid(body.zone_id)) return respond({ error: "Select a valid service zone." }, 400);
    const name = textValue(body.name, 100);
    const base = body.base_fare_xof, perKm = body.per_km_xof, minimum = body.minimum_fare_xof, commission = body.commission_percent;
    if (!name || !Number.isSafeInteger(base) || Number(base) < 0 || !Number.isSafeInteger(perKm) || Number(perKm) < 0 ||
        !Number.isSafeInteger(minimum) || Number(minimum) < 1 || typeof commission !== "number" ||
        !Number.isFinite(commission) || commission < 0 || commission > 50) {
      return respond({ error: "Enter valid prices in FCFA and a commission between 0 and 50%." }, 400);
    }
    const { data: zone } = await db.from("service_zones").select("id").eq("id", body.zone_id).maybeSingle();
    if (!zone) return respond({ error: "Service zone not found." }, 404);
    const { data: rule, error } = await db.from("fare_rules").insert({
      zone_id: body.zone_id, name, base_fare_xof: base, per_km_xof: perKm,
      minimum_fare_xof: minimum, commission_percent: commission, is_active: false,
    }).select("id,zone_id,name,base_fare_xof,per_km_xof,minimum_fare_xof,commission_percent,is_active").single();
    if (error || !rule) return respond({ error: "Fare rule could not be saved." }, 400);
    const audited = await audit("fare_rule_created", "fare_rule", rule.id, { zone_id: body.zone_id, name });
    return respond({ ok: true, rule, message: "Tarif enregistré en brouillon. Activez-le après validation.", audit_warning: !audited });
  }

  if (body.action === "set_fare_rule_active") {
    if (!isUuid(body.rule_id) || typeof body.is_active !== "boolean") return respond({ error: "Valid rule_id and is_active are required." }, 400);
    const { data: rule, error: readError } = await db.from("fare_rules").select("id,zone_id,name").eq("id", body.rule_id).maybeSingle();
    if (readError || !rule) return respond({ error: "Fare rule not found." }, 404);
    if (body.is_active) {
      const { data: zone } = await db.from("service_zones").select("is_active,boundary").eq("id", rule.zone_id).maybeSingle();
      if (!zone?.is_active || !zone.boundary) return respond({ error: "Activate a service zone with a valid boundary before activating its fare rule." }, 409);
    }
    if (body.is_active) {
      const { error: deactivateError } = await db.from("fare_rules").update({ is_active: false })
        .eq("zone_id", rule.zone_id).eq("is_active", true).neq("id", body.rule_id);
      if (deactivateError) return respond({ error: "The previous active fare rule could not be closed." }, 409);
    }
    const { error } = await db.from("fare_rules").update({ is_active: body.is_active }).eq("id", body.rule_id);
    if (error) return respond({ error: "Fare rule status could not be updated." }, 409);
    const audited = await audit(body.is_active ? "fare_rule_activated" : "fare_rule_deactivated", "fare_rule", String(body.rule_id), { zone_id: rule.zone_id, name: rule.name });
    return respond({ ok: true, message: body.is_active ? "Tarif activé." : "Tarif désactivé.", audit_warning: !audited });
  }

  return respond({ error: "Unsupported administrative action" }, 400);
});
