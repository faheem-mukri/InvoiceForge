const pool = require("../db");
const stripe = require("../payments/stripe");
const { verifyRazorpayCredentials } = require("../payments/razorpay");
const { getPayPalAccessToken } = require("../payments/paypal");
const { verifyWiseCredentials } = require("../payments/wise");
const { encrypt, decrypt } = require("../utils/crypto");

const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:3000";

const UPDATABLE = [
  "cash_enabled",
  "bank_enabled",
  "upi_enabled",
  "stripe_enabled",
  "paypal_enabled",
  "wise_enabled",
  "razorpay_enabled",
  "cheque_enabled",
  "custom_link_enabled",
  "default_method",
  "portal_default_gateway",
  "bank_name",
  "account_holder_name",
  "account_number",
  "ifsc_swift_code",
  "branch_name",
  "account_type",
  "upi_id",
  "upi_merchant_name",
  "paypal_email",
  "paypal_link",
  "wise_account_holder",
  "wise_email",
  "wise_iban",
  "wise_routing",
  "razorpay_payment_link",
  "cheque_payable_to",
  "custom_link_label",
  "custom_link_url",
];

const URL_FIELDS = new Set(["paypal_link", "razorpay_payment_link", "custom_link_url"]);
const ONLINE_PORTAL_GATEWAYS = new Set(["ONLINE", "RAZORPAY", "PAYPAL", "PAYMENT_LINK"]);

