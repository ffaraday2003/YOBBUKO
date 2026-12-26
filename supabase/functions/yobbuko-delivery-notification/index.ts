import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const TOKEN_URL = "https://api.orange.com/oauth/v3/token";
const SMS_API = "https://api.orange.com/smsmessaging/v1/outbound";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
let cachedToken: string | null = null;
let tokenExpiresAt = 0;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: cors });
}

async function orangeToken(clientId: string, clientSecret: string, forceRefresh = false): Promise<string> {
  if (forceRefresh) {
    cachedToken = null;
    tokenExpiresAt = 0;
  }
  if (cachedToken && Date.now() < tokenExpiresAt - 60_000) return cachedToken;
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: {
      "Authorization": "Basic " + btoa(clientId + ":" + clientSecret),
      "Content-Type": "application/x-www-form-urlencoded",
      "Accept": "application/json",
    },
    body: "grant_type=client_credentials",
    signal: AbortSignal.timeout(10_000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || typeof data.access_token !== "string") {
    throw new Error("Orange authentication failed");
  }
  cachedToken = data.access_token;
  tokenExpiresAt = Date.now() + Math.max(60, Number(data.expires_in) || 3600) * 1000;
  return data.access_token;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authorization = req.headers.get("Authorization") ?? "";
  const token = authorization.replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Authentication required" }, 401);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) return json({ error: "Server configuration unavailable" }, 500);

  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await userClient.auth.getUser(token);
  if (authError || !authData.user) return json({ error: "Invalid session" }, 401);

  let body: { delivery_id?: unknown; event_type?: unknown };
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON body" }, 400); }
  if (typeof body.delivery_id !== "string" || !UUID.test(body.delivery_id) ||
      !["assigned", "picked_up", "delivered"].includes(String(body.event_type))) {
    return json({ error: "Valid delivery_id and event_type are required" }, 400);
  }
  const deliveryId = body.delivery_id;
  const eventType = String(body.event_type);

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: delivery, error: deliveryError } = await admin.from("deliveries")
    .select("id,customer_id,rider_id,public_reference,status")
    .eq("id", deliveryId).maybeSingle();
  if (deliveryError) return json({ error: "Delivery could not be verified" }, 500);
  if (!delivery) return json({ error: "Delivery not found" }, 404);

  const { data: profile, error: profileError } = await admin.from("profiles")
    .select("role").eq("id", authData.user.id).maybeSingle();
  if (profileError) return json({ error: "Account could not be verified" }, 500);
  const participant = delivery.customer_id === authData.user.id || delivery.rider_id === authData.user.id;
  if (!participant && profile?.role !== "admin") return json({ error: "Not authorized for this delivery" }, 403);

  // Only allow a notification after the corresponding delivery state is persisted.
  // This prevents a participant from requesting a future or fabricated status SMS.
  const requiredStatus: Record<string, string> = {
    assigned: "assigned",
    picked_up: "picked_up",
    delivered: "delivered",
  };
  if (delivery.status !== requiredStatus[eventType]) {
    return json({ error: "Notification does not match the current delivery status" }, 409);
  }

  let notificationId: string | null = null;
  try {
    const { data: claim, error: claimError } = await admin.rpc("claim_delivery_sms_notification", {
      p_delivery_id: deliveryId,
      p_event_type: eventType,
    });
    if (claimError) throw claimError;
    if (!claim?.should_send) {
      return json({ ok: true, sent: false, already_processed: true, status: claim?.status ?? "pending" });
    }
    notificationId = claim.notification_id;
    const phone = claim.phone;
    if (typeof phone !== "string" || !/^\+[1-9]\d{7,14}$/.test(phone)) {
      throw new Error("Customer phone is unavailable");
    }

    const clientId = Deno.env.get("ORANGE_CLIENT_ID");
    const clientSecret = Deno.env.get("ORANGE_CLIENT_SECRET");
    const senderAddress = Deno.env.get("ORANGE_SMS_SENDER_ADDRESS");
    const senderName = Deno.env.get("ORANGE_SMS_SENDER_NAME");
    if (!clientId || !clientSecret || senderAddress !== "tel:+2210000") {
      throw new Error("Orange SMS is not configured");
    }
    if (senderName && !/^[A-Za-z0-9 ]{1,11}$/.test(senderName)) {
      throw new Error("Orange sender name is invalid");
    }

    const reference = String(claim.public_reference ?? "YOBBUKO");
    const messages: Record<string, string> = {
      assigned: `YOBBUKO : votre livraison ${reference} a ete attribuee a un livreur. Suivez son avancee dans l'application.`,
      picked_up: `YOBBUKO : votre colis ${reference} a ete recupere et est en route vers sa destination.`,
      delivered: `YOBBUKO : votre livraison ${reference} a ete confirmee comme livree. Merci d'avoir choisi YOBBUKO.`,
    };
    const accessToken = await orangeToken(clientId, clientSecret);
    const { data: sendAt, error: rateLimitError } = await admin.rpc("reserve_orange_sms_slot");
    if (rateLimitError || !sendAt) throw new Error("Orange SMS rate limiter unavailable");
    const waitMs = Math.max(0, Date.parse(sendAt) - Date.now());
    if (waitMs > 0) await new Promise(resolve => setTimeout(resolve, waitMs));
    const outboundSMSMessageRequest: Record<string, unknown> = {
      address: `tel:${phone}`,
      senderAddress,
      outboundSMSTextMessage: { message: messages[eventType] },
    };
    if (senderName) outboundSMSMessageRequest.senderName = senderName;

    const sendRequest = (bearer: string) => fetch(`${SMS_API}/${encodeURIComponent(senderAddress)}/requests`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${bearer}`,
        "Content-Type": "application/json",
        "Accept": "application/json",
      },
      body: JSON.stringify({ outboundSMSMessageRequest }),
      signal: AbortSignal.timeout(12_000),
    });
    let response = await sendRequest(accessToken);
    if (response.status === 401) {
      const refreshed = await orangeToken(clientId, clientSecret, true);
      response = await sendRequest(refreshed);
    }
    const providerResult = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error("Orange delivery notification rejected", { httpStatus: response.status });
      throw new Error("Orange rejected the delivery notification");
    }
    const providerUrl = providerResult?.outboundSMSMessageRequest?.resourceURL;
    const providerReference = typeof providerUrl === "string" ? providerUrl.slice(-120) : null;
    const { error: updateError } = await admin.from("delivery_sms_notifications")
      .update({ status: "sent", provider_reference: providerReference, sent_at: new Date().toISOString(), updated_at: new Date().toISOString(), last_error: null })
      .eq("id", notificationId);
    if (updateError) console.error("Notification sent but log update failed");
    return json({ ok: true, sent: true, event_type: eventType });
  } catch (error) {
    if (notificationId) {
      await admin.from("delivery_sms_notifications")
        .update({ status: "failed", last_error: "delivery_sms_send_failed", updated_at: new Date().toISOString() })
        .eq("id", notificationId);
    }
    console.error("Delivery SMS notification failed", error instanceof Error ? error.message : "unknown error");
    return json({ error: "Delivery SMS notification could not be sent" }, 502);
  }
});