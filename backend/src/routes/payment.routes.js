const express = require("express");
const requireAuth = require("../middleware/requireAuth");
const { paymentCheckoutLimiter } = require("../middleware/authRateLimit");
const {
  createPayment,
  createCheckout,
  createRazorpaySession,
  createPayPalSession,
  listPayments,
} = require("../controllers/payment.controller");

const router = express.Router();

// Payment history
router.get("/", requireAuth, listPayments);

// Owner-initiated online gateway checkout sessions (redirect/link flows)
router.post("/stripe/checkout", requireAuth, paymentCheckoutLimiter, createCheckout);
router.post("/razorpay/checkout", requireAuth, paymentCheckoutLimiter, createRazorpaySession);
router.post("/paypal/checkout", requireAuth, paymentCheckoutLimiter, createPayPalSession);

// PaymentIntent flow (Stripe Elements)
router.post("/:invoiceId/pay", requireAuth, paymentCheckoutLimiter, createPayment);

module.exports = router;
