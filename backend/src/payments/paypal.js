function paypalBaseUrl(mode) {
  return mode === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
}

/**
 * Obtains a short-lived PayPal OAuth2 access token and validates client credentials.
 */
async function getPayPalAccessToken({ clientId, clientSecret, mode = "sandbox" }) {
  if (!clientId || !clientSecret) throw new Error("PAYPAL_CREDENTIALS_REQUIRED");

  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  let res;
  try {
    res = await fetch(`${paypalBaseUrl(mode)}/v1/oauth2/token`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${basic}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: "grant_type=client_credentials",
      signal: AbortSignal.timeout(12000),
    });
  } catch (err) {
    console.error("PayPal token request failed:", err.message);
    throw new Error("PAYPAL_UNREACHABLE");
  }

  if (res.status === 401 || res.status === 403) {
    throw new Error("PAYPAL_INVALID_CREDENTIALS");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error(`PAYPAL_AUTH_FAILED: ${data.error_description || res.status}`);
  }
  return data.access_token;
}

/**
 * Creates a PayPal Checkout order for an invoice and returns the approval URL.
 */
async function createPayPalOrder({ clientId, clientSecret, mode = "sandbox", invoice, returnUrl, cancelUrl }) {
  const accessToken = await getPayPalAccessToken({ clientId, clientSecret, mode });
  const value = ((invoice.total_amount || 0) / 100).toFixed(2);
  const currencyCode = String(invoice.currency || "USD").toUpperCase();

  let res;
  try {
    res = await fetch(`${paypalBaseUrl(mode)}/v2/checkout/orders`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        intent: "CAPTURE",
        purchase_units: [
          {
            reference_id: invoice.id,
            custom_id: invoice.id,
            invoice_id: `${invoice.invoice_number}-${invoice.id.slice(0, 6)}`,
            description: `Invoice ${invoice.invoice_number}`,
            amount: {
              currency_code: currencyCode,
              value,
            },
          },
        ],
        application_context: {
          shipping_preference: "NO_SHIPPING",
          user_action: "PAY_NOW",
          return_url: returnUrl,
          cancel_url: cancelUrl,
        },
      }),
      signal: AbortSignal.timeout(15000),
    });
  } catch (err) {
    console.error("PayPal order creation failed:", err.message);
    throw new Error("PAYPAL_UNREACHABLE");
  }

  const data = await res.json().catch(() => ({}));
  const approveLink = Array.isArray(data.links)
    ? data.links.find((l) => l.rel === "approve" || l.rel === "payer-action")
    : null;

  if (!res.ok || !data.id || !approveLink?.href) {
    throw new Error(`PAYPAL_ORDER_FAILED: ${data.message || res.status}`);
  }

  return {
    orderId: data.id,
    approveUrl: approveLink.href,
  };
}

/**
 * Captures (or reads if already captured) a PayPal order and verifies completion.
 */
async function capturePayPalOrder({ clientId, clientSecret, mode = "sandbox", orderId }) {
  const accessToken = await getPayPalAccessToken({ clientId, clientSecret, mode });
  const base = paypalBaseUrl(mode);

  const captureRes = await fetch(`${base}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(15000),
  });

  let data = await captureRes.json().catch(() => ({}));
  if (!captureRes.ok) {
    // If the order was already captured (e.g. page refresh or webhook beat return URL), fetch its state.
    const getRes = await fetch(`${base}/v2/checkout/orders/${encodeURIComponent(orderId)}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(12000),
    });
    if (!getRes.ok) {
      throw new Error(`PAYPAL_CAPTURE_FAILED: ${data.message || captureRes.status}`);
    }
    data = await getRes.json().catch(() => ({}));
  }

  const unit = data.purchase_units?.[0] || {};
  const capture = unit.payments?.captures?.[0] || {};
  return {
    orderId: data.id,
    status: data.status,
    customId: unit.custom_id || unit.reference_id || null,
    captureId: capture.id || null,
    captureStatus: capture.status || null,
  };
}

/**
 * Verifies an incoming PayPal webhook event via PayPal's verification API.
 */
async function verifyPayPalWebhookSignature({
  clientId,
  clientSecret,
  mode = "sandbox",
  webhookId,
  headers,
  event,
}) {
  if (!webhookId) return false;
  const accessToken = await getPayPalAccessToken({ clientId, clientSecret, mode });
  const res = await fetch(`${paypalBaseUrl(mode)}/v1/notifications/verify-webhook-signature`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      auth_algo: headers["paypal-auth-algo"],
      cert_url: headers["paypal-cert-url"],
      transmission_id: headers["paypal-transmission-id"],
      transmission_sig: headers["paypal-transmission-sig"],
      transmission_time: headers["paypal-transmission-time"],
      webhook_id: webhookId,
      webhook_event: event,
    }),
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) return false;
  const data = await res.json().catch(() => ({}));
  return data.verification_status === "SUCCESS";
}

module.exports = {
  getPayPalAccessToken,
  createPayPalOrder,
  capturePayPalOrder,
  verifyPayPalWebhookSignature,
};
