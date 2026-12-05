const crypto = require("crypto");

const RAZORPAY_API = "https://api.razorpay.com/v1";

function authHeader(keyId, keySecret) {
  const token = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  return `Basic ${token}`;
}

function timingSafeEqualHex(a, b) {
  if (!a || !b) return false;
  const bufA = Buffer.from(String(a), "utf8");
  const bufB = Buffer.from(String(b), "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verifies Razorpay Key ID and Key Secret by making a lightweight read call.
 */
async function verifyRazorpayCredentials(keyId, keySecret) {
  if (!keyId || !keySecret) throw new Error("RAZORPAY_CREDENTIALS_REQUIRED");

  let res;
  try {
    res = await fetch(`${RAZORPAY_API}/payments?count=1`, {
      method: "GET",
      headers: { Authorization: authHeader(keyId, keySecret) },
      signal: AbortSignal.timeout(12000),
    });
  } catch (err) {
    console.error("Razorpay verification request failed:", err.message);
    throw new Error("RAZORPAY_UNREACHABLE");
  }

  if (res.status === 401 || res.status === 403) {
    throw new Error("RAZORPAY_INVALID_CREDENTIALS");
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`RAZORPAY_API_ERROR: ${detail.slice(0, 200)}`);
  }

  return { verified: true, mode: String(keyId).startsWith("rzp_live_") ? "live" : "test" };
}

/**
 * Creates a hosted Razorpay Payment Link for the exact invoice amount.
 * Razorpay Payment Links support UPI, cards, netbanking, and wallets.
 */
async function createRazorpayPaymentLink({ keyId, keySecret, invoice, callbackUrl }) {
  const referenceId = `${invoice.id.slice(0, 8)}-${Date.now()}`;
  const customer = {
    name: invoice.client_name || "Customer",
    ...(invoice.client_email ? { email: invoice.client_email } : {}),
    ...(invoice.client_phone ? { contact: invoice.client_phone } : {}),
  };

  let res;
  try {
    res = await fetch(`${RAZORPAY_API}/payment_links`, {
      method: "POST",
      headers: {
        Authorization: authHeader(keyId, keySecret),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: invoice.total_amount,
        currency: String(invoice.currency || "INR").toUpperCase(),
        accept_partial: false,
        reference_id: referenceId,
        description: `Invoice ${invoice.invoice_number}`,
        customer,
        notify: { sms: false, email: false },
        reminder_enable: false,
        notes: {
          invoiceId: invoice.id,
          userId: invoice.user_id,
          invoiceNumber: invoice.invoice_number,
        },
        callback_url: callbackUrl,
        callback_method: "get",
      }),
      signal: AbortSignal.timeout(15000),
    });
  } catch (err) {
    console.error("Razorpay payment link creation failed:", err.message);
    throw new Error("RAZORPAY_UNREACHABLE");
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.short_url) {
    const msg = data?.error?.description || `HTTP ${res.status}`;
    throw new Error(`RAZORPAY_LINK_FAILED: ${msg}`);
  }

  return {
    id: data.id,
    url: data.short_url,
    referenceId,
  };
}

/**
 * Fetches a Razorpay Payment Link to double-check its status and invoice metadata.
 */
async function fetchRazorpayPaymentLink({ keyId, keySecret, paymentLinkId }) {
  const res = await fetch(`${RAZORPAY_API}/payment_links/${encodeURIComponent(paymentLinkId)}`, {
    method: "GET",
    headers: { Authorization: authHeader(keyId, keySecret) },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) {
    throw new Error("RAZORPAY_FETCH_FAILED");
  }
  return res.json();
}

/**
 * Verifies the callback query signature returned by Razorpay Payment Links.
 */
function verifyRazorpayCallbackSignature({
  paymentLinkId,
  referenceId,
  paymentLinkStatus,
  paymentId,
  signature,
  keySecret,
}) {
  if (!paymentLinkId || !referenceId || !paymentLinkStatus || !paymentId || !signature || !keySecret) {
    return false;
  }
  const payload = `${paymentLinkId}|${referenceId}|${paymentLinkStatus}|${paymentId}`;
  const expected = crypto.createHmac("sha256", keySecret).update(payload).digest("hex");
  return timingSafeEqualHex(expected, signature);
}

/**
 * Verifies Razorpay's `x-razorpay-signature` header over the raw JSON body.
 */
function verifyRazorpayWebhookSignature(rawBody, signature, webhookSecret) {
  if (!rawBody || !signature || !webhookSecret) return false;
  const expected = crypto.createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
  return timingSafeEqualHex(expected, signature);
}

module.exports = {
  verifyRazorpayCredentials,
  createRazorpayPaymentLink,
  fetchRazorpayPaymentLink,
  verifyRazorpayCallbackSignature,
  verifyRazorpayWebhookSignature,
};
