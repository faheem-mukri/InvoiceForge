const REDACT_KEY =
  /password|secret|token|authorization|cookie|credit|cvc|api[-_]?key|two_factor|razorpay_key_secret|paypal_client_secret|wise_api_token/i;

function sanitizeValue(val, depth = 0) {
  if (val === null || val === undefined) return val;
  if (depth > 5) return "[Truncated]";

  if (typeof val === "string") {
    if (val.startsWith("enc:v1:")) return "[REDACTED_CIPHERTEXT]";
    if (/^Bearer\s+\S+/i.test(val)) return "Bearer [REDACTED]";
    return val.length > 500 ? `${val.slice(0, 500)}…` : val;
  }

  if (Array.isArray(val)) {
    return val.slice(0, 25).map((item) => sanitizeValue(item, depth + 1));
  }

  if (val instanceof Error) {
    return {
      name: val.name,
      message: val.message,
      code: val.code,
    };
  }

  if (typeof val === "object") {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      if (REDACT_KEY.test(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = sanitizeValue(v, depth + 1);
      }
    }
    return out;
  }

  return val;
}

function writeLog(level, message, meta = {}) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    msg: String(message),
    ...(meta && Object.keys(meta).length ? sanitizeValue(meta) : {}),
  };
  const line = JSON.stringify(entry);
  if (level === "error" || level === "warn") {
    console.error(line);
  } else {
    console.log(line);
  }
}

module.exports = {
  info: (msg, meta) => writeLog("info", msg, meta),
  warn: (msg, meta) => writeLog("warn", msg, meta),
  error: (msg, meta) => writeLog("error", msg, meta),
  sanitizeValue,
};
