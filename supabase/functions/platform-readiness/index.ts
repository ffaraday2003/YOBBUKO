import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const respond = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return respond({ error: "Method not allowed" }, 405);

  const authorization = req.headers.get("Authorization") ?? "";
  const token = authorization.replace(/^Bearer\s+/i, "");
  if (!token) return respond({ error: "Authentication required" }, 401);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return respond({ error: "Server configuration unavailable" }, 500);

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await admin.auth.getUser(token);
  if (authError || !authData.user) return respond({ error: "Invalid session" }, 401);

  const { data: profile, error: profileError } = await admin.from("profiles")
    .select("role").eq("id", authData.user.id).maybeSingle();
  if (profileError || profile?.role !== "admin") return respond({ error: "Administrator access required" }, 403);

  const now = new Date();
  const nowIso = now.toISOString();
  const freshSince = new Date(now.getTime() - 3 * 60 * 1000).toISOString();

  const [zones, applicants, approvedRiders, pending] = await Promise.all([
    admin.from("service_zones").select("id").eq("is_active", true).not("boundary", "is", null),
    admin.from("rider_profiles").select("user_id", { count: "exact", head: true }),
    admin.from("rider_profiles").select("user_id", { count: "exact", head: true }).eq("is_approved", true),
    admin.from("deliveries").select("id", { count: "exact", head: true }).eq("status", "pending"),
  ]);
  if ([zones, applicants, approvedRiders, pending].some((result) => result.error)) {
    return respond({ error: "Readiness data unavailable" }, 500);
  }

  const zoneIds = (zones.data ?? []).map((zone) => zone.id);
  let fareCount = 0;
  if (zoneIds.length) {
    const { count, error } = await admin.from("fare_rules").select("id", { count: "exact", head: true })
      .eq("is_active", true).in("zone_id", zoneIds).lte("effective_from", nowIso)
      .or("effective_until.is.null,effective_until.gt." + nowIso);
    if (error) return respond({ error: "Fare-rule readiness data unavailable" }, 500);
    fareCount = count ?? 0;
  }

  const { data: candidateRiders, error: riderError } = await admin.from("rider_profiles")
    .select("user_id").eq("is_approved", true).eq("is_available", true)
    .not("current_location", "is", null).gt("last_location_at", freshSince);
  if (riderError) return respond({ error: "Rider readiness data unavailable" }, 500);

  const candidateIds = (candidateRiders ?? []).map((rider) => rider.user_id);
  let availableRiderCount = 0;
  if (candidateIds.length) {
    const { data: activeAssignments, error: assignmentError } = await admin.from("deliveries")
      .select("rider_id").in("status", ["assigned", "accepted", "picked_up"]).in("rider_id", candidateIds);
    if (assignmentError) return respond({ error: "Active delivery readiness data unavailable" }, 500);
    const busy = new Set((activeAssignments ?? []).map((delivery) => delivery.rider_id).filter(Boolean));
    availableRiderCount = candidateIds.filter((id) => !busy.has(id)).length;
  }

  const senderAddress = Deno.env.get("ORANGE_SMS_SENDER_ADDRESS");
  const senderName = Deno.env.get("ORANGE_SMS_SENDER_NAME");
  const smsConfigured = Boolean(
    Deno.env.get("SEND_SMS_HOOK_SECRET") &&
    Deno.env.get("ORANGE_CLIENT_ID") &&
    Deno.env.get("ORANGE_CLIENT_SECRET") &&
    senderAddress === "tel:+2210000" &&
    (!senderName || /^[A-Za-z0-9 ]{1,11}$/.test(senderName))
  );
  const notificationWorkerConfigured = Boolean(
    Deno.env.get("ORANGE_CLIENT_ID") &&
    Deno.env.get("ORANGE_CLIENT_SECRET") &&
    senderAddress === "tel:+2210000"
  );
  const { data: schedulerReady, error: schedulerError } = await admin.rpc(
    "yobbuko_notification_scheduler_ready",
  );
  if (schedulerError || typeof schedulerReady !== "boolean") {
    return respond({ error: "Notification scheduler readiness data unavailable" }, 500);
  }
  const notificationSchedulerConfigured = schedulerReady;
  const zoneCount = zoneIds.length;
  const approvedRiderCount = approvedRiders.count ?? 0;
  const applicationCount = applicants.count ?? 0;
  const result = {
    generated_at: nowIso,
    active_service_zones: zoneCount,
    active_fare_rules: fareCount,
    rider_applications: applicationCount,
    approved_riders: approvedRiderCount,
    available_riders: availableRiderCount,
    pending_deliveries: pending.count ?? 0,
    checks: {
      service_zone_configured: zoneCount === 1,
      fare_rules_configured: fareCount === 1,
      rider_onboarding_started: applicationCount > 0,
      rider_available_for_dispatch: availableRiderCount > 0,
      orange_sms_configured: smsConfigured,
      notification_worker_configured: notificationWorkerConfigured,
      notification_scheduler_configured: notificationSchedulerConfigured,
      pilot_ready: zoneCount === 1 && fareCount === 1 && approvedRiderCount > 0 &&
        availableRiderCount > 0 && smsConfigured && notificationWorkerConfigured &&
        notificationSchedulerConfigured,
    },
  };
  return respond(result);
});