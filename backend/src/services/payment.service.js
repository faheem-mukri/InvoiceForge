const pool = require("../db");
const stripe = require("../payments/stripe");
const { createRazorpayPaymentLink } = require("../payments/razorpay");
const { createPayPalOrder } = require("../payments/paypal");
const {
  getRawPaymentSettings,
  decryptGatewaySecrets,
} = require("./paymentSettings.service");
const { recordAudit } = require("../utils/audit");
const { sendPaymentNotifications } = require("../utils/paymentNotifications");
const { enqueuePaymentNotifications } = require("../queues/emailQueue");

const FRONTEND_URL = (process.env.FRONTEND_URL || "http://localhost:3000").replace(/\/$/, "");

// Upsert a single pending online payment row for an invoice and store the
// provider reference (Stripe session/intent id, Razorpay link id, or PayPal order id).
async function upsertPendingPayment(userId, invoice, { provider, method, providerPaymentId }) {
  const updated = await pool.query(
    `UPDATE payments
     SET provider = $2,
         method = $3,
         amount = $4,
         currency = $5,
         status = 'PENDING',
         provider_payment_id = $6,
         updated_at = now()
     WHERE invoice_id = $1
     RETURNING id`,
    [invoice.id, provider, method, invoice.total_amount, invoice.currency, providerPaymentId]
  );

  if (updated.rowCount === 0) {
    await pool.query(
      `INSERT INTO payments (
         invoice_id, user_id, provider, method,
         amount, currency, status, provider_payment_id
       )
       VALUES ($1, $2, $3, $4, $5, $6, 'PENDING', $7)`,
      [invoice.id, userId, provider, method, invoice.total_amount, invoice.currency, providerPaymentId]
    );
  }
}

/**
 * Settle an online payment inside a transaction: mark the existing payment row
 * SUCCESS and transition the invoice from SENT/OVERDUE to PAID.
 * Idempotent: re-delivered webhooks or duplicate verification calls safely no-op
 * notifications if the invoice is already PAID.
 */
async function settleOnlinePayment(invoiceId, { provider = "STRIPE", method = "ONLINE", providerPaymentId = null } = {}) {
  const client = await pool.connect();
  let settledUserId = null;
  try {
    await client.query("BEGIN");

    const paymentResult = await client.query(
      `UPDATE payments
       SET status = 'SUCCESS',
           provider = COALESCE($2, provider),
           method = COALESCE($3, method),
           provider_payment_id = COALESCE($4, provider_payment_id),
           paid_at = COALESCE(paid_at, now()),
           updated_at = now()
       WHERE invoice_id = $1
       RETURNING id`,
      [invoiceId, provider, method, providerPaymentId]
    );

    if (paymentResult.rowCount === 0) {
      console.error("Settlement: no payment record found for invoice:", invoiceId);
      await client.query("ROLLBACK");
      return { settled: false, reason: "NO_PAYMENT_ROW" };
    }

    const invoiceResult = await client.query(
      `UPDATE invoices
       SET status = 'PAID', paid_at = now(), updated_at = now()
       WHERE id = $1 AND status IN ('SENT', 'OVERDUE')
       RETURNING id, user_id`,
      [invoiceId]
    );

    if (invoiceResult.rowCount === 0) {
      await client.query("COMMIT");
      return { settled: true, alreadyPaid: true };
    }

    settledUserId = invoiceResult.rows[0].user_id;

    await recordAudit(client, {
      userId: settledUserId,
      entityType: "PAYMENT",
      entityId: invoiceId,
      action: "PAYMENT_SUCCEEDED",
      metadata: { provider, method, providerPaymentId },
    });

    await client.query("COMMIT");
    console.log(`Settlement (${provider}): invoice ${invoiceId} marked PAID.`);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }

  if (settledUserId) {
    enqueuePaymentNotifications(
      { invoiceId, userId: settledUserId },
      () => sendPaymentNotifications(invoiceId, settledUserId)
    ).catch((e) => console.error("Payment notification failed:", e.message));
  }

  return { settled: true, alreadyPaid: false };
}

