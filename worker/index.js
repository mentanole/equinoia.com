// License delivery: Polar reports a paid order, the Worker signs a license key and emails it.
// Everything outside /api/* is served as static files.
//
// Secrets (Cloudflare dashboard, never in this public repo):
//   LICENSE_SIGNING_KEY   base64 of the app's 32-byte Ed25519 private key
//   POLAR_WEBHOOK_SECRET  whsec_... from the Polar webhook endpoint
//   RESEND_API_KEY        sending-only key from Resend

const WEBHOOK_PATH = "/api/polar-webhook";
const MAX_CLOCK_SKEW_SECONDS = 300;

// DER header that turns a raw 32-byte Ed25519 seed into the PKCS#8 form Web Crypto imports.
const PKCS8_PREFIX = [0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20];

const encoder = new TextEncoder();
const fromBase64 = (text) => Uint8Array.from(atob(text.trim()), (c) => c.charCodeAt(0));
const toBase64Url = (bytes) =>
  btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname !== WEBHOOK_PATH) {
      return pathname.startsWith("/api/") ? reply(404, "Not found") : env.ASSETS.fetch(request);
    }
    if (request.method !== "POST") return reply(405, "Method not allowed");
    if (!env.LICENSE_SIGNING_KEY || !env.POLAR_WEBHOOK_SECRET || !env.RESEND_API_KEY) {
      console.error("license delivery: secrets are not configured");
      return reply(503, "Not configured");
    }

    const body = await request.text();
    if (!(await isFromPolar(request.headers, body, env.POLAR_WEBHOOK_SECRET))) return reply(403, "Invalid signature");

    const event = JSON.parse(body);
    if (event.type !== "order.paid") return reply(202, "Ignored");

    // Any non-2xx answer makes Polar retry, and the failure shows up in its delivery log.
    const order = event.data;
    try {
      if (!order.customer?.email) throw new Error("the order has no customer email");
      const key = await issueKey(order.id, env);
      await sendKey(order, key, env);
    } catch (error) {
      console.error(`license delivery failed for order ${order.id}: ${error.message}`);
      return reply(500, "Delivery failed");
    }
    console.log(`license sent for order ${order.id}`);
    return reply(202, "Sent");
  },
};

function reply(status, text) {
  return new Response(text, { status, headers: { "Cache-Control": "no-store" } });
}

// Standard Webhooks: base64 HMAC-SHA256 over "id.timestamp.body".
async function isFromPolar(headers, body, secret) {
  const id = headers.get("webhook-id");
  const timestamp = headers.get("webhook-timestamp");
  const signatures = headers.get("webhook-signature");
  if (!id || !timestamp || !signatures) return false;
  if (!(Math.abs(Date.now() / 1000 - Number(timestamp)) <= MAX_CLOCK_SKEW_SECONDS)) return false;

  const hmac = { name: "HMAC", hash: "SHA-256" };
  const key = await crypto.subtle.importKey("raw", fromBase64(secret.trim().replace(/^whsec_/, "")), hmac, false, ["verify"]);
  const signed = encoder.encode(`${id}.${timestamp}.${body}`);
  for (const entry of signatures.split(" ")) {
    const [version, value] = entry.split(",");
    if (version !== "v1" || !value) continue;
    try {
      if (await crypto.subtle.verify("HMAC", key, fromBase64(value), signed)) return true;
    } catch {
      // not valid base64: treat it as a wrong signature
    }
  }
  return false;
}

// Same format the app checks offline: base64url(nonce[16] || Ed25519 signature[64] over the nonce).
// The nonce comes from the order id, so a retried webhook always yields the same key.
async function issueKey(orderId, env) {
  const seed = fromBase64(env.LICENSE_SIGNING_KEY);
  if (seed.length !== 32) throw new Error("LICENSE_SIGNING_KEY must be 32 bytes in base64");
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(`equinoia-license:${orderId}`));
  const nonce = new Uint8Array(digest).slice(0, 16);

  const signingKey = await crypto.subtle.importKey("pkcs8", new Uint8Array([...PKCS8_PREFIX, ...seed]), "Ed25519", false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign("Ed25519", signingKey, nonce));

  // Never email a key the app would reject: check it against the public key built into the app.
  const publicKey = await crypto.subtle.importKey("raw", fromBase64(env.LICENSE_PUBLIC_KEY), "Ed25519", false, ["verify"]);
  if (!(await crypto.subtle.verify("Ed25519", publicKey, signature, nonce))) {
    throw new Error("LICENSE_SIGNING_KEY does not match the public key in the app");
  }
  return toBase64Url(new Uint8Array([...nonce, ...signature]));
}

async function sendKey(order, key, env) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `license-${order.id}`,
    },
    body: JSON.stringify({
      from: "Equinoia <support@equinoia.com>",
      to: [order.customer.email],
      subject: "Your Equinoia license key",
      text: [
        "Thank you for buying Equinoia!",
        "Your license key:",
        key,
        'To activate it, open Equinoia, go to Settings > About, click "Enter license key" and paste it there.',
        "Don't have the app yet? Download it from https://equinoia.com",
        "Please keep this email: you will need the key if you reinstall Equinoia or move to another computer.",
        "Questions? Just reply to this email.",
      ].join("\n\n"),
    }),
    signal: AbortSignal.timeout(8000), // Polar gives up after 10 seconds
  });
  if (!response.ok) throw new Error(`Resend answered ${response.status}`);
}
