const logger = require("./logger");

const REQUIRED_PROD_VARS = [
  "DATABASE_URL",
  "JWT_ACCESS_SECRET",
  "JWT_REFRESH_SECRET",
  "ENCRYPTION_KEY",
];

function validateEnv() {
  const isProd = process.env.NODE_ENV === "production";
  const missing = REQUIRED_PROD_VARS.filter((name) => !process.env[name]);

  if (isProd && missing.length > 0) {
    throw new Error(`Missing required production environment variables: ${missing.join(", ")}`);
  }

  if (isProd && process.env.ENCRYPTION_KEY === "invoiceforge-dev-key") {
    throw new Error("ENCRYPTION_KEY must not use the development fallback in production.");
  }

  if (isProd && process.env.JWT_ACCESS_SECRET === process.env.JWT_REFRESH_SECRET) {
    throw new Error("JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be distinct in production.");
  }

  if (!isProd && missing.length > 0) {
    logger.warn("Startup env check: some production variables are unset (allowed outside production)", {
      missing,
    });
  }

  if (!process.env.REDIS_URL) {
    logger.info("REDIS_URL not configured; using bounded in-memory rate limiting and direct email dispatch");
  }
}

module.exports = { validateEnv };