/**
 * Looks up an invoiceId by provider_payment_id (useful for refunds/failures whose
 * payloads only reference the gateway payment/intent ID instead of invoice metadata).
 */
async function resolveInvoiceIdByProviderPayment(providerPaymentId) {
  if (!providerPaymentId) return null;
  const res = await pool.query(
    `SELECT invoice_id FROM payments WHERE provider_payment_id = $1 LIMIT 1`,
    [providerPaymentId]
  );
  return res.rows[0]?.invoice_id || null;
}

/**
 * Marks a pending online payment as FAILED without altering an already-PAID invoice,
 * and records an audit event for operator visibility.
 */
async function recordFailedOnlinePayment(
  invoiceId,
  { provider = "STRIPE", method = "ONLINE", providerPaymentId = null, reason = null } = {}
) {
  if (!invoiceId) return { updated: false };
  const res = await pool.query(
    `UPDATE payments
     SET status = 'FAILED',
         provider = COALESCE($2, provider),
         method = COALESCE($3, method),
         provider_payment_id = COALESCE($4, provider_payment_id),
         updated_at = now()
     WHERE invoice_id = $1 AND status = 'PENDING'
     RETURNING user_id`,
    [invoiceId, provider, method, providerPaymentId]
  );

  let userId = res.rows[0]?.user_id || null;
  if (!userId) {
    const inv = await pool.query(`SELECT user_id FROM invoices WHERE id = $1`, [invoiceId]);
    userId = inv.rows[0]?.user_id || null;
  }

  if (userId) {
    await recordAudit(pool, {
      userId,
      entityType: "PAYMENT",
      entityId: invoiceId,
      action: "PAYMENT_FAILED",
      metadata: { provider, method, providerPaymentId, reason },
    }).catch(() => {});
  }

  return { updated: res.rowCount > 0 };
}

/**
 * Records a gateway refund event in the audit log so owners and /ops retain an
 * accurate trail even when refunds are initiated from Stripe/Razorpay/PayPal dashboards.
 */
async function recordRefundedOnlinePayment(
  invoiceId,
  { provider = "STRIPE", providerPaymentId = null, refundId = null, amountRefunded = null } = {}
) {
  if (!invoiceId) return { recorded: false };
  const inv = await pool.query(`SELECT user_id FROM invoices WHERE id = $1`, [invoiceId]);
  const userId = inv.rows[0]?.user_id || null;
  if (!userId) return { recorded: false };

  await recordAudit(pool, {
    userId,
    entityType: "PAYMENT",
    entityId: invoiceId,
    action: "PAYMENT_REFUNDED",
    metadata: { provider, providerPaymentId, refundId, amountRefunded },
  }).catch(() => {});

  return { recorded: true };
}

async function loadSentInvoice(userId, invoiceId) {
  const invoiceResult = await pool.query(
    `SELECT * FROM invoices WHERE id = $1 AND user_id = $2`,
    [invoiceId, userId]
  );

  if (invoiceResult.rows.length === 0) {
    throw new Error("INVOICE_NOT_FOUND");
  }

  const invoice = invoiceResult.rows[0];
  if (invoice.status !== "SENT" && invoice.status !== "OVERDUE") {
    throw new Error("INVALID_INVOICE_STATE");
  }

  return invoice;
}

/**
 * Stripe Checkout Session flow (authenticated / dashboard preview).
 */
async function createCheckoutSession(userId, invoiceId, idempotencyKey = null) {
  const invoice = await loadSentInvoice(userId, invoiceId);

  const session = await stripe.checkout.sessions.create(
    {
      mode: "payment",
      line_items: [
        {
          price_data: {
            currency: invoice.currency.toLowerCase(),
            product_data: { name: `Invoice ${invoice.invoice_number}` },
            unit_amount: invoice.total_amount,
          },
          quantity: 1,
        },
      ],
      metadata: { invoiceId: invoice.id, userId },
      payment_intent_data: { metadata: { invoiceId: invoice.id, userId } },
      success_url: `${FRONTEND_URL}/invoices/${invoice.id}?paid=1`,
      cancel_url: `${FRONTEND_URL}/invoices/${invoice.id}?canceled=1`,
    },
    idempotencyKey ? { idempotencyKey } : undefined
  );

  await upsertPendingPayment(userId, invoice, {
    provider: "STRIPE",
    method: "ONLINE",
    providerPaymentId: session.id,
  });

  return { url: session.url, sessionId: session.id };
}

