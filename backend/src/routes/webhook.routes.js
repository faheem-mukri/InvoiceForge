const express = require("express");
const stripe = require("../payments/stripe");
const pool = require("../db");
const logger = require("../utils/logger");
const { verifyRazorpayWebhookSignature } = require("../payments/razorpay");
const paypal = require("../payments/paypal");
const paymentSettingsService = require("../services/paymentSettings.service");
const paymentService = require("../services/payment.service");

const router = express.Router();

async function settleInvoicePayment(invoiceId, providerPaymentId) {
  return paymentService.settleOnlinePayment(invoiceId, {
    provider: "STRIPE",
    method: "ONLINE",
    providerPaymentId,
  });
}

router.post(
  "/stripe",
  express.raw({ type: "application/json" }),
  async (req, res) => {
    const sig = req.headers["stripe-signature"];

    // Step 1 — Verify the webhook signature
    let event;
    try {
      event = stripe.webhooks.constructEvent(
        req.body,
        sig,
        process.env.STRIPE_WEBHOOK_SECRET
      );
    } catch (err) {
      logger.warn("Stripe webhook signature verification failed", { message: err.message });
      return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    try {
      // Step 2 — Handle relevant events (including connected accounts)
      if (event.type === "checkout.session.completed") {
        const session = event.data.object;
        const invoiceId = session.metadata?.invoiceId;
        const providerPaymentId =
          typeof session.payment_intent === "string"
            ? session.payment_intent
            : session.payment_intent?.id || session.id;

        if (!invoiceId) {
          logger.warn("Stripe webhook checkout.session.completed missing invoiceId");
          return res.json({ received: true });
        }

        await settleInvoicePayment(invoiceId, providerPaymentId);
      } else if (event.type === "payment_intent.succeeded") {
        const intent = event.data.object;
        const invoiceId = intent.metadata?.invoiceId;

        if (!invoiceId) {
          logger.warn("Stripe webhook payment_intent.succeeded missing invoiceId");
          return res.json({ received: true });
        }

        await settleInvoicePayment(invoiceId, intent.id);
      } else if (event.type === "payment_intent.payment_failed") {
        const intent = event.data.object;
        const invoiceId =
          intent.metadata?.invoiceId || (await paymentService.resolveInvoiceIdByProviderPayment(intent.id));
        if (invoiceId) {
          await paymentService.recordFailedOnlinePayment(invoiceId, {
            provider: "STRIPE",
            method: "ONLINE",
            providerPaymentId: intent.id,
            reason: intent.last_payment_error?.message || "Payment failed",
          });
        }
      } else if (event.type === "charge.refunded") {
        const charge = event.data.object;
        const paymentIntentId =
          typeof charge.payment_intent === "string"
            ? charge.payment_intent
            : charge.payment_intent?.id || null;
        const invoiceId =
          charge.metadata?.invoiceId || (await paymentService.resolveInvoiceIdByProviderPayment(paymentIntentId));
        if (invoiceId) {
          await paymentService.recordRefundedOnlinePayment(invoiceId, {
            provider: "STRIPE",
            providerPaymentId: paymentIntentId,
            refundId: charge.id,
            amountRefunded: charge.amount_refunded ?? null,
          });
        }
      } else if (event.type === "account.updated") {
        const acct = event.data.object;
        if (acct?.id) {
          const nextStatus = acct.charges_enabled && acct.details_submitted ? "CONNECTED" : "PENDING";
          await pool.query(
            `UPDATE payment_settings
             SET stripe_connection_status = $2, updated_at = now()
             WHERE stripe_account_id = $1`,
            [acct.id, nextStatus]
          );
        }
      }
    } catch (err) {
      logger.error("Stripe webhook processing failed", { err });
      // Return 500 so Stripe retries the webhook
      return res.status(500).json({ error: "Internal server error" });
    }

    return res.json({ received: true });
  }
);

router.post(
  "/razorpay",
  express.raw({ type: "application/json" }),
  async (req, res) => {
    const sig = req.headers["x-razorpay-signature"];
    if (!sig) return res.status(400).send("Missing Razorpay signature");

    let event;
    try {
      event = JSON.parse(Buffer.isBuffer(req.body) ? req.body.toString("utf8") : String(req.body || ""));
    } catch {
      return res.status(400).send("Invalid JSON payload");
    }

    const linkEntity = event?.payload?.payment_link?.entity;
    const paymentEntity = event?.payload?.payment?.entity;
    const orderEntity = event?.payload?.order?.entity;
    const refundEntity = event?.payload?.refund?.entity;

    let invoiceId =
      linkEntity?.notes?.invoiceId ||
      paymentEntity?.notes?.invoiceId ||
      orderEntity?.notes?.invoiceId ||
      refundEntity?.notes?.invoiceId ||
      null;

    if (!invoiceId && refundEntity?.payment_id) {
      invoiceId = await paymentService.resolveInvoiceIdByProviderPayment(refundEntity.payment_id);
    }

    if (!invoiceId) {
      return res.json({ received: true });
    }

    const invRes = await pool.query(`SELECT user_id FROM invoices WHERE id = $1`, [invoiceId]);
    if (invRes.rows.length === 0) {
      return res.json({ received: true });
    }

    const settings = await paymentSettingsService.getRawPaymentSettings(invRes.rows[0].user_id);
    const secrets = paymentSettingsService.decryptGatewaySecrets(settings);
    const webhookSecret = secrets.razorpayWebhookSecret || process.env.RAZORPAY_WEBHOOK_SECRET;

    if (!verifyRazorpayWebhookSignature(req.body, sig, webhookSecret)) {
      return res.status(400).send("Invalid Razorpay webhook signature");
    }

    try {
      if (["payment_link.paid", "payment.captured", "order.paid"].includes(event.event)) {
        const providerPaymentId = paymentEntity?.id || linkEntity?.id || orderEntity?.id || null;
        await paymentService.settleOnlinePayment(invoiceId, {
          provider: "RAZORPAY",
          method: "RAZORPAY",
          providerPaymentId,
        });
      } else if (event.event === "payment.failed") {
        await paymentService.recordFailedOnlinePayment(invoiceId, {
          provider: "RAZORPAY",
          method: "RAZORPAY",
          providerPaymentId: paymentEntity?.id || orderEntity?.id || null,
          reason: paymentEntity?.error_description || paymentEntity?.error_reason || "Payment failed",
        });
      } else if (event.event === "refund.processed") {
        await paymentService.recordRefundedOnlinePayment(invoiceId, {
          provider: "RAZORPAY",
          providerPaymentId: refundEntity?.payment_id || null,
          refundId: refundEntity?.id || null,
          amountRefunded: refundEntity?.amount ?? null,
        });
      }
    } catch (err) {
      logger.error("Razorpay webhook processing failed", { err });
      return res.status(500).json({ error: "Internal server error" });
    }

    return res.json({ received: true });
  }
);

router.post(
  "/paypal",
  express.json({ limit: "1mb" }),
  async (req, res) => {
    const event = req.body;
    if (!event || !event.event_type) {
      return res.status(400).send("Invalid PayPal event");
    }

    const resource = event.resource || {};
    const orderId = resource.supplementary_data?.related_ids?.order_id || null;
    let invoiceId = resource.custom_id || null;

    if (!invoiceId && orderId) {
      invoiceId = await paymentService.resolveInvoiceIdByProviderPayment(orderId);
    }

    if (!invoiceId) {
      return res.json({ received: true });
    }

    const invRes = await pool.query(`SELECT user_id FROM invoices WHERE id = $1`, [invoiceId]);
    if (invRes.rows.length === 0) {
      return res.json({ received: true });
    }

    const settings = await paymentSettingsService.getRawPaymentSettings(invRes.rows[0].user_id);
    const secrets = paymentSettingsService.decryptGatewaySecrets(settings);

    const verified = await paypal.verifyPayPalWebhookSignature({
      clientId: secrets.paypalClientId,
      clientSecret: secrets.paypalClientSecret,
      mode: secrets.paypalMode,
      webhookId: secrets.paypalWebhookId || process.env.PAYPAL_WEBHOOK_ID,
      headers: req.headers,
      event,
    }).catch(() => false);

    if (!verified) {
      return res.status(400).send("Invalid PayPal webhook signature");
    }

    try {
      if (event.event_type === "PAYMENT.CAPTURE.COMPLETED") {
        await paymentService.settleOnlinePayment(invoiceId, {
          provider: "PAYPAL",
          method: "PAYPAL",
          providerPaymentId: resource.id || orderId,
        });
      } else if (["PAYMENT.CAPTURE.DENIED", "PAYMENT.CAPTURE.DECLINED"].includes(event.event_type)) {
        await paymentService.recordFailedOnlinePayment(invoiceId, {
          provider: "PAYPAL",
          method: "PAYPAL",
          providerPaymentId: resource.id || orderId,
          reason: resource.status_details?.reason || event.event_type,
        });
      } else if (event.event_type === "PAYMENT.CAPTURE.REFUNDED") {
        await paymentService.recordRefundedOnlinePayment(invoiceId, {
          provider: "PAYPAL",
          providerPaymentId: orderId || resource.id || null,
          refundId: resource.id || null,
          amountRefunded: resource.amount?.value || null,
        });
      }
    } catch (err) {
      logger.error("PayPal webhook processing failed", { err });
      return res.status(500).json({ error: "Internal server error" });
    }

    return res.json({ received: true });
  }
);

module.exports = router;
