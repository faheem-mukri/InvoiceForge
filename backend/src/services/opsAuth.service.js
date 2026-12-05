/**
 * Isolated server-side authentication for the `/ops` platform monitor.
 * Credentials live purely in backend environment variables (never in Postgres),
 * using constant-time SHA-256 comparison or bcrypt hashes and a separate JWT scope.
 */
const crypto = require("crypto");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const OPS_TOKEN_TTL = "4h";

function sha256(value) {
  return crypto.createHash("sha256").update(String(value || ""), "utf8").digest();
}

function timingSafeEqualString(a, b) {
  return crypto.timingSafeEqual(sha256(a), sha256(b));
}

function getConfiguredUsername() {
  return (process.env.OPS_ADMIN_USERNAME || "ops-admin").trim().toLowerCase();
}

function isOpsConfigured() {
  return Boolean(process.env.OPS_ADMIN_PASSWORD_HASH || process.env.OPS_ADMIN_PASSWORD);
}

function getOpsSigningSecret() {
  if (process.env.OPS_ADMIN_SECRET) {
    return process.env.OPS_ADMIN_SECRET;
  }
  const base = process.env.JWT_ACCESS_SECRET || "invoiceforge-dev-ops-secret";
  return crypto.createHmac("sha256", base).update("invoiceforge:ops-admin:v1").digest("hex");
}

async function verifyOpsCredentials(username, password) {
  if (!isOpsConfigured()) {
    const err = new Error("OPS_NOT_CONFIGURED");
    err.status = 503;
    throw err;
  }

  const normalizedUser = String(username || "").trim().toLowerCase();
  const expectedUser = getConfiguredUsername();
  const userMatches = timingSafeEqualString(normalizedUser, expectedUser);

  let passwordMatches = false;
  const rawHash = (process.env.OPS_ADMIN_PASSWORD_HASH || "").trim();
  const rawPlain = process.env.OPS_ADMIN_PASSWORD;

  if (rawHash) {
    passwordMatches = await bcrypt.compare(String(password || ""), rawHash);
  } else if (rawPlain) {
    passwordMatches = timingSafeEqualString(password, rawPlain);
  }

  if (userMatches && passwordMatches) {
    return expectedUser;
  }
  return null;
}

async function diagnoseOpsMismatch(username, password) {
  if (!isOpsConfigured()) return "not_configured";
  const normalizedUser = String(username || "").trim().toLowerCase();
  const expectedUser = getConfiguredUsername();
  if (!timingSafeEqualString(normalizedUser, expectedUser)) {
    return "username_mismatch";
  }
  const rawHash = (process.env.OPS_ADMIN_PASSWORD_HASH || "").trim();
  if (rawHash && !rawHash.startsWith("$2")) {
    return "malformed_bcrypt_hash";
  }
  return "password_mismatch";
}

function signOpsToken(username) {
  return jwt.sign({ scope: "ops_admin", username }, getOpsSigningSecret(), {
    expiresIn: OPS_TOKEN_TTL,
  });
}

function verifyOpsToken(token) {
  const payload = jwt.verify(token, getOpsSigningSecret());
  if (!payload || payload.scope !== "ops_admin" || !payload.username) {
    throw new Error("INVALID_OPS_SCOPE");
  }
  return payload;
}

module.exports = {
  isOpsConfigured,
  getConfiguredUsername,
  verifyOpsCredentials,
  diagnoseOpsMismatch,
  signOpsToken,
  verifyOpsToken,
};