/**
 * Direct PaymentIntent flow (for clients using Stripe Elements).
 */
async function createStripePayment(userId, invoiceId, idempotencyKey = null) {
  const invoice = await loadSentInvoice(userId, invoiceId);

  const paymentIntent = await stripe.paymentIntents.create(
    {
      amount: invoice.total_amount,
      currency: invoice.currency.toLowerCase(),
      metadata: {
        invoiceId: invoice.id,
        userId,
      },
    },
    idempotencyKey ? { idempotencyKey } : undefined
  );

  await upsertPendingPayment(userId, invoice, {
    provider: "STRIPE",
    method: "ONLINE",
    providerPaymentId: paymentIntent.id,
  });

  return { clientSecret: paymentIntent.client_secret };
}

/**
 * Owner-initiated Razorpay payment link generation for a SENT/OVERDUE invoice.
 * Creates a dynamic link when API keys are connected or returns the configured
 * static Razorpay.me link when present.
 */
async function createRazorpayCheckout(userId, invoiceId) {
  const invoice = await loadSentInvoice(userId, invoiceId);
  const settings = await getRawPaymentSettings(userId);
  const secrets = decryptGatewaySecrets(settings);

  const connected =
    settings?.razorpay_connection_status === "CONNECTED" &&
    secrets.razorpayKeyId &&
    secrets.razorpayKeySecret;

  if (connected) {
    const callbackUrl = `${FRONTEND_URL}/invoices/${invoice.id}?paid=1&provider=razorpay`;
    const link = await createRazorpayPaymentLink({
      keyId: secrets.razorpayKeyId,
      keySecret: secrets.razorpayKeySecret,
      invoice,
      callbackUrl,
    });

    await upsertPendingPayment(userId, invoice, {
      provider: "RAZORPAY",
      method: "RAZORPAY",
      providerPaymentId: link.id,
    });

    return { url: link.url, paymentLinkId: link.id, autoUpdates: true };
  }

  if (settings?.razorpay_enabled && settings?.razorpay_payment_link) {
    return { url: settings.razorpay_payment_link, autoUpdates: false };
  }

  throw new Error("RAZORPAY_NOT_CONNECTED");
}

/**
 * Owner-initiated PayPal Checkout order creation for a SENT/OVERDUE invoice.
 */
async function createPayPalCheckout(userId, invoiceId) {
  const invoice = await loadSentInvoice(userId, invoiceId);
  const settings = await getRawPaymentSettings(userId);
  const secrets = decryptGatewaySecrets(settings);

  const connected =
    settings?.paypal_connection_status === "CONNECTED" &&
    secrets.paypalClientId &&
    secrets.paypalClientSecret;

  if (connected) {
    const order = await createPayPalOrder({
      clientId: secrets.paypalClientId,
      clientSecret: secrets.paypalClientSecret,
      mode: secrets.paypalMode,
      invoice,
      returnUrl: `${FRONTEND_URL}/invoices/${invoice.id}?paid=1&provider=paypal`,
      cancelUrl: `${FRONTEND_URL}/invoices/${invoice.id}?canceled=1`,
    });

    await upsertPendingPayment(userId, invoice, {
      provider: "PAYPAL",
      method: "PAYPAL",
      providerPaymentId: order.orderId,
    });

    return { url: order.approveUrl, orderId: order.orderId, autoUpdates: true };
  }

  if (settings?.paypal_enabled && settings?.paypal_link) {
    return { url: settings.paypal_link, autoUpdates: false };
  }

  throw new Error("PAYPAL_NOT_CONNECTED");
}

module.exports = {
  createCheckoutSession,
  createStripePayment,
  createRazorpayCheckout,
  createPayPalCheckout,
  settleOnlinePayment,
  resolveInvoiceIdByProviderPayment,
  recordFailedOnlinePayment,
  recordRefundedOnlinePayment,
};
