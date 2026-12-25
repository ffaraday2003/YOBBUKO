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

  let body: { action?: unknown; rider_id?: unknown; delivery_id?: unknown };
  try { body = await req.json(); } catch { return respond({ error: "Invalid JSON body" }, 400); }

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
    const { error: auditError } = await db.from("admin_audit_log").insert({
      admin_id: adminId, action: approve ? "rider_approved" : "rider_suspended",
      resource_type: "rider_profile", resource_id: riderId,
      details: { previous_approval: rider.is_approved, new_approval: approve },
    });
    return respond({ ok: true, action: body.action, audit_warning: !!auditError });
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
      const { data: latest, error: latestError } = await db.from("deliveries")
        .select("status,rider_id").eq("id", body.delivery_id).maybeSingle();
      if (!latestError && latest?.rider_id && ["assigned", "accepted", "picked_up"].includes(latest.status)) {
        return respond({ ok: true, assigned: true, already_assigned: true, status: latest.status });
      }
      return respond({ error: "Assignment failed; refresh delivery state" }, 409);
    }
    if (!assignedRider) return respond({ ok: false, message: "No eligible rider is currently available" });
    const { error: auditError } = await db.from("admin_audit_log").insert({
      admin_id: adminId, action: "delivery_assigned_by_admin", resource_type: "delivery",
      resource_id: body.delivery_id, details: { method: "nearest_eligible_rider" },
    });
    return respond({ ok: true, assigned: true, audit_warning: !!auditError });
  }
  return respond({ error: "Unsupported administrative action" }, 400);
});