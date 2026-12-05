const rateLimit = require("express-rate-limit");
const sharedRateLimit = require("./rateLimit");

// Throttles sensitive auth endpoints (login, register, password reset, 2FA, refresh)
// to slow down brute-force and credential-stuffing attempts.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: () => Number(process.env.AUTH_RATE_LIMIT_MAX) || 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: "RATE_LIMITED", message: "Too many attempts. Please try again later." },
  },
  skip: () => process.env.DISABLE_RATE_LIMIT === "true",
});

// Protects outbound email routes (/send, /resend, /remind) against inbox/quota abuse.
const emailLimiter = sharedRateLimit({
  prefix: "rl:email",
  windowMs: 15 * 60 * 1000,
  max: () => Number(process.env.EMAIL_RATE_LIMIT_MAX) || 30,
  keyGenerator: (req) => req.user?.id || req.ip,
});

// Protects invoice creation bursts.
const invoiceCreateLimiter = sharedRateLimit({
  prefix: "rl:inv-create",
  windowMs: 60 * 1000,
  max: () => Number(process.env.INVOICE_CREATE_RATE_LIMIT_MAX) || 30,
  keyGenerator: (req) => req.user?.id || req.ip,
});

// Protects unauthenticated public invoice portal lookups.
const publicReadLimiter = sharedRateLimit({
  prefix: "rl:pub-read",
  windowMs: 60 * 1000,
  max: () => Number(process.env.PUBLIC_READ_RATE_LIMIT_MAX) || 60,
});

// Protects public/authenticated gateway checkout creation from API spamming.
const paymentCheckoutLimiter = sharedRateLimit({
  prefix: "rl:pay-checkout",
  windowMs: 5 * 60 * 1000,
  max: () => Number(process.env.PAYMENT_CHECKOUT_RATE_LIMIT_MAX) || 25,
  keyGenerator: (req) => req.user?.id || req.ip,
});

module.exports = {
  authLimiter,
  emailLimiter,
  invoiceCreateLimiter,
  publicReadLimiter,
  paymentCheckoutLimiter,
};
