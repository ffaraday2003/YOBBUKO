import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: cors });

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authHeader = req.headers.get("Authorization");
  if (!url || !anonKey || !serviceKey) {
    return new Response(JSON.stringify({ error: "Server configuration unavailable" }), { status: 500, headers: cors });
  }
  if (!authHeader || !/^Bearer\\s+\\S+$/i.test(authHeader)) {
    return new Response(JSON.stringify({ error: "Authentication required" }), { status: 401, headers: cors });
  }

  try {
    const token = authHeader.replace(/^Bearer\\s+/i, "").trim();
    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser(token);
    if (authError || !authData.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: cors });
    }

    const body = await req.json().catch(() => ({}));
    const deliveryId = body?.delivery_id;
    if (typeof deliveryId !== "string" || !UUID.test(deliveryId)) {
      return new Response(JSON.stringify({ error: "A valid delivery_id is required" }), { status: 400, headers: cors });
    }

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: delivery, error: deliveryError } = await admin
      .from("deliveries")
      .select("id,customer_id,status,rider_id")
      .eq("id", deliveryId)
      .maybeSingle();
    if (deliveryError) throw deliveryError;
    if (!delivery || delivery.customer_id !== authData.user.id) {
      return new Response(JSON.stringify({ error: "Delivery not found" }), { status: 404, headers: cors });
    }

    const { error: expiryError } = await admin.rpc("expire_delivery_offers", { p_delivery_id: deliveryId });
    if (expiryError) throw expiryError;

    const { data: refreshed, error: refreshError } = await admin
      .from("deliveries")
      .select("id,status,rider_id")
      .eq("id", deliveryId)
      .single();
    if (refreshError) throw refreshError;

    if (refreshed.status !== "pending" || refreshed.rider_id) {
      const activeAssignment = ["assigned", "accepted", "picked_up"].includes(refreshed.status) && !!refreshed.rider_id;
      return new Response(JSON.stringify({
        ok: true,
        assigned: activeAssignment,
        status: refreshed.status,
        ...(activeAssignment ? { offer_expires_in_seconds: 60 } : {}),
        message: activeAssignment
          ? "A rider is already assigned to this delivery"
          : "Delivery is no longer awaiting dispatch",
      }), { status: 200, headers: cors });
    }

    const { data: riderId, error: dispatchError } = await admin.rpc("assign_nearest_rider", { p_delivery_id: deliveryId });
    if (dispatchError) {
      // Concurrent customer refreshes can race to dispatch the same delivery.
      // Re-read before returning an error: another request may have assigned it.
      const { data: afterRace, error: rereadError } = await admin
        .from("deliveries")
        .select("status,rider_id")
        .eq("id", deliveryId)
        .single();
      if (rereadError) throw dispatchError;
      const assignedByAnotherRequest =
        ["assigned", "accepted", "picked_up"].includes(afterRace.status) && !!afterRace.rider_id;
      if (!assignedByAnotherRequest) throw dispatchError;
      return new Response(JSON.stringify({
        ok: true,
        assigned: true,
        status: afterRace.status,
        offer_expires_in_seconds: 60,
        message: "A rider was assigned by a concurrent dispatch request",
      }), { status: 200, headers: cors });
    }
    if (!riderId) {
      return new Response(JSON.stringify({
        ok: true,
        assigned: false,
        status: "pending",
        message: "No eligible rider is currently available; retry dispatch later",
      }), { status: 200, headers: cors });
    }

    // Never return the rider's internal user ID to the customer.
    return new Response(JSON.stringify({
      ok: true,
      assigned: true,
      status: "assigned",
      offer_expires_in_seconds: 60,
    }), { status: 200, headers: cors });
  } catch (error) {
    console.error("dispatch-delivery failed", error);
    return new Response(JSON.stringify({ error: "Dispatch could not be completed" }), { status: 500, headers: cors });
  }
});