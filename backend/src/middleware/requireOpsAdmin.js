const { OPS_COOKIE } = require("../utils/cookies");
const { isOpsConfigured, verifyOpsToken } = require("../services/opsAuth.service");

/**
 * Guards server-side `/ops/*` monitoring endpoints.
 * Completely independent from customer `users` table and `access_token` JWTs:
 * fails closed (503) if OPS_ADMIN credentials are unset, and enforces an
 * `ops_admin`-scoped JWT stored in the separate `ops_admin_token` cookie.
 */
function requireOpsAdmin(req, res, next) {
  if (!isOpsConfigured()) {
    return res.status(503).json({
      success: false,
      error: {
        code: "OPS_NOT_CONFIGURED",
        message: "Server-side ops admin credentials are not configured.",
      },
    });
  }

  let token = req.cookies?.[OPS_COOKIE] || null;
  const authHeader = req.headers.authorization;
  if (!token && authHeader && authHeader.startsWith("Bearer ")) {
    token = authHeader.slice(7).trim();
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      error: { code: "OPS_UNAUTHENTICATED", message: "Ops administrator sign-in required." },
    });
  }

  try {
    const payload = verifyOpsToken(token);
    req.opsAdmin = { username: payload.username, scope: payload.scope };
    return next();
  } catch {
    return res.status(401).json({
      success: false,
      error: { code: "OPS_UNAUTHENTICATED", message: "Invalid or expired ops session." },
    });
  }
}

module.exports = requireOpsAdmin;
