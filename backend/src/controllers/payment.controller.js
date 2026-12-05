const {
  createStripePayment,
  createCheckoutSession,
  createRazorpayCheckout,
  createPayPalCheckout,
} = require("../services/payment.service");

function handlePaymentError(res, err) {
  if (err.message === "INVOICE_NOT_FOUND") {
    return res.status(404).json({
      success: false,
      error: { code: "INVOICE_NOT_FOUND", message: "Invoice not found." },
    });
  }

  if (err.message === "INVALID_INVOICE_STATE") {
    return res.status(400).json({
      success: false,
      error: {
        code: "INVALID_STATE",
        message: "Only SENT or OVERDUE invoices can be paid online.",
      },
    });
  }

  if (err.message === "RAZORPAY_NOT_CONNECTED" || err.message === "PAYPAL_NOT_CONNECTED") {
    return res.status(400).json({
      success: false,
      error: {
        code: err.message,
        message: "Gateway credentials or payment link must be configured in Payment Settings first.",
      },
    });
  }

  if (err.message === "STRIPE_NOT_CONFIGURED") {
    return res.status(503).json({
      success: false,
      error: {
        code: "STRIPE_NOT_CONFIGURED",
        message: "Stripe checkout is not enabled on this server yet. Connect PayPal or Wise, or use UPI payments instead.",
      },
    });
  }

  console.error(err);
  return res.status(500).json({
    success: false,
    error: { code: "PAYMENT_ERROR", message: "Could not start payment." },
  });
}

// PaymentIntent flow — returns a client secret for Stripe Elements.
async function createPayment(req, res) {
  try {
    const { invoiceId } = req.params;
    const idempotencyKey = req.headers["idempotency-key"] || null;
    const result = await createStripePayment(req.user.id, invoiceId, idempotencyKey);
    return res.json({ success: true, data: result });
  } catch (err) {
    return handlePaymentError(res, err);
  }
}

// Checkout Session flow — returns a hosted Stripe Checkout URL.
async function createCheckout(req, res) {
  try {
    const { invoiceId } = req.body;
    const idempotencyKey = req.headers["idempotency-key"] || null;

    if (!invoiceId) {
      return res.status(400).json({
        success: false,
        error: { code: "MISSING_FIELD", message: "invoiceId is required" },
      });
    }

    const result = await createCheckoutSession(req.user.id, invoiceId, idempotencyKey);
    return res.json({ success: true, data: result });
  } catch (err) {
    return handlePaymentError(res, err);
  }
}

// Payment history for the authenticated user.
async function listPayments(req, res) {
  try {
    const pool = require("../db");
    const hasPage = req.query.page !== undefined;
    if (hasPage) {
      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
      const offset = (page - 1) * limit;
      const [result, countResult] = await Promise.all([
        pool.query(
          `SELECT p.id, p.invoice_id, p.provider, p.method, p.amount, p.currency,
                  p.status, p.paid_at, p.created_at, i.invoice_number, i.client_name
           FROM payments p
           JOIN invoices i ON i.id = p.invoice_id
           WHERE p.user_id = $1
           ORDER BY p.created_at DESC
           LIMIT $2 OFFSET $3`,
          [req.user.id, limit, offset]
        ),
        pool.query(`SELECT COUNT(*) FROM payments WHERE user_id = $1`, [req.user.id]),
      ]);
      const total = parseInt(countResult.rows[0].count, 10);
      return res.json({
        success: true,
        data: {
          payments: result.rows,
          pagination: {
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
            hasNextPage: page * limit < total,
            hasPrevPage: page > 1,
          },
        },
      });
    }

    const result = await pool.query(
      `SELECT p.id, p.invoice_id, p.provider, p.method, p.amount, p.currency,
              p.status, p.paid_at, p.created_at, i.invoice_number, i.client_name
       FROM payments p
       JOIN invoices i ON i.id = p.invoice_id
       WHERE p.user_id = $1
       ORDER BY p.created_at DESC
       LIMIT 100`,
      [req.user.id]
    );
    return res.json({ success: true, data: { payments: result.rows } });
  } catch (err) {
    if (err.message === "STRIPE_NOT_CONFIGURED") {
    return res.status(503).json({
      success: false,
      error: {
        code: "STRIPE_NOT_CONFIGURED",
        message: "Stripe checkout is not enabled on this server yet. Connect PayPal or Wise, or use UPI payments instead.",
      },
    });
  }

  console.error(err);
    return res.status(500).json({
      success: false,
      error: { code: "SERVER_ERROR", message: "Could not load payments." },
    });
  }
}

async function createRazorpaySession(req, res) {
  try {
    const { invoiceId } = req.body || {};
    if (!invoiceId) {
      return res.status(400).json({
        success: false,
        error: { code: "MISSING_FIELD", message: "invoiceId is required" },
      });
    }
    const result = await createRazorpayCheckout(req.user.id, invoiceId);
    return res.json({ success: true, data: result });
  } catch (err) {
    return handlePaymentError(res, err);
  }
}

async function createPayPalSession(req, res) {
  try {
    const { invoiceId } = req.body || {};
    if (!invoiceId) {
      return res.status(400).json({
        success: false,
        error: { code: "MISSING_FIELD", message: "invoiceId is required" },
      });
    }
    const result = await createPayPalCheckout(req.user.id, invoiceId);
    return res.json({ success: true, data: result });
  } catch (err) {
    return handlePaymentError(res, err);
  }
}

module.exports = {
  createPayment,
  createCheckout,
  createRazorpaySession,
  createPayPalSession,
  listPayments,
};
