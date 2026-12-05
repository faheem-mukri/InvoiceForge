const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const compression = require("compression");
const cookieParser = require("cookie-parser");
const pool = require("./db");
const logger = require("./utils/logger");
const requestContext = require("./middleware/requestContext");
const { registerRedisStore } = require("./middleware/rateLimit");
const {
  isRedisConfigured,
  getRedisClient,
  checkRedisReadiness,
  closeRedis,
} = require("./services/redis");
const { closeEmailQueues } = require("./queues/emailQueue");
const authRoutes = require("./routes/auth.routes");
const userRoutes = require("./routes/user.routes");
const businessRoutes = require("./routes/business.routes");
const paymentSettingsRoutes = require("./routes/paymentSettings.routes");
const clientRoutes = require("./routes/client.routes");
const productRoutes = require("./routes/product.routes");
const invoiceRoutes = require("./routes/invoice.routes");
const recurringRoutes = require("./routes/recurring.routes");
const paymentRoutes = require("./routes/payment.routes");
const dashboardRoutes = require("./routes/dashboard.routes");
const analyticsRoutes = require("./routes/analytics.routes");
const opsRoutes = require("./routes/ops.routes");
const webhookRoutes = require("./routes/webhook.routes");
const guestRoutes = require("./routes/guest.routes");
const publicRoutes = require("./routes/public.routes");

const app = express();

// Disable Express X-Powered-By header.
app.disable("x-powered-by");

// Behind a hosting proxy (Render/Railway/Fly/etc.) so req.ip and Secure cookies
// work correctly.
if (process.env.NODE_ENV === "production" || process.env.TRUST_PROXY === "true") {
  app.set("trust proxy", 1);
}

app.use(requestContext);

// Security headers.
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: false,
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  })
);

// Explicit allowlist of browser origins for credentialed CORS.
const allowedOrigins = (process.env.FRONTEND_URL || "http://localhost:3000")
  .split(",")
  .map((o) => o.trim().replace(/\/$/, ""))
  .filter(Boolean);

let customOriginRegex = null;
if (process.env.CORS_ORIGIN_REGEX) {
  try {
    customOriginRegex = new RegExp(process.env.CORS_ORIGIN_REGEX, "i");
  } catch (err) {
    logger.warn("Invalid CORS_ORIGIN_REGEX ignored", { err: err.message });
  }
}

function isAllowedOrigin(origin) {
  if (!origin) return true;
  const normalized = origin.replace(/\/$/, "");
  if (allowedOrigins.includes(normalized)) return true;
  if (customOriginRegex && customOriginRegex.test(normalized)) return true;
  return false;
}

app.use(
  cors({
    origin(origin, callback) {
      if (isAllowedOrigin(origin)) return callback(null, true);
      const err = new Error("Origin not allowed by CORS");
      err.status = 403;
      err.code = "CORS_FORBIDDEN";
      return callback(err);
    },
    credentials: true,
  })
);

app.use(cookieParser());

app.use(
  compression({
    filter(req, res) {
      const ct = String(res.getHeader("Content-Type") || "");
      if (ct.includes("application/pdf") || ct.includes("spreadsheetml")) return false;
      return compression.filter(req, res);
    },
  })
);

// Webhooks receive raw request bodies for HMAC/Stripe signature verification,
// mounted before express.json() consumes the body.
app.use("/webhooks", webhookRoutes);

app.use(express.json({ limit: "2mb" }));

app.use((_req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  next();
});

// Lightweight process liveness check (no external dependency check).
app.get("/health", (_req, res) => {
  return res.json({ status: "OK" });
});

// Dependency readiness check (database + optional Redis) without leaking host/URI details.
let readinessRedisCheck = null;
app.setReadinessRedisCheck = (fn) => {
  readinessRedisCheck = fn;
};

if (isRedisConfigured()) {
  registerRedisStore(getRedisClient);
  app.setReadinessRedisCheck(checkRedisReadiness);
}

app.closeBackgroundConnections = async () => {
  await closeEmailQueues();
  await closeRedis();
};

app.get("/ready", async (_req, res) => {
  const checks = { database: "unknown" };
  let healthy = true;

  try {
    await pool.query("SELECT 1");
    checks.database = "ok";
  } catch (err) {
    healthy = false;
    checks.database = "error";
    logger.error("Readiness database check failed", { err });
  }

  if (readinessRedisCheck) {
    try {
      const rStatus = await readinessRedisCheck();
      checks.redis = rStatus;
      if (rStatus === "error") healthy = false;
    } catch {
      checks.redis = "error";
      healthy = false;
    }
  }

  return res.status(healthy ? 200 : 503).json({
    status: healthy ? "READY" : "NOT_READY",
    checks,
  });
});

// Health & readiness probes (/health = process alive; /ready = DB + optional Redis)
// Route mounting — all /invoices, /clients, /products, /payments, /analytics,
// and /settings routes require customer auth; /ops uses isolated ops admin auth;
// /webhooks use raw-body HMAC/Stripe signatures before express.json() parses JSON.
app.use("/auth", authRoutes);
app.use("/users", userRoutes);
app.use("/business", businessRoutes);
app.use("/payment-settings", paymentSettingsRoutes);
app.use("/clients", clientRoutes);
app.use("/products", productRoutes);
app.use("/invoices", invoiceRoutes);
app.use("/recurring", recurringRoutes);
app.use("/payments", paymentRoutes);
app.use("/dashboard", dashboardRoutes);
app.use("/analytics", analyticsRoutes);
app.use("/ops", opsRoutes);
app.use("/guest", guestRoutes);
app.use("/public", publicRoutes);

app.use((_req, res) => {
  return res.status(404).json({
    success: false,
    error: { code: "NOT_FOUND", message: "Route not found." },
  });
});

// Central error handler: never expose stack traces or raw internal errors.
app.use((err, req, res, _next) => {
  if (err.code === "CORS_FORBIDDEN" || err.status === 403) {
    return res.status(403).json({
      success: false,
      error: { code: "CORS_FORBIDDEN", message: "Cross-origin request blocked." },
    });
  }
  if (err.type === "entity.too.large") {
    return res.status(413).json({
      success: false,
      error: { code: "PAYLOAD_TOO_LARGE", message: "Request payload exceeds limit." },
    });
  }
  if (err.type === "entity.parse.failed" || err instanceof SyntaxError) {
    return res.status(400).json({
      success: false,
      error: { code: "INVALID_JSON", message: "Malformed JSON request body." },
    });
  }

  logger.error("Unhandled Express error", {
    requestId: req.requestId,
    method: req.method,
    path: req.path,
    err,
  });

  return res.status(err.status || 500).json({
    success: false,
    error: { code: "SERVER_ERROR", message: "An unexpected server error occurred." },
  });
});

module.exports = app;
