import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TOKEN_URL = "https://api.orange.com/oauth/v3/token";
const SMS_API = "https://api.orange.com/smsmessaging/v1/outbound";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers });
}

async function getOrangeToken(clientId: string, clientSecret: string): Promise<string> {
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: {
      "Authorization": "Basic " + btoa(clientId + ":" + clientSecret),
      "Content-Type": "application/x-www-form-urlencoded",
      "Accept": "application/json",
    },
    body: "grant_type=client_credentials",
    signal: AbortSignal.timeout(10000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || typeof data.access_token !== "string") {
    throw new Error("Orange authentication failed");
  }
  return data.access_token;
}

async function sendPinSms(reserveSmsSlot: () => PromiseLike<{ data: unknown; error: unknown }>, phone: string, pin: string, reference: string) {
  const clientId = Deno.env.get("ORANGE_CLIENT_ID");
  const clientSecret = Deno.env.get("ORANGE_CLIENT_SECRET");
  const senderAddress = Deno.env.get("ORANGE_SMS_SENDER_ADDRESS");
  const senderName = Deno.env.get("ORANGE_SMS_SENDER_NAME");
  if (!clientId || !clientSecret || senderAddress !== "tel:+2210000") {
    return { sent: false, reason: "orange_not_configured" };
  }
  if (senderName && !/^[A-Za-z0-9 ]{1,11}$/.test(senderName)) {
    return { sent: false, reason: "orange_sender_name_invalid" };
  }
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
    return { sent: false, reason: "customer_phone_unavailable" };
  }

  const { data: sendAt, error: rateError } = await reserveSmsSlot();
  if (rateError || typeof sendAt !== "string") return { sent: false, reason: "sms_rate_limiter_unavailable" };
  const waitMs = Math.max(0, Date.parse(sendAt) - Date.now());
  if (waitMs > 0) await new Promise(resolve => setTimeout(resolve, waitMs));

  const token = await getOrangeToken(clientId, clientSecret);
  const outboundSMSMessageRequest: Record<string, unknown> = {
    address: `tel:${phone}`,
    senderAddress,
    outboundSMSTextMessage: {
      message: `YOBBUKO : code de remise de votre livraison ${reference} : ${pin}. Communiquez-le au livreur uniquement au moment de la remise du colis.`,
    },
  };
  if (senderName) outboundSMSMessageRequest.senderName = senderName;

  const send = (bearer: string) => fetch(`${SMS_API}/${encodeURIComponent(senderAddress)}/requests`, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${bearer}`,
      "Content-Type": "application/json",
      "Accept": "application/json",
    },
    body: JSON.stringify({ outboundSMSMessageRequest }),
    signal: AbortSignal.timeout(12000),
  });

  let response = await send(token);
  if (response.status === 401) {
    response = await send(await getOrangeToken(clientId, clientSecret));
  }
  if (!response.ok) {
    console.error("Orange delivery PIN SMS rejected", { httpStatus: response.status });
    return { sent: false, reason: "orange_rejected_request" };
  }
  return { sent: true, reason: null };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authHeader = req.headers.get("Authorization");
  if (!url || !anonKey || !serviceKey) {
    return json({ error: "Server configuration unavailable" }, 500);
  }
  if (!authHeader || !/^Bearer\s+\S+$/i.test(authHeader)) {
    return json({ error: "Authentication required" }, 401);
  }

  try {
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser(token);
    if (authError || !authData.user) return json({ error: "Unauthorized" }, 401);

    const body = await req.json().catch(() => ({}));
    const deliveryId = body?.delivery_id;
    const pin = body?.delivery_pin;
    if (typeof deliveryId !== "string" || !UUID.test(deliveryId) ||
        typeof pin !== "string" || !/^\d{6}$/.test(pin)) {
      return json({ error: "A valid delivery_id and six-digit delivery_pin are required" }, 400);
    }

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: delivery, error } = await admin.from("deliveries")
      .select("id,customer_id,status,public_reference")
      .eq("id", deliveryId).maybeSingle();
    if (error) throw error;
    if (!delivery || delivery.customer_id !== authData.user.id) {
      return json({ error: "Delivery not found" }, 404);
    }
    if (!["assigned", "accepted"].includes(delivery.status)) {
      return json({ error: "PIN can only be issued after a rider is assigned" }, 409);
    }

    const { data: saved, error: saveError } = await admin.rpc("set_delivery_pin", {
      p_delivery_id: deliveryId,
      p_pin: pin,
    });
    if (saveError) throw saveError;
    if (saved !== true) {
      return json({ error: "PIN could not be confirmed; retry using the same code if the delivery is still active" }, 409);
    }

    const { data: profile, error: profileError } = await admin.from("profiles")
      .select("phone_e164").eq("id", authData.user.id).maybeSingle();
    if (profileError) throw profileError;

    let sms = { sent: false, reason: "customer_phone_unavailable" as string | null };
    if (profile?.phone_e164) {
      try {
        sms = await sendPinSms(() => admin.rpc("reserve_orange_sms_slot"), profile.phone_e164, pin, delivery.public_reference);
      } catch (_smsError) {
        console.error("Delivery PIN was issued but SMS sending failed");
        sms = { sent: false, reason: "sms_provider_error" };
      }
    }

    return json({
      ok: true,
      delivery_id: deliveryId,
      delivery_pin: pin,
      expires_in_minutes: 30,
      sms_sent: sms.sent,
      sms_status: sms.sent ? "sent" : "not_sent",
      sms_reason: sms.reason,
      message: "Show this code only to the assigned rider when the parcel is handed over.",
    });
  } catch (error) {
    console.error("issue-delivery-pin failed", error);
    return json({ error: "Delivery PIN could not be issued" }, 500);
  }
});