function isSafeHttpUrl(value) {
  if (!value) return true;
  try {
    const parsed = new URL(String(value).trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function sanitizePaymentSettings(row) {
  if (!row) return row;
  const {
    razorpay_key_secret,
    razorpay_webhook_secret,
    paypal_client_secret,
    paypal_webhook_id,
    wise_api_token,
    ...safe
  } = row;
  return {
    ...safe,
    stripe_available: stripe.isStripeConfigured(),
    has_razorpay_secret: Boolean(razorpay_key_secret),
    has_razorpay_webhook_secret: Boolean(razorpay_webhook_secret),
    has_paypal_secret: Boolean(paypal_client_secret),
    has_paypal_webhook_id: Boolean(paypal_webhook_id),
    has_wise_api_token: Boolean(wise_api_token),
  };
}

function decryptGatewaySecrets(row) {
  if (!row) return {};
  return {
    razorpayKeyId: row.razorpay_key_id || null,
    razorpayKeySecret: row.razorpay_key_secret ? decrypt(row.razorpay_key_secret) : null,
    razorpayWebhookSecret: row.razorpay_webhook_secret ? decrypt(row.razorpay_webhook_secret) : null,
    paypalClientId: row.paypal_client_id || null,
    paypalClientSecret: row.paypal_client_secret ? decrypt(row.paypal_client_secret) : null,
    paypalWebhookId: row.paypal_webhook_id ? decrypt(row.paypal_webhook_id) : null,
    paypalMode: row.paypal_mode || "sandbox",
    wiseApiToken: row.wise_api_token ? decrypt(row.wise_api_token) : null,
  };
}

async function getRawPaymentSettings(userId) {
  let result = await pool.query(
    `SELECT * FROM payment_settings WHERE user_id = $1`,
    [userId]
  );

  if (result.rows.length === 0) {
    result = await pool.query(
      `INSERT INTO payment_settings (user_id)
       VALUES ($1)
       ON CONFLICT (user_id) DO UPDATE SET updated_at = now()
       RETURNING *`,
      [userId]
    );
  }

  return result.rows[0];
}

async function getPaymentSettings(userId) {
  const row = await getRawPaymentSettings(userId);
  return sanitizePaymentSettings(row);
}

async function updatePaymentSettings(userId, data) {
  await getRawPaymentSettings(userId); // ensure row exists

  const sets = [];
  const values = [userId];

  for (const field of UPDATABLE) {
    if (data[field] !== undefined) {
      let value = data[field];
      if (field.endsWith("_enabled")) value = Boolean(value);
      else if (value === "") value = null;
      if (URL_FIELDS.has(field) && value !== null && !isSafeHttpUrl(value)) {
        throw new Error("INVALID_PAYMENT_URL");
      }
      if (field === "portal_default_gateway" && value !== null && !ONLINE_PORTAL_GATEWAYS.has(value)) {
        throw new Error("INVALID_PORTAL_GATEWAY");
      }
      values.push(value);
      sets.push(`${field} = $${values.length}`);
    }
  }

  if (sets.length === 0) return getPaymentSettings(userId);

  const result = await pool.query(
    `UPDATE payment_settings
     SET ${sets.join(", ")}, updated_at = now()
     WHERE user_id = $1
     RETURNING *`,
    values
  );

  return sanitizePaymentSettings(result.rows[0]);
}

/**
 * Resolves which instant online gateways are configured for the business and
 * which one should be treated as the recommended/default online fallback.
 */
function resolveOnlineGateways(settings) {
  if (!settings) return { defaultGateway: null, gateways: [] };

  const candidates = [];

  if (
    settings.stripe_enabled &&
    settings.stripe_connection_status === "CONNECTED" &&
    settings.stripe_account_id
  ) {
    candidates.push({
      id: "ONLINE",
      provider: "STRIPE",
      label: "Stripe (Cards, Apple Pay & Wallets)",
      shortLabel: "Stripe",
      mode: "checkout",
      autoUpdates: true,
    });
  }

  const razorpayConnected =
    settings.razorpay_connection_status === "CONNECTED" && Boolean(settings.razorpay_key_id);
  if (settings.razorpay_enabled && (razorpayConnected || settings.razorpay_payment_link)) {
    candidates.push({
      id: "RAZORPAY",
      provider: "RAZORPAY",
      label: "Razorpay (UPI, Cards & Netbanking)",
      shortLabel: "Razorpay",
      mode: razorpayConnected ? "checkout" : "link",
      link: razorpayConnected ? null : settings.razorpay_payment_link,
      autoUpdates: razorpayConnected,
    });
  }

  const paypalConnected =
    settings.paypal_connection_status === "CONNECTED" && Boolean(settings.paypal_client_id);
  if (settings.paypal_enabled && (paypalConnected || settings.paypal_link)) {
    candidates.push({
      id: "PAYPAL",
      provider: "PAYPAL",
      label: "PayPal",
      shortLabel: "PayPal",
      mode: paypalConnected ? "checkout" : "link",
      link: paypalConnected ? null : settings.paypal_link,
      email: settings.paypal_email || null,
      autoUpdates: paypalConnected,
    });
  }

  if (settings.custom_link_enabled && settings.custom_link_url) {
    candidates.push({
      id: "PAYMENT_LINK",
      provider: "PAYMENT_LINK",
      label: settings.custom_link_label || "Online Payment Link",
      shortLabel: settings.custom_link_label || "Online Link",
      mode: "link",
      link: settings.custom_link_url,
      autoUpdates: false,
    });
  }

  const availableIds = new Set(candidates.map((g) => g.id));
  let defaultGateway = null;
  if (settings.portal_default_gateway && availableIds.has(settings.portal_default_gateway)) {
    defaultGateway = settings.portal_default_gateway;
  } else if (settings.default_method && availableIds.has(settings.default_method)) {
    defaultGateway = settings.default_method;
  } else if (candidates.length > 0) {
    defaultGateway = candidates[0].id;
  }

  return {
    defaultGateway,
    gateways: candidates.map((g) => ({ ...g, isDefault: g.id === defaultGateway })),
  };
}

// Build the immutable payment snapshot copied onto an invoice for a given
// method. Returns { provider, details } or null.
function buildPaymentSnapshot(settings, method) {
  if (!settings || !method) return null;

  switch (method) {
    case "BANK_TRANSFER":
      return {
        provider: "MANUAL",
        details: {
          bank_name: settings.bank_name || null,
          account_holder_name: settings.account_holder_name || null,
          account_number: settings.account_number || null,
          ifsc_swift_code: settings.ifsc_swift_code || null,
          branch_name: settings.branch_name || null,
          account_type: settings.account_type || null,
        },
      };
    case "UPI":
      return {
        provider: "MANUAL",
        details: {
          upi_id: settings.upi_id || null,
          upi_merchant_name: settings.upi_merchant_name || null,
        },
      };
    case "PAYPAL":
      return {
        provider: "PAYPAL",
        details: {
          paypal_email: settings.paypal_email || null,
          paypal_link: settings.paypal_link || null,
        },
      };
    case "WISE":
      return {
        provider: "WISE",
        details: {
          wise_account_holder: settings.wise_account_holder || null,
          wise_email: settings.wise_email || null,
          wise_iban: settings.wise_iban || null,
          wise_routing: settings.wise_routing || null,
        },
      };
    case "RAZORPAY":
      return {
        provider: "RAZORPAY",
        details: {
          razorpay_payment_link: settings.razorpay_payment_link || null,
        },
      };
    case "CHEQUE":
      return {
        provider: "MANUAL",
        details: {
          cheque_payable_to: settings.cheque_payable_to || null,
        },
      };
    case "PAYMENT_LINK":
      return {
        provider: "PAYMENT_LINK",
        details: {
          custom_link_label: settings.custom_link_label || "Pay Online",
          custom_link_url: settings.custom_link_url || null,
        },
      };
    case "ONLINE":
      return { provider: "STRIPE", details: {} };
    case "CASH":
    default:
      return { provider: "MANUAL", details: {} };
  }
}

// ── Stripe Connect ──
async function beginStripeConnect(userId) {
  const settings = await getRawPaymentSettings(userId);

  try {
    let accountId = settings.stripe_account_id;

    if (!accountId) {
      const account = await stripe.accounts.create({ type: "express" });
      accountId = account.id;
      await pool.query(
        `UPDATE payment_settings
         SET stripe_account_id = $2, stripe_connection_status = 'PENDING', updated_at = now()
         WHERE user_id = $1`,
        [userId, accountId]
      );
    }

    const link = await stripe.accountLinks.create({
      account: accountId,
      refresh_url: `${FRONTEND_URL}/settings?stripe=refresh`,
      return_url: `${FRONTEND_URL}/settings?stripe=return`,
      type: "account_onboarding",
    });

    return { url: link.url };
  } catch (err) {
    console.error("Stripe Connect onboarding failed:", err.message);
    throw new Error("STRIPE_CONNECT_UNAVAILABLE");
  }
}

async function refreshStripeStatus(userId) {
  const settings = await getRawPaymentSettings(userId);
  if (!settings.stripe_account_id) {
    return { stripe_account_id: null, stripe_connection_status: "NOT_CONNECTED" };
  }

  try {
    const account = await stripe.accounts.retrieve(settings.stripe_account_id);
    const status = account.charges_enabled ? "CONNECTED" : "PENDING";
    await pool.query(
      `UPDATE payment_settings
       SET stripe_connection_status = $2,
           stripe_enabled = CASE WHEN $2 = 'CONNECTED' THEN true ELSE stripe_enabled END,
           updated_at = now()
       WHERE user_id = $1`,
      [userId, status]
    );
    return { stripe_account_id: settings.stripe_account_id, stripe_connection_status: status };
  } catch {
    return {
      stripe_account_id: settings.stripe_account_id,
      stripe_connection_status: settings.stripe_connection_status,
    };
  }
}

async function disconnectStripe(userId) {
  const result = await pool.query(
    `UPDATE payment_settings
     SET stripe_account_id = NULL,
         stripe_connection_status = 'NOT_CONNECTED',
         stripe_enabled = false,
         updated_at = now()
     WHERE user_id = $1
     RETURNING *`,
    [userId]
  );
  return sanitizePaymentSettings(result.rows[0]);
}

// ── Razorpay Connect ──
async function connectRazorpay(userId, payload = {}) {
  const current = await getRawPaymentSettings(userId);
  const secrets = decryptGatewaySecrets(current);

  const keyId = String(payload.keyId || payload.key_id || current.razorpay_key_id || "").trim();
  const keySecret = String(payload.keySecret || payload.key_secret || secrets.razorpayKeySecret || "").trim();
  const webhookSecretRaw = payload.webhookSecret ?? payload.webhook_secret;
  const webhookSecret =
    webhookSecretRaw !== undefined
      ? String(webhookSecretRaw).trim()
      : secrets.razorpayWebhookSecret || "";
  const paymentLink =
    payload.razorpayPaymentLink !== undefined
      ? String(payload.razorpayPaymentLink || "").trim() || null
      : current.razorpay_payment_link;

  if (!keyId || !keySecret) throw new Error("RAZORPAY_CREDENTIALS_REQUIRED");
  if (!isSafeHttpUrl(paymentLink)) throw new Error("INVALID_PAYMENT_URL");

  await verifyRazorpayCredentials(keyId, keySecret);

  const result = await pool.query(
    `UPDATE payment_settings
     SET razorpay_key_id = $2,
         razorpay_key_secret = $3,
         razorpay_webhook_secret = $4,
         razorpay_payment_link = $5,
         razorpay_connection_status = 'CONNECTED',
         razorpay_enabled = true,
         updated_at = now()
     WHERE user_id = $1
     RETURNING *`,
    [
      userId,
      keyId,
      encrypt(keySecret),
      webhookSecret ? encrypt(webhookSecret) : null,
      paymentLink,
    ]
  );

  return sanitizePaymentSettings(result.rows[0]);
}

async function disconnectRazorpay(userId) {
  const result = await pool.query(
    `UPDATE payment_settings
     SET razorpay_key_id = NULL,
         razorpay_key_secret = NULL,
         razorpay_webhook_secret = NULL,
         razorpay_connection_status = 'NOT_CONNECTED',
         razorpay_enabled = false,
         updated_at = now()
     WHERE user_id = $1
     RETURNING *`,
    [userId]
  );
  return sanitizePaymentSettings(result.rows[0]);
}

// ── PayPal Connect ──
async function connectPayPal(userId, payload = {}) {
  const current = await getRawPaymentSettings(userId);
  const secrets = decryptGatewaySecrets(current);

  const mode = payload.mode === "live" ? "live" : payload.mode === "sandbox" ? "sandbox" : current.paypal_mode || "sandbox";
  const clientId = String(payload.clientId || payload.client_id || current.paypal_client_id || "").trim();
  const clientSecret = String(payload.clientSecret || payload.client_secret || secrets.paypalClientSecret || "").trim();
  const webhookIdRaw = payload.webhookId ?? payload.webhook_id;
  const webhookId =
    webhookIdRaw !== undefined ? String(webhookIdRaw).trim() : secrets.paypalWebhookId || "";
  const paypalEmail =
    payload.paypalEmail !== undefined
      ? String(payload.paypalEmail || "").trim() || null
      : current.paypal_email;
  const paypalLink =
    payload.paypalLink !== undefined
      ? String(payload.paypalLink || "").trim() || null
      : current.paypal_link;

  if (!clientId || !clientSecret) throw new Error("PAYPAL_CREDENTIALS_REQUIRED");
  if (!isSafeHttpUrl(paypalLink)) throw new Error("INVALID_PAYMENT_URL");

  await getPayPalAccessToken({ clientId, clientSecret, mode });

  const result = await pool.query(
    `UPDATE payment_settings
     SET paypal_client_id = $2,
         paypal_client_secret = $3,
         paypal_webhook_id = $4,
         paypal_mode = $5,
         paypal_email = $6,
         paypal_link = $7,
         paypal_connection_status = 'CONNECTED',
         paypal_enabled = true,
         updated_at = now()
     WHERE user_id = $1
     RETURNING *`,
    [
      userId,
      clientId,
      encrypt(clientSecret),
      webhookId ? encrypt(webhookId) : null,
      mode,
      paypalEmail,
      paypalLink,
    ]
  );

  return sanitizePaymentSettings(result.rows[0]);
}

async function disconnectPayPal(userId) {
  const result = await pool.query(
    `UPDATE payment_settings
     SET paypal_client_id = NULL,
         paypal_client_secret = NULL,
         paypal_webhook_id = NULL,
         paypal_connection_status = 'NOT_CONNECTED',
         paypal_enabled = false,
         updated_at = now()
     WHERE user_id = $1
     RETURNING *`,
    [userId]
  );
  return sanitizePaymentSettings(result.rows[0]);
}

// ── Wise Connect ──
async function connectWise(userId, payload = {}) {
  const current = await getRawPaymentSettings(userId);
  const secrets = decryptGatewaySecrets(current);

  const apiToken = String(payload.apiToken || payload.api_token || secrets.wiseApiToken || "").trim();
  if (!apiToken) throw new Error("WISE_CREDENTIALS_REQUIRED");

  const profile = await verifyWiseCredentials(apiToken);

  const result = await pool.query(
    `UPDATE payment_settings
     SET wise_api_token = $2,
         wise_profile_id = $3,
         wise_connection_status = 'CONNECTED',
         wise_enabled = true,
         wise_account_holder = COALESCE(NULLIF($4, ''), wise_account_holder),
         updated_at = now()
     WHERE user_id = $1
     RETURNING *`,
    [userId, encrypt(apiToken), profile.profileId, profile.name || ""]
  );

  return sanitizePaymentSettings(result.rows[0]);
}

async function disconnectWise(userId) {
  const result = await pool.query(
    `UPDATE payment_settings
     SET wise_api_token = NULL,
         wise_profile_id = NULL,
         wise_connection_status = 'NOT_CONNECTED',
         updated_at = now()
     WHERE user_id = $1
     RETURNING *`,
    [userId]
  );
  return sanitizePaymentSettings(result.rows[0]);
}

module.exports = {
  getRawPaymentSettings,
  getPaymentSettings,
  sanitizePaymentSettings,
  decryptGatewaySecrets,
  resolveOnlineGateways,
  updatePaymentSettings,
  buildPaymentSnapshot,
  beginStripeConnect,
  refreshStripeStatus,
  disconnectStripe,
  connectRazorpay,
  disconnectRazorpay,
  connectPayPal,
  disconnectPayPal,
  connectWise,
  disconnectWise,
};
