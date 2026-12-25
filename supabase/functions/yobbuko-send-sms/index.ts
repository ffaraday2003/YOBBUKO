import { Webhook } from "https://esm.sh/standardwebhooks@1.0.0";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = { "Content-Type": "application/json" };
const TOKEN_URL = "https://api.orange.com/oauth/v3/token";
const ORANGE_SMS_API = "https://api.orange.com/smsmessaging/v1/outbound";

let cachedToken: string | null = null;
let tokenExpiresAt = 0;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

async function getOrangeToken(clientId: string, clientSecret: string, forceRefresh = false): Promise<string> {
  if (forceRefresh) {
    cachedToken = null;
    tokenExpiresAt = 0;
  }
  if (cachedToken && Date.now() < tokenExpiresAt - 60_000) return cachedToken;
  const credentials = btoa(clientId + ":" + clientSecret);
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: {
      "Authorization": `Basic ${credentials}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "Accept": "application/json",
    },
    body: "grant_type=client_credentials",
    signal: AbortSignal.timeout(10_000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || typeof data.access_token !== "string") {
    console.error("Orange OAuth token request failed", {
      httpStatus: response.status,
      error: data?.error ?? "unknown",
    });
    throw new Error("Orange authentication failed");
  }
  cachedToken = data.access_token;
  tokenExpiresAt = Date.now() + Math.max(60, Number(data.expires_in) || 3600) * 1000;
  return data.access_token;
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const hookSecret = Deno.env.get("SEND_SMS_HOOK_SECRET");
  const clientId = Deno.env.get("ORANGE_CLIENT_ID");
  const clientSecret = Deno.env.get("ORANGE_CLIENT_SECRET");
  const senderAddress = Deno.env.get("ORANGE_SMS_SENDER_ADDRESS");
  const senderName = Deno.env.get("ORANGE_SMS_SENDER_NAME");

  if (!hookSecret || !clientId || !clientSecret || !senderAddress) {
    console.error("SMS hook is missing required server configuration");
    return json({ error: "SMS provider is not fully configured" }, 500);
  }
  // Orange Senegal documents tel:+2210000 as the country sender number.
  if (senderAddress !== "tel:+2210000") {
    console.error("Orange Senegal sender address configuration is invalid");
    return json({ error: "SMS sender must use Orange Senegal's tel:+2210000 address" }, 500);
  }
  if (senderName && !/^[A-Za-z0-9 ]{1,11}$/.test(senderName)) {
    console.error("Orange sender name configuration is invalid");
    return json({ error: "SMS sender name must be 1–11 alphanumeric characters or spaces" }, 500);
  }

  let user: { phone?: string };
  let sms: { otp?: string };
  try {
    const rawBody = await req.text();
    const secret = hookSecret.replace(/^v1,whsec_/, "");
    const webhook = new Webhook(secret);
    const verified = webhook.verify(rawBody, Object.fromEntries(req.headers)) as {
      user?: { phone?: string };
      sms?: { otp?: string };
    };
    user = verified.user ?? {};
    sms = verified.sms ?? {};
  } catch (_error) {
    return json({ error: "Invalid SMS hook signature" }, 401);
  }

  const phone = user.phone;
  const otp = sms.otp;
  if (!phone || !/^\+[1-9]\d{7,14}$/.test(phone) || !otp || !/^\d{4,8}$/.test(otp)) {
    return json({ error: "Invalid phone or OTP payload" }, 400);
  }

  const message = `Votre code YOBBUKO est : ${otp}. Ne le partagez avec personne.`;
  try {
    const token = await getOrangeToken(clientId, clientSecret);
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceKey) throw new Error("SMS rate limiter unavailable");
    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: sendAt, error: rateLimitError } = await admin.rpc("reserve_orange_sms_slot");
    if (rateLimitError || !sendAt) throw new Error("SMS rate limiter unavailable");
    const waitMs = Math.max(0, Date.parse(sendAt) - Date.now());
    if (waitMs > 0) await new Promise(resolve => setTimeout(resolve, waitMs));
    const encodedSender = encodeURIComponent(senderAddress);
    const outboundSMSMessageRequest: Record<string, unknown> = {
      address: `tel:${phone}`,
      senderAddress,
      outboundSMSTextMessage: { message },
    };
    if (senderName) outboundSMSMessageRequest.senderName = senderName;

    const sendRequest = (bearer: string) => fetch(`${ORANGE_SMS_API}/${encodedSender}/requests`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${bearer}`,
        "Content-Type": "application/json",
        "Accept": "application/json",
      },
      body: JSON.stringify({ outboundSMSMessageRequest }),
      signal: AbortSignal.timeout(12_000),
    });
    let response = await sendRequest(token);
    if (response.status === 401) {
      const refreshedToken = await getOrangeToken(clientId, clientSecret, true);
      response = await sendRequest(refreshedToken);
    }

    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error("Orange SMS request rejected", {
        httpStatus: response.status,
        providerError: result?.requestError?.serviceException?.text
          ?? result?.requestError?.policyException?.text
          ?? result?.error ?? "unknown",
      });
      return json({ error: "SMS delivery request failed" }, 502);
    }
    return json({});
  } catch (_error) {
    console.error("Orange SMS request failed");
    return json({ error: "SMS provider unavailable" }, 502);
  }
});