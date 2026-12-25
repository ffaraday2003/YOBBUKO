import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const TOKEN_URL = "https://api.orange.com/oauth/v3/token";
const SMS_API = "https://api.orange.com/smsmessaging/v1/outbound";
let cachedToken: string | null = null;
let tokenExpiresAt = 0;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: cors });
}

async function orangeToken(clientId: string, clientSecret: string, forceRefresh = false) {
  if (forceRefresh) { cachedToken = null; tokenExpiresAt = 0; }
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

  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const supplied = req.headers.get("x-yobbuko-worker-token") ?? "";
  if (!serviceKey || !/^[a-f0-9]{64}$/i.test(supplied)) {
    return json({ error: "Service authorization required" }, 401);
  }

  const url = Deno.env.get("SUPABASE_URL");
  if (!url) return json({ error: "Server configuration unavailable" }, 500);
  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: workerAuthorized, error: workerAuthError } = await admin.rpc(
    "verify_yobbuko_notification_worker_token",
    { p_token: supplied },
  );
  if (workerAuthError || workerAuthorized !== true) {
    return json({ error: "Service authorization required" }, 401);
  }

  const clientId = Deno.env.get("ORANGE_CLIENT_ID");
  const clientSecret = Deno.env.get("ORANGE_CLIENT_SECRET");
  const senderAddress = Deno.env.get("ORANGE_SMS_SENDER_ADDRESS");
  const senderName = Deno.env.get("ORANGE_SMS_SENDER_NAME");
  if (!clientId || !clientSecret || senderAddress !== "tel:+2210000") {
    const configuration = {
      hasSupabaseUrl: !!url,
      hasClientId: !!clientId,
      hasClientSecret: !!clientSecret,
      hasSenderAddress: !!senderAddress,
      senderAddressValid: senderAddress === "tel:+2210000",
    };
    console.warn("Orange SMS is not configured; worker skipped this cycle", configuration);
    // This is an expected operational pause, not a failed worker execution.
    // Returning 200 prevents the once-per-minute scheduler from generating
    // a continuous 5xx health alert while credentials are intentionally absent.
    // No queue item is claimed and no SMS is attempted in this branch.
    return json({ ok: false, blocked: "orange_sms_not_configured", examined: 0, sent: 0, skipped: 0, failed: 0 }, 200);
  }
  if (senderName && !/^[A-Za-z0-9 ]{1,11}$/.test(senderName)) {
    return json({ error: "Orange sender name is invalid" }, 503);
  }

  const { data: events, error } = await admin.rpc("get_unprocessed_delivery_notification_events");
  if (error) {
    console.error("Notification worker could not read pending delivery events");
    return json({ error: "Queue scan failed" }, 500);
  }

  let examined = 0;
  let sent = 0;
  let skipped = 0;
  let failed = 0;
  for (const event of events) {
    examined++;
    let notificationId: string | null = null;
    try {
      const { data: claim, error: claimError } = await admin.rpc("claim_delivery_sms_notification", {
        p_delivery_id: event.delivery_id,
        p_event_type: event.event_type,
      });
      if (claimError) throw new Error("Notification claim failed");
      if (!claim?.should_send) { skipped++; continue; }
      notificationId = claim.notification_id;
      const phone = claim.phone;
      if (typeof phone !== "string" || !/^\+[1-9]\d{7,14}$/.test(phone)) {
        throw new Error("Customer phone unavailable");
      }

      const messages: Record<string, string> = {
        assigned: `YOBBUKO : votre livraison ${String(claim.public_reference ?? "")} a ete attribuee a un livreur. Suivez son avancee dans l'application.`,
        picked_up: `YOBBUKO : votre colis ${String(claim.public_reference ?? "")} a ete recupere et est en route vers sa destination.`,
        delivered: `YOBBUKO : votre livraison ${String(claim.public_reference ?? "")} a ete confirmee comme livree. Merci d'avoir choisi YOBBUKO.`,
      };
      const accessToken = await orangeToken(clientId, clientSecret);
      const { data: sendAt, error: rateError } = await admin.rpc("reserve_orange_sms_slot");
      if (rateError || !sendAt) throw new Error("SMS rate limiter unavailable");
      const waitMs = Math.max(0, Date.parse(sendAt) - Date.now());
      if (waitMs > 0) await new Promise(resolve => setTimeout(resolve, waitMs));

      const outboundSMSMessageRequest: Record<string, unknown> = {
        address: `tel:${phone}`,
        senderAddress,
        outboundSMSTextMessage: { message: messages[event.event_type] },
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
        signal: AbortSignal.timeout(12_000),
      });
      let response = await send(accessToken);
      if (response.status === 401) response = await send(await orangeToken(clientId, clientSecret, true));
      const providerResult = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(`Orange rejected request (${response.status})`);
      const providerUrl = providerResult?.outboundSMSMessageRequest?.resourceURL;
      const { error: updateError } = await admin.from("delivery_sms_notifications")
        .update({
          status: "sent",
          provider_reference: typeof providerUrl === "string" ? providerUrl.slice(-120) : null,
          sent_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          last_error: null,
        }).eq("id", notificationId);
      if (updateError) console.error("SMS sent but notification record update failed");
      sent++;
    } catch (err) {
      failed++;
      if (notificationId) {
        await admin.from("delivery_sms_notifications")
          .update({
            status: "failed",
            last_error: "delivery_sms_send_failed",
            updated_at: new Date().toISOString(),
          }).eq("id", notificationId);
      }
      console.error("Notification worker item failed", err instanceof Error ? err.message : "unknown");
    }
  }
  return json({ ok: true, examined, sent, skipped, failed });
});