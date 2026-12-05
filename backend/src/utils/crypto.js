// AES-256-GCM encryption for secrets at rest (TOTP 2FA secrets and connected
// gateway credentials).
//
// In production a dedicated ENCRYPTION_KEY must be set. In non-production
// environments (local dev / unit tests), falls back to JWT_ACCESS_SECRET or a
// fixed dev key so tests can boot without extra setup.
const crypto = require("crypto");

const PREFIX = "enc:v1:";

function getKey() {
  const isProd = process.env.NODE_ENV === "production";
  const raw = process.env.ENCRYPTION_KEY || (isProd ? "" : process.env.JWT_ACCESS_SECRET || "invoiceforge-dev-key");
  if (!raw) {
    throw new Error("ENCRYPTION_KEY must be configured in production.");
  }
  if (/^[0-9a-fA-F]{64}$/.test(raw)) return Buffer.from(raw, "hex");
  return crypto.createHash("sha256").update(raw).digest(); // 32 bytes
}

function encrypt(plaintext) {
  if (plaintext == null) return plaintext;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getKey(), iv);
  const ct = Buffer.concat([cipher.update(String(plaintext), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString("base64")}:${tag.toString("base64")}:${ct.toString("base64")}`;
}

function decrypt(value) {
  if (typeof value !== "string" || !value.startsWith(PREFIX)) {
    return value;
  }
  try {
    const [ivB64, tagB64, ctB64] = value.slice(PREFIX.length).split(":");
    const iv = Buffer.from(ivB64, "base64");
    const tag = Buffer.from(tagB64, "base64");
    const ct = Buffer.from(ctB64, "base64");
    const decipher = crypto.createDecipheriv("aes-256-gcm", getKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ct), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

module.exports = { encrypt, decrypt };
