const crypto = require("crypto");
const logger = require("../utils/logger");

function safePathForLog(originalUrl) {
  if (!originalUrl) return "/";
  const idx = originalUrl.indexOf("?");
  return idx === -1 ? originalUrl : originalUrl.slice(0, idx);
}

function requestContext(req, res, next) {
  const incoming = req.headers["x-request-id"];
  const requestId =
    typeof incoming === "string" && /^[a-zA-Z0-9._-]{8,64}$/.test(incoming)
      ? incoming
      : crypto.randomUUID();

  req.requestId = requestId;
  res.setHeader("X-Request-Id", requestId);

  const startedAt = process.hrtime.bigint();
  res.on("finish", () => {
    if (process.env.NODE_ENV === "test") return;
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    const path = safePathForLog(req.originalUrl || req.url);
    const level = res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info";
    logger[level]("http_request", {
      requestId,
      method: req.method,
      path,
      status: res.statusCode,
      durationMs: Math.round(durationMs * 100) / 100,
    });
  });

  next();
}

module.exports = requestContext;